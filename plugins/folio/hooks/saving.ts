// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// The real saving (Zoke, 2026-12-08): what this chat would have cost without
// Folio, with Claude Code's own compaction, less what it really cost with
// Folio. No imports but types, so the Mac's script (tools/real-saving.mjs)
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
// Saved = the other way less real, shown as tokens' worth at full input price.

import type { RealSaving } from '../types'

// A model's price, dollars a million tokens: input, output, and a cache read
// where the price list states one.
type ModelPrice = { input: number; output: number; read?: number }

// The price list (Anthropic's, as of 2026-12-08). Cache writes for every
// model: 1.25 times input for 5 minutes, 2 times for an hour.
const PRICES: Readonly<Record<string, ModelPrice>> = {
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
  if (/^(opus|sonnet|haiku)$/.test(lower)) return { opus: 'claude-opus-5-5', sonnet: 'claude-sonnet-5-5', haiku: LIGHT_MODEL }[lower]!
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

// The saving's way of counting: 2 since prices are per model (2026-12-08).
// A saving kept in an older way is worked out again from the chat's history.
export const SAVING_VERSION = 2

// Claude Code's own compaction: where it runs in a window (measure.ts
// COMPACT_SHARE, on Folio's million: window.ts FOLIO_WINDOW), and the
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
  otherContext: 0,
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
}

// Where the other way compacts, and Claude Code's own part it starts again from.
export type OtherWay = { compactAt: number; fixed: number }

export function otherWayOf(window: number | null | undefined, fixed: number): OtherWay {
  return { compactAt: (window ?? DEFAULT_WINDOW) * COMPACT_SHARE, fixed: Math.max(0, fixed) }
}

// The figure: the other way's cost less the real one, in dollars a million
// tokens times tokens (worthOf gives it in tokens' worth).
export function savedOf(s: Pick<RealSaving, 'real' | 'other'>): number {
  return s.other - s.real
}

// Tokens in the panel's short form: 6.3M, 412k, 900. Kept here, where the
// Mac's script reads it too; chunks.ts hands it on to the panel.
export function shortTokens(n: number): string {
  if (n >= 1_000_000) return `${+(n / 1_000_000).toFixed(1)}M`
  if (n >= 1000) return `${Math.round(n / 1000)}k`

  return String(n)
}

// The figure as the panel and the Mac's script show it: tokens' worth in
// the panel's short form, a loss as it is.
export function savingFigure(n: number): string {
  const r = Math.round(n)

  return r < 0 ? `−${shortTokens(-r)}` : shortTokens(r)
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
  const real = p.input * q.input + p.read * q.cacheRead + writeRate * p.input * q.cacheWrite + p.output * q.output
  const base = {
    ...s,
    ...(model === undefined ? {} : { model }),
    writeRate,
    ttlMs,
    real: s.real + real,
    lastTokens: tokens,
    lastAt: q.at,
    requests: s.requests + 1,
    folds: s.folds + (q.isFoldResult ? 1 : 0),
  }
  // The chat's first request is the same either way.
  if (s.lastTokens === null) return { ...base, other: s.other + real, otherContext: tokens }
  const isCold = s.lastAt !== null && q.at - s.lastAt >= ttlMs
  const growth = q.isFoldResult ? 0 : Math.max(0, tokens - s.lastTokens)
  let context = s.otherContext
  let cost = 0
  let cached = isCold ? 0 : context
  let compactions = s.compactions
  if (context >= way.compactAt) {
    // Claude Code compacts before this request: one request reads it all and writes the summary.
    cost += (isCold ? p.input : p.read) * context + p.output * OWN_SUMMARY
    context = Math.min(context, way.fixed + OWN_SUMMARY)
    cached = isCold ? 0 : Math.min(way.fixed, context)
    compactions += 1
  }
  const total = context + growth
  const uncached = Math.min(q.input, total - cached)
  const written = Math.max(0, total - cached - uncached)
  cost += p.input * uncached + p.read * cached + writeRate * p.input * written + p.output * q.output

  return { ...base, other: s.other + cost, otherContext: total, compactions, colds: s.colds + (isCold ? 1 : 0) }
}

// One of Folio's light-model calls, by its size and the model that answered
// it; real only (the other way makes none).
export function addLightCall(s: RealSaving, tokensIn: number, tokensOut: number, model: string = LIGHT_MODEL): RealSaving {
  const p = lightPriceOf(model, tokensIn)
  const cost = p.input * Math.max(0, tokensIn) + p.output * Math.max(0, tokensOut)

  return { ...s, real: s.real + cost, light: s.light + cost, lightCalls: s.lightCalls + 1 }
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

  return { ...s, real: s.real + cost, light: s.light + cost, lightCalls: s.lightCalls + 1 }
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
// characters at 4 a token; its model where the line names it.
export type LoggedChat = { calls: Array<{ tokensIn: number; tokensOut: number; model?: string }>; own?: OwnCall[]; fixed: number | null }

export function fromLog(lines: Iterable<string>): LoggedChat {
  const calls: LoggedChat['calls'] = []
  const own: OwnCall[] = []
  let fixed: number | null = null
  let fixedAt = ''
  for (const line of lines) {
    if (!/"kind":\s*"(haiku|measure|fold-note)"/.test(line)) continue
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
    } else if (e.kind === 'fold-note' && num('tokensOut') !== null) {
      own.push({ input: num('tokensIn') ?? 0, cacheRead: num('cacheRead') ?? 0, cacheWrite: num('cacheWrite') ?? 0, output: num('tokensOut') ?? 0 })
    } else if (e.kind === 'measure' && (num('fixed') ?? 0) > 0) {
      const at = typeof e.at === 'string' ? e.at : ''
      if (at >= fixedAt) {
        fixed = num('fixed')
        fixedAt = at
      }
    }
  }

  return { calls, own, fixed }
}

// Claude Code's own part when nothing measured it: the chat's first request,
// at most this much.
const FIXED_GUESS_MOST = 100_000

// The chat replayed from its transcript, a line at a time (the transcript is
// never held whole): each main-chat request once (the records of one
// response share its id; the last one holds its final usage), side chains and
// empty records left out; a compaction's mark makes the next request a
// fold's result. `end()` adds the logged light-model calls and gives the sums.
export function replayChat(logged: LoggedChat, o: { window?: number | null; fixed?: number | null } = {}) {
  let s = EMPTY_SAVING
  let way: OtherWay | null = null
  let held: { id: string; q: RequestUsage } | null = null
  let afterMark = false
  const flush = () => {
    if (held === null) return
    const q = held.q
    held = null
    if (q.input + q.cacheRead + q.cacheWrite <= 0) {
      // An empty record keeps the mark for the request that follows.
      afterMark = afterMark || q.isFoldResult
      return
    }
    way ??= otherWayOf(o.window, logged.fixed ?? o.fixed ?? Math.min(FIXED_GUESS_MOST, q.input + q.cacheRead + q.cacheWrite))
    s = stepRequest(s, q, way)
    const named = q.model ?? ''
    models[named] = (models[named] ?? 0) + 1
  }
  // The requests by the model that answered them, as the records name it.
  const models: Record<string, number> = {}

  return {
    line(text: string): void {
      const isMark = text.includes('"compact_boundary"')
      if (!isMark && !text.includes('"usage"')) return
      let e: Record<string, any>
      try {
        e = JSON.parse(text) as Record<string, any>
      } catch {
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
      if (held !== null && held.id === id && id !== '') {
        held.q = { ...q, at: held.q.at, isFoldResult: held.q.isFoldResult }
        return
      }
      flush()
      held = { id, q: { ...q, isFoldResult: afterMark } }
      afterMark = false
    },
    // The sums, with the requests by model (`models`, '' for none named) and
    // Folio's light calls by the model that answered (`lightModels`).
    end(): RealSaving & { models: Record<string, number>; lightModels: Record<string, number> } {
      flush()
      const lightModels: Record<string, number> = {}
      for (const c of logged.calls) {
        s = addLightCall(s, c.tokensIn, c.tokensOut, c.model)
        const named = c.model ?? LIGHT_MODEL
        lightModels[named] = (lightModels[named] ?? 0) + 1
      }
      for (const u of logged.own ?? []) s = addOwnCall(s, u)

      return { ...s, models, lightModels }
    },
  }
}
