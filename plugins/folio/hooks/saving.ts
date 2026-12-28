// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The real saving (Zoke, 2026-12-08): what this chat would have cost without
// Folio, with Claude Code's own compaction, less what it really cost with
// Folio. No imports but types, so the saving script (tools/real-saving.mjs)
// runs this very file under Node and prints the panel's own number.
//
// Prices per model (PRICES, dollars a million tokens): each request of the
// main chat at the price of the model that answered it (a chat can switch
// models; an unknown one at Opus 5.5's, and the script says so); a cache read
// at the model's own read price (0.1 of input where none is stated), a cache
// write 2 times input (the 1-hour cache) or 1.25 (the 5-minute one, as the
// request's own record says). Costs are kept in dollars a million tokens
// times tokens; the panel shows them as tokens' worth at the main model's full
// input price (worthOf).
//
// Real: every request of the main chat as its usage says, plus Folio's own
// calls: its light-model calls (summaries, outlines, recall answers) at the
// price of the model that answered (Haiku 5.5 unless the log names another,
// its dearer tier past 100k tokens in), and its fold note on the main model,
// priced as a request of the chat; each from the real tokens its usage gave
// (Folio's log keeps them), or at 4 characters a token where an older line
// has only characters.
//
// The other way, replayed request by request: the context grows by what each
// request added (the first request after a fold adds nothing, as its growth
// can't be told from the drop); no folds, no tidies; at Claude Code's own
// compaction point (96.5% of the window: 965k on a million) one compaction
// runs, a request reading the whole context and writing a summary of about
// 20k, and the context starts again from Claude Code's own part and that
// summary, its cache written afresh; a request after the cache's lifetime
// idle (an hour, or five minutes) writes the whole context again.
//
// Never compacting, replayed the same way: the context grows until it fills
// the chat's window (the other way's, a million unless known) and stays
// full there, never compacting; the same cold returns write it all again. It splits the
// saving into the box's five lines (savingBreakdown), which add exactly:
// saved by folding (never less real, before folding's own costs) less the
// cache rewrites the folds caused and Folio's own calls, less what Claude
// Code's compaction alone saves (never less the other way), is the total.
//
// Saved = the other way less real, shown as tokens' worth at full input price.

import type { RealSaving } from '../types'

// A model's price, dollars a million tokens: input, output, and a cache read
// where the price list states one.
type ModelPrice = { input: number; output: number; read?: number }

// The price list (Anthropic's, as of 2026-12-22). Cache writes for every
// model: 1.25 times input for 5 minutes, 2 times for an hour.
const PRICES: Readonly<Record<string, ModelPrice>> = {
  'claude-opus-5-6': { input: 4, output: 20, read: 0.2 },
  'claude-sonnet-5-6': { input: 2, output: 10, read: 0.1 },
  'claude-opus-5-5': { input: 4, output: 20, read: 0.2 },
  'claude-sonnet-5-5': { input: 2, output: 10, read: 0.1 },
  'claude-fable-5-2': { input: 8, output: 40, read: 0.2 },
  'claude-fable-5-1': { input: 10, output: 50, read: 0.25 },
  'claude-opus-5': { input: 5, output: 25 },
  'claude-opus-4-8': { input: 5, output: 25 },
  'claude-opus-4-7': { input: 5, output: 25 },
  'claude-opus-4-6': { input: 5, output: 25 },
  'claude-sonnet-5': { input: 2, output: 10 },
  'claude-sonnet-4-6': { input: 3, output: 15 },
  'claude-haiku-5-5': { input: 0.1, output: 0.5 },
  'claude-haiku-4-5': { input: 1, output: 5 },
}
// Haiku 5.5 past 100k tokens in a call.
const HAIKU_BIG = { input: 0.5, output: 2.5, over: 100_000 }

// What a chat's own model is priced as when it isn't known, and the model
// Folio's light calls ask for ('haiku') when the reply names none.
export const DEFAULT_MODEL = 'claude-opus-5-5'
export const LIGHT_MODEL = 'claude-haiku-5-5'

// Multiples of input: a cache read where none is stated, cache writes.
export const PRICE = { read: 0.1, write1h: 2, write5m: 1.25 } as const

// A model's price as Folio uses it: per token class, dollars a million
// tokens; `model` the list's name it was priced as, `isKnown` false when it
// was priced as DEFAULT_MODEL for want of its own.
export type Price = { model: string; isKnown: boolean; input: number; output: number; read: number }

// A model id as the list names it: a provider's prefix, a date and a context
// suffix left out ("us.anthropic.claude-opus-5-5-20261101[1m]" is
// "claude-opus-5-5"); a bare alias is the newest of its family.
function modelKey(id: string): string {
  const lower = id.toLowerCase().trim()
  if (/^(opus|sonnet|haiku)$/.test(lower)) return { opus: 'claude-opus-5-6', sonnet: 'claude-sonnet-5-6', haiku: LIGHT_MODEL }[lower]!
  const m = /claude-[a-z]+(?:-\d+)*/.exec(lower)

  return m === null ? lower : m[0].replace(/-\d{8}$/, '')
}

export function priceOf(model: string | undefined): Price {
  const key = modelKey(model ?? '')
  const known = PRICES[key]
  const p = known ?? PRICES[DEFAULT_MODEL]!

  return { model: known === undefined ? DEFAULT_MODEL : key, isKnown: known !== undefined, input: p.input, output: p.output, read: p.read ?? PRICE.read * p.input }
}

// A light-model call's price: the model's own, Haiku 5.5's dearer tier when
// the call takes in more than 100k tokens.
export function lightPriceOf(model: string | undefined, tokensIn: number): Price {
  const p = priceOf(model ?? LIGHT_MODEL)

  return p.model === LIGHT_MODEL && tokensIn > HAIKU_BIG.over ? { ...p, input: HAIKU_BIG.input, output: HAIKU_BIG.output } : p
}

// A cost as the panel shows it: tokens' worth at the main model's full input price.
export function worthOf(s: Pick<RealSaving, 'model'>, cost: number): number {
  return cost / priceOf(s.model).input
}

// The saving's way of counting: 2 since prices are per model, 3 since each
// side kept its parts, 4 since a third count never compacts, 6 since that
// count stops at the window (all 2026-12-08), 9 since each request counts once
// (a carried-on chat's copies left out), shortened outputs and recall's
// read-backs are replayed and the plain tokens kept (2026-12-12). A saving
// kept in an older way is worked out again from the chat's history.
export const SAVING_VERSION = 9

// Claude Code's own compaction: where it runs in a window (measure.ts
// COMPACT_SHARE, on the model's whole million: Folio's own lower window for
// long replies, window.ts, is no part of a chat without Folio), and the
// summary it leaves (its summary prompt asks for a detailed one; about 20k).
const DEFAULT_WINDOW = 1_000_000
export const COMPACT_SHARE = 0.965
const OWN_SUMMARY = 20_000

// How long the prompt cache lives after its last use (measure.ts IDLE_MS is
// the hour's).
export const HOUR_TTL = 61 * 60_000
const FIVE_MINUTE_TTL = 5 * 60_000

// Characters per token, as Folio counts text (chunks.ts textTokens).
const CHARS_PER_TOKEN = 4

export const EMPTY_SAVING: RealSaving = {
  real: 0,
  other: 0,
  never: 0,
  rewrites: 0,
  realPlain: 0,
  otherPlain: 0,
  neverPlain: 0,
  lightPlain: 0,
  otherContext: 0,
  neverContext: 0,
  otherCompactAt: null,
  lastTokens: null,
  lastAt: null,
  requests: 0,
  folds: 0,
  compactions: 0,
  colds: 0,
  light: 0,
  lightCalls: 0,
  writeRate: PRICE.write1h,
  ttlMs: HOUR_TTL,
  version: SAVING_VERSION,
}

// A chat's saving to count on: one kept in an older way of counting starts
// again (its history is worked out again, rereads.ts backfillSaving).
export function savingNow(s: RealSaving | undefined): RealSaving {
  return s !== undefined && s.version === SAVING_VERSION ? s : EMPTY_SAVING
}

// A chat's saving moved one step: starting again from an older way of
// counting also clears the history mark, so the history is worked out again.
export function stepSaving<V extends { saving?: RealSaving; savingBackfilled?: boolean }>(v: V, step: (s: RealSaving) => RealSaving): V {
  const isCurrent = v.saving !== undefined && v.saving.version === SAVING_VERSION

  return { ...v, saving: step(savingNow(v.saving)), ...(isCurrent ? {} : { savingBackfilled: false }) }
}

// One request of the main chat as its response reported it. `write1h` and
// `write5m`: the cache write split by lifetime, where the record has it.
// `isFoldResult`: the first request after a fold (or any compaction).
// `model`: the model that answered, where the record names it.
export type RequestUsage = {
  at: number
  input: number
  cacheRead: number
  cacheWrite: number
  output: number
  write1h?: number
  write5m?: number
  isFoldResult: boolean
  model?: string
  // Tokens Folio cut from shortened outputs since the request before: the
  // other two ways keep those outputs whole, so they grow by them here.
  cut?: number
  // Recall results this request reads (they exist only with Folio): their
  // tokens, the oldest time of what they read back (null where the log
  // doesn't say), and whether the request before made recall calls only, so
  // this request is one only Folio makes.
  recall?: RecallRead
}

export type RecallRead = { tokens: number; from: number | null; isExtra: boolean }

// Where the other way compacts, Claude Code's own part it starts again
// from, and the window never compacting fills and stays at.
export type OtherWay = { compactAt: number; fixed: number; window: number }

export function otherWayOf(window: number | null | undefined, fixed: number): OtherWay {
  const w = window ?? DEFAULT_WINDOW

  return { compactAt: w * COMPACT_SHARE, fixed: Math.max(0, fixed), window: w }
}

// The figure: the other way's cost less the real one, in dollars a million
// tokens times tokens (worthOf gives it in tokens' worth).
export function savedOf(s: Pick<RealSaving, 'real' | 'other'>): number {
  return s.other - s.real
}

// Tokens in the panel's short form: 6.3M, 412k, 900. Kept here, where the
// saving script reads it too; chunks.ts hands it on to the panel.
export function shortTokens(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}k`

  return String(n)
}

// Tokens with one digit after the point always (60.0M, 172.0k, 900): the
// saving's box, its figure and the fold list.
export function pointTokens(n: number): string {
  if (n >= 999_950) return `${(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`

  return String(n)
}

// The figure as the panel and the saving script show it: tokens' worth in
// the panel's short form, a loss as it is; `isPoint`, one digit after the
// point always (pointTokens).
export function savingFigure(n: number, isPoint = false): string {
  const r = Math.round(n)
  const short = isPoint ? pointTokens : shortTokens

  return r < 0 ? `−${short(-r)}` : short(r)
}

// A cost (dollars a million tokens times tokens) in whole dollars, with a
// thousands separator: "$241", "−$1,204".
export function dollarsOf(cost: number): string {
  const r = Math.round(cost / 1_000_000)

  return `${r < 0 ? '−' : ''}$${Math.abs(r).toLocaleString('en-US')}`
}

// One row of the saving's box: a label, its number signed as it counts
// toward the total, and a hover note saying what it counts.
export type BreakdownRow = { label: string; value: string; tip: string }

// A line taken off the total, as the box shows it: a minus, or a plus where it adds.
const lessOf = (n: number) => (Math.round(n) === 0 ? '0' : n > 0 ? `−${savingFigure(n, true)}` : `+${savingFigure(-n, true)}`)

// How the figure came, as the panel's box and the script show it, in five
// lines that add exactly (in cost; each shown rounded): what the folds saved
// against never compacting, less the cache rewrites they caused and Folio's
// own calls, less what Claude Code's own compaction alone would have saved,
// is the total saving. Tokens' worth at the chat model's input price; under
// the total, the same in dollars (the cost itself, which the worth is at the
// model's input price).
export function savingBreakdown(s: RealSaving): BreakdownRow[] {
  const worth = (cost: number) => savingFigure(worthOf(s, cost), true)
  const less = (cost: number) => lessOf(worthOf(s, cost))

  return [
    { label: 'Saved by folding', value: worth(s.never - s.real + s.rewrites + s.light), tip: 'Never compacting less this chat, before costs' },
    { label: 'Cache rewrites', value: less(s.rewrites), tip: 'The cache written again after each fold' },
    { label: 'Summary cost', value: less(s.light), tip: "Folio's own calls: summaries, answers" },
    { label: 'If Claude Code alone', value: less(s.never - s.other), tip: "What Claude Code's compaction saves anyway" },
    { label: 'Total saving', value: worth(s.other - s.real), tip: 'Claude Code alone less with Folio' },
    { label: 'In dollars', value: dollarsOf(s.other - s.real), tip: "Total saving at the model's token prices" },
  ]
}

// The same in plain tokens (no prices), in four lines that add exactly: a
// cache rewrite is the same tokens written instead of read, so it has no line.
// Folio's own calls are the summary cost; the rest of `realPlain` is the chat's requests.
export function plainBreakdown(s: RealSaving): BreakdownRow[] {
  const chat = s.realPlain - s.lightPlain

  return [
    { label: 'Saved by folding', value: savingFigure(s.neverPlain - chat, true), tip: 'Tokens never compacting reads, less this chat' },
    { label: 'Summary cost', value: lessOf(s.lightPlain), tip: "Tokens of Folio's own calls" },
    { label: 'If Claude Code alone', value: lessOf(s.neverPlain - s.otherPlain), tip: "Tokens Claude Code's compaction saves anyway" },
    { label: 'Total saving', value: savingFigure(s.otherPlain - s.realPlain, true), tip: 'Claude Code alone less with Folio, in tokens' },
  ]
}

// One request more, on both sides, at the price of the model that answered
// it (the chat's model before it when the record names none).
export function stepRequest(s: RealSaving, q: RequestUsage, way: OtherWay): RealSaving {
  const tokens = q.input + q.cacheRead + q.cacheWrite
  if (tokens <= 0) return s
  let { writeRate, ttlMs } = s
  const hour = q.write1h ?? 0
  const five = q.write5m ?? 0
  if (hour + five > 0) {
    writeRate = (hour * PRICE.write1h + five * PRICE.write5m) / (hour + five)
    ttlMs = hour >= five ? HOUR_TTL : FIVE_MINUTE_TTL
  }
  const model = q.model ?? s.model
  const p = priceOf(model)
  // Real: uncached input, cache read, cache written, the answer.
  const realWrites = writeRate * p.input * q.cacheWrite
  const real = p.input * q.input + p.read * q.cacheRead + realWrites + p.output * q.output
  // The same request in plain tokens: all it read and wrote, no prices.
  const plain = tokens + q.output
  const base = {
    ...s,
    ...(model === undefined ? {} : { model }),
    writeRate,
    ttlMs,
    real: s.real + real,
    realPlain: s.realPlain + plain,
    lastTokens: tokens,
    lastAt: q.at,
    requests: s.requests + 1,
    folds: s.folds + (q.isFoldResult ? 1 : 0),
  }
  // The chat's first request is the same every way.
  if (s.lastTokens === null) return { ...base, other: s.other + real, never: s.never + real, otherPlain: s.otherPlain + plain, neverPlain: s.neverPlain + plain, otherContext: tokens, neverContext: tokens }
  const isCold = s.lastAt !== null && q.at - s.lastAt >= ttlMs
  const growth = q.isFoldResult ? 0 : Math.max(0, tokens - s.lastTokens)
  const cut = Math.max(0, q.cut ?? 0)
  // A request on `context` grown by `grown` (to at most `most`), `cached`
  // of it read from the cache: what it costs, of that what writing the cache
  // costs, and its plain tokens. A request skipped (one only Folio makes)
  // costs nothing; the cut outputs still grow the context.
  const asked = (context: number, cached: number, grown: number, isSkipped: boolean, most = Infinity) => {
    if (isSkipped) return { total: Math.min(most, context + cut), writes: 0, cost: 0, plain: 0 }
    const total = Math.min(most, context + grown + cut)
    const uncached = Math.min(q.input, total - cached)
    const writes = writeRate * p.input * Math.max(0, total - cached - uncached)

    return { total, writes, cost: p.input * uncached + p.read * cached + writes + p.output * q.output, plain: total + q.output }
  }
  // The other way: Claude Code compacts before this request when its context is past the point.
  let context = s.otherContext
  let compacting = 0
  let compactingPlain = 0
  let cached = isCold ? 0 : context
  let compactions = s.compactions
  let compactedAt = s.otherCompactAt
  if (context >= way.compactAt) {
    // One request reads it all and writes the summary.
    compacting = (isCold ? p.input : p.read) * context + p.output * OWN_SUMMARY
    compactingPlain = context + OWN_SUMMARY
    context = Math.min(context, way.fixed + OWN_SUMMARY)
    cached = isCold ? 0 : Math.min(way.fixed, context)
    compactions += 1
    compactedAt = q.at
  }
  // A recall's read-back: where what it read is still in a way's context
  // (read from after that way's last compaction, or not known), the way
  // never grows by it, nor makes the request it took; where that way's
  // compaction took it, the way must get it back too, so it counts there.
  const r = q.recall
  const isInOther = r !== undefined && (r.from === null || compactedAt === null || r.from >= compactedAt)
  const less = (isIn: boolean) => (r !== undefined && isIn ? Math.max(0, growth - r.tokens) : growth)
  const o = asked(context, cached, less(isInOther), isInOther && r!.isExtra)
  // Never compacting: the context grows until the window is full, then stays full; it never loses a recall's text.
  const n = asked(s.neverContext, isCold ? 0 : s.neverContext, less(true), r?.isExtra === true, way.window)
  // A fold's first request writes the folded context afresh: what it writes past what never compacting would.
  const rewrites = q.isFoldResult ? Math.max(0, realWrites - n.writes) : 0

  return {
    ...base,
    other: s.other + compacting + o.cost,
    never: s.never + n.cost,
    otherPlain: s.otherPlain + compactingPlain + o.plain,
    neverPlain: s.neverPlain + n.plain,
    rewrites: s.rewrites + rewrites,
    otherContext: o.total,
    neverContext: n.total,
    otherCompactAt: compactedAt,
    compactions,
    colds: s.colds + (isCold ? 1 : 0),
    grown: (s.grown ?? 0) + growth,
    grownRequests: (s.grownRequests ?? 0) + (q.isFoldResult ? 0 : 1),
  }
}

// What a request adds to the chat's context on average, from the requests
// counted; TYPICAL_GROWTH until GROWTH_LEAST of them are.
export const TYPICAL_GROWTH = 2_000
const GROWTH_LEAST = 20
export function growthOf(s: RealSaving | undefined): number {
  const n = s?.grownRequests ?? 0

  return n >= GROWTH_LEAST ? (s!.grown ?? 0) / n : TYPICAL_GROWTH
}

// A cache write's price over a cache read's, for the chat's model (40 on Opus with the hour's cache).
export function writeReadOf(s: RealSaving | undefined): number {
  const p = priceOf(s?.model)

  return ((s?.writeRate ?? PRICE.write1h) * p.input) / p.read
}

// A fold's cost and what it gains, in tokens' worth at the chat model's
// input price: the first request after it wrote `write` tokens to the cache,
// costing that write less reading the same tokens; each later request reads
// `drop` tokens fewer, saving them at the read price. Priced as the model
// that answered (`model`), at the chat's cache write rate now.
export function foldCostOf(s: RealSaving, write: number, drop: number, model?: string): { cost: number; gain: number } {
  const p = priceOf(model ?? s.model)

  return { cost: worthOf(s, Math.max(0, write) * Math.max(0, s.writeRate * p.input - p.read)), gain: worthOf(s, Math.max(0, drop) * p.read) }
}

// One of Folio's light-model calls, by its size and the model that answered
// it; real only (the other way makes none).
export function addLightCall(s: RealSaving, tokensIn: number, tokensOut: number, model: string = LIGHT_MODEL): RealSaving {
  const p = lightPriceOf(model, tokensIn)
  const cost = p.input * Math.max(0, tokensIn) + p.output * Math.max(0, tokensOut)

  return ownCost(s, cost, Math.max(0, tokensIn) + Math.max(0, tokensOut))
}

// One of Folio's own calls on the real side: in the total and in Folio's own
// cost, priced and in plain tokens.
function ownCost(s: RealSaving, cost: number, plain: number): RealSaving {
  return { ...s, real: s.real + cost, light: s.light + cost, realPlain: s.realPlain + plain, lightPlain: s.lightPlain + plain, lightCalls: s.lightCalls + 1 }
}

// A call of Folio's on the main model (the fold note, a fork of the chat),
// by its usage: priced as a request of the chat is, its cache read and
// written as the usage says; real only.
export type OwnCall = { input: number; cacheRead: number; cacheWrite: number; output: number }

// A call's usage as the reply gave it, as an OwnCall; undefined when there
// is none, or it is all zeros (which says nothing of the cost).
type Usage = { input_tokens?: number; cache_read_input_tokens?: number; cache_creation_input_tokens?: number; output_tokens?: number }
export function ownCallOf(u: Usage | null | undefined): OwnCall | undefined {
  if (u === undefined || u === null) return undefined
  const call = { input: u.input_tokens ?? 0, cacheRead: u.cache_read_input_tokens ?? 0, cacheWrite: u.cache_creation_input_tokens ?? 0, output: u.output_tokens ?? 0 }

  return call.input + call.cacheRead + call.cacheWrite + call.output > 0 ? call : undefined
}

export function addOwnCall(s: RealSaving, u: OwnCall): RealSaving {
  const p = priceOf(s.model)
  const cost = p.input * Math.max(0, u.input) + p.read * Math.max(0, u.cacheRead) + s.writeRate * p.input * Math.max(0, u.cacheWrite) + p.output * Math.max(0, u.output)

  return ownCost(s, cost, Math.max(0, u.input) + Math.max(0, u.cacheRead) + Math.max(0, u.cacheWrite) + Math.max(0, u.output))
}

// A light-model call's size from its characters, as Folio's log keeps them
// when the call's usage is missing.
export function tokensOfChars(chars: number): number {
  return Math.ceil(Math.max(0, chars) / CHARS_PER_TOKEN)
}

// What Folio's log says of a chat: its light-model calls (FolioPack's
// sorting left out: it is no work of the chat), its own calls on the main
// model (the fold note), and Claude Code's own part as the last measure found
// it. A call's real tokens are read where its line has them, else its
// characters at 4 a token; its model where the line names it. For the
// replays, oldest first: the outputs Folio shortened (when, by id, and the
// tokens cut), the main chat's recalls (when, the call's id, and when what
// they read was from: `from` absent where an older line doesn't say), and the
// shortened outputs recall read back.
export type LoggedCut = { at: number; id: string; tokens: number }
export type LoggedRecall = { at: number; callId?: string; from?: number | null; outputs?: string[] }
export type LoggedChat = {
  calls: Array<{ tokensIn: number; tokensOut: number; model?: string }>
  own?: OwnCall[]
  fixed: number | null
  cuts?: LoggedCut[]
  recalls?: LoggedRecall[]
  reads?: Array<{ at: number; id: string }>
}

export function fromLog(lines: Iterable<string>): LoggedChat {
  const calls: LoggedChat['calls'] = []
  const own: OwnCall[] = []
  const cuts: LoggedCut[] = []
  const recalls: LoggedRecall[] = []
  const reads: Array<{ at: number; id: string }> = []
  let fixed: number | null = null
  let fixedAt = ''
  for (const line of lines) {
    if (!/"kind":\s*"(haiku|measure|fold-note|keep-warm|shorten|recall|output-read)"/.test(line)) continue
    let e: Record<string, unknown>
    try {
      e = JSON.parse(line) as Record<string, unknown>
    } catch {
      continue
    }
    const num = (k: string) => (typeof e[k] === 'number' ? (e[k] as number) : null)
    if (e.kind === 'haiku' && e.task !== 'categories') {
      const model = typeof e.model === 'string' && e.model !== '' ? { model: e.model } : {}
      calls.push({ tokensIn: num('tokensIn') ?? tokensOfChars(num('charsIn') ?? 0), tokensOut: num('tokensOut') ?? tokensOfChars(num('charsOut') ?? 0), ...model })
    } else if ((e.kind === 'fold-note' || e.kind === 'keep-warm') && num('tokensOut') !== null) {
      own.push({ input: num('tokensIn') ?? 0, cacheRead: num('cacheRead') ?? 0, cacheWrite: num('cacheWrite') ?? 0, output: num('tokensOut') ?? 0 })
    } else if (e.kind === 'measure' && (num('fixed') ?? 0) > 0) {
      const at = typeof e.at === 'string' ? e.at : ''
      if (at >= fixedAt) {
        fixed = num('fixed')
        fixedAt = at
      }
    } else {
      const at = Date.parse(String(e.at ?? ''))
      if (!Number.isFinite(at)) continue
      const id = typeof e.id === 'string' ? e.id : ''
      if (e.kind === 'shorten') cuts.push({ at, id, tokens: tokensOfChars((num('chars') ?? 0) - (num('shown') ?? 0)) })
      else if (e.kind === 'output-read' && id !== '') reads.push({ at, id })
      else if (e.kind === 'recall' && e.agent !== 'subagent') {
        const from = 'from' in e ? (typeof e.from === 'string' && Number.isFinite(Date.parse(e.from)) ? { from: Date.parse(e.from) } : { from: null }) : {}
        const outputs = Array.isArray(e.outputs) ? { outputs: e.outputs.filter((x): x is string => typeof x === 'string') } : {}
        recalls.push({ at, ...(typeof e.callId === 'string' && e.callId !== '' ? { callId: e.callId } : {}), ...from, ...outputs })
      }
    }
  }
  const byTime = (a: { at: number }, b: { at: number }) => a.at - b.at
  cuts.sort(byTime)
  recalls.sort(byTime)
  reads.sort(byTime)

  return { calls, own, fixed, cuts, recalls, reads }
}

// Claude Code's own part when nothing measured it: the chat's first request,
// at most this much.
const FIXED_GUESS_MOST = 100_000

// Folio's recall tool as the transcript names it.
const RECALL_TOOL = 'mcp__folio__recall'
// How long after a recall call its log line may come and still be its own.
const RECALL_MATCH_MS = 10 * 60_000

// The chat replayed from its transcript, a line at a time (the transcript is
// never held whole): each main-chat request once, by its message id across
// the whole record (the records of one response share it, the last one holds
// its final usage; a chat carried on under a new id holds copies of earlier
// ones, counted once), side chains and empty records left out; a compaction's
// mark makes the next request a fold's result. For the other two ways: the
// outputs Folio shortened since the request before grow them by the part cut
// (`cut`), and a request that reads recall results carries them (`recall`),
// each placed by Folio's log (by the call's id, or the first recall line after
// the call). `end()` adds the logged light-model calls and gives the sums.
// `onRequest` sees each request as it is counted (tools/fold-replay.mjs replays it under other settings).
export function replayChat(logged: LoggedChat, o: { window?: number | null; fixed?: number | null; onRequest?: (q: RequestUsage) => void } = {}) {
  let s = EMPTY_SAVING
  let way: OtherWay | null = null
  let held: { id: string; q: RequestUsage; tools: Array<{ id: string; name: string }> } | null = null
  let afterMark = false
  // Requests counted already (copies are skipped), and lines with no id seen.
  const counted = new Set<string>()
  const seenLines = new Set<string>()
  // The tool calls of the request counted last; its recall calls waiting for their results (by call id, when made).
  let lastTools: Array<{ id: string; name: string }> = []
  const waiting = new Map<string, number>()
  // Recall results read since: their tokens, and what they read from.
  let read: { tokens: number; froms: Array<number | null> } | null = null
  const cuts = logged.cuts ?? []
  let cutAt = 0
  const recalls = (logged.recalls ?? []).map(r => ({ ...r, isUsed: false }))
  const shortenedAt = new Map(cuts.map(c => [c.id, c.at]))
  // Recall read-backs placed by a guess (an older log line that doesn't say what recall read), and in all.
  let guessed = 0
  let readBacks = 0
  // When what one recall call read was from: by its log line, else the
  // shortened outputs read back between the call and its line; null where not known.
  const fromOf = (callId: string, at: number): number | null => {
    const line = recalls.find(r => !r.isUsed && r.callId === callId) ?? recalls.find(r => !r.isUsed && r.callId === undefined && r.at >= at - 1000 && r.at <= at + RECALL_MATCH_MS)
    if (line !== undefined) line.isUsed = true
    const ids = line?.outputs ?? (logged.reads ?? []).filter(x => x.at >= at - 1000 && x.at <= (line?.at ?? at + RECALL_MATCH_MS)).map(x => x.id)
    const times = [line?.from ?? NaN, ...ids.map(id => shortenedAt.get(id) ?? NaN)].filter(Number.isFinite)

    return times.length > 0 ? Math.min(...times) : null
  }
  const flush = () => {
    if (held === null) return
    const { q, tools } = held
    held = null
    if (q.input + q.cacheRead + q.cacheWrite <= 0) {
      // An empty record keeps the mark for the request that follows.
      afterMark = afterMark || q.isFoldResult
      return
    }
    way ??= otherWayOf(o.window, logged.fixed ?? o.fixed ?? Math.min(FIXED_GUESS_MOST, q.input + q.cacheRead + q.cacheWrite))
    // The outputs shortened before this request.
    let cut = 0
    while (cutAt < cuts.length && cuts[cutAt]!.at <= q.at) cut += cuts[cutAt++]!.tokens
    const stepped = { ...q, ...(cut > 0 ? { cut } : {}) }
    s = stepRequest(s, stepped, way)
    o.onRequest?.(stepped)
    const named = q.model ?? ''
    models[named] = (models[named] ?? 0) + 1
    lastTools = tools
  }
  // The requests by the model that answered them, as the records name it.
  const models: Record<string, number> = {}

  return {
    line(text: string): void {
      const isMark = text.includes('"compact_boundary"')
      const isResult = waiting.size > 0 && text.includes('"tool_result"') && [...waiting.keys()].some(id => text.includes(id))
      if (!isMark && !isResult && !text.includes('"usage"')) return
      let e: Record<string, any>
      try {
        e = JSON.parse(text) as Record<string, any>
      } catch {
        return
      }
      // A recall's result, in the main chat's record.
      if (isResult && e.type === 'user' && e.isSidechain !== true && Array.isArray(e.message?.content)) {
        for (const b of e.message.content as Array<Record<string, any>>) {
          const at = waiting.get(String(b?.tool_use_id ?? ''))
          if (b?.type !== 'tool_result' || at === undefined) continue
          waiting.delete(String(b.tool_use_id))
          const body = typeof b.content === 'string' ? b.content : Array.isArray(b.content) ? b.content.map((x: Record<string, any>) => (typeof x?.text === 'string' ? x.text : '')).join('\n') : ''
          read ??= { tokens: 0, froms: [] }
          read.tokens += tokensOfChars(body.length)
          const from = fromOf(String(b.tool_use_id), at)
          readBacks += 1
          if (from === null) guessed += 1
          read.froms.push(from)
        }
        return
      }
      if (e.type === 'system' && e.subtype === 'compact_boundary') {
        flush()
        afterMark = true
        return
      }
      if (e.type !== 'assistant' || e.isSidechain === true) return
      const m = e.message as Record<string, any> | undefined
      const u = m?.usage as Record<string, any> | undefined
      if (u === undefined || m?.model === '<synthetic>') return
      const id = String(m?.id ?? e.requestId ?? '')
      // A copy of a request counted already, or a line seen already.
      if (id !== '' ? counted.has(id) && held?.id !== id : seenLines.has(text)) return
      if (id === '') seenLines.add(text)
      const split = u.cache_creation as Record<string, number> | undefined
      const q: RequestUsage = {
        at: Date.parse(String(e.timestamp ?? '')) || 0,
        input: Number(u.input_tokens) || 0,
        cacheRead: Number(u.cache_read_input_tokens) || 0,
        cacheWrite: Number(u.cache_creation_input_tokens) || 0,
        output: Number(u.output_tokens) || 0,
        ...(split === undefined ? {} : { write1h: Number(split.ephemeral_1h_input_tokens) || 0, write5m: Number(split.ephemeral_5m_input_tokens) || 0 }),
        isFoldResult: false,
        ...(typeof m?.model === 'string' && m.model !== '' ? { model: m.model as string } : {}),
      }
      const tools = (Array.isArray(m?.content) ? (m.content as Array<Record<string, any>>) : []).filter(b => b?.type === 'tool_use').map(b => ({ id: String(b.id ?? ''), name: String(b.name ?? '') }))
      for (const t of tools) if (t.name === RECALL_TOOL) waiting.set(t.id, Date.parse(String(e.timestamp ?? '')) || 0)
      if (held !== null && held.id === id && id !== '') {
        held.q = { ...q, at: held.q.at, isFoldResult: held.q.isFoldResult, ...(held.q.recall === undefined ? {} : { recall: held.q.recall }) }
        held.tools.push(...tools.filter(t => !held!.tools.some(x => x.id === t.id)))
        return
      }
      flush()
      if (id !== '') counted.add(id)
      // The recall results this request reads; one only Folio makes when the request before called recall alone.
      const recall: RecallRead | undefined =
        read === null
          ? undefined
          : {
              tokens: read.tokens,
              // What it read is in a way's context when all it read is: the oldest known time says (none known: a guess that it is).
              from: read.froms.some(f => f !== null) ? Math.min(...read.froms.filter((f): f is number => f !== null)) : null,
              isExtra: lastTools.length > 0 && lastTools.every(t => t.name === RECALL_TOOL),
            }
      read = null
      held = { id, q: { ...q, isFoldResult: afterMark, ...(recall === undefined ? {} : { recall }) }, tools }
      afterMark = false
    },
    // The sums, with the requests by model (`models`, '' for none named),
    // Folio's light calls by the model that answered (`lightModels`), and the
    // recall read-backs replayed (`readBacks`), of them `guessed` placed by a
    // guess that what they read was still in context.
    end(): RealSaving & { models: Record<string, number>; lightModels: Record<string, number>; readBacks: number; guessed: number } {
      flush()
      const lightModels: Record<string, number> = {}
      for (const c of logged.calls) {
        s = addLightCall(s, c.tokensIn, c.tokensOut, c.model)
        const named = c.model ?? LIGHT_MODEL
        lightModels[named] = (lightModels[named] ?? 0) + 1
      }
      for (const u of logged.own ?? []) s = addOwnCall(s, u)

      return { ...s, models, lightModels, readBacks, guessed }
    },
  }
}
