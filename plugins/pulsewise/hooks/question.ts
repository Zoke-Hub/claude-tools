// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Holds: what Claude asked the person, as PulseWise Go shows it on a phone, and the answer that comes back from there.
// Needs: chat, model, points, secrets, writer.
// Gives: askOf, boxAsk, cardAsk, orFromPhone, questionFor, noteClosing, noteReply, clearReply, closeAsk, readAnswerNote, isRepeat, REPEAT_CALL, resetQuestion.

import { atom, read } from 'claude-code'

import type { Model, PersonAsk } from '../types'

import { home, session } from './chat'
import { EMPTY } from './model'
import type { Api } from './model'
import { needsPerson } from './points'
import { scrubSecrets } from './secrets'
import { mutate, redraw } from './writer'

const model = atom({ plugin: 'pulsewise', key: 'model' } as const, EMPTY)

// After a fold Folio asks the open question once more, word for word (its again.ts): a turn of its own prompt, and a
// wrap_up call under its own id. It is the same question, so PulseWise passes over that whole turn.
export const REPEAT_CALL = 'toolu_folio_again_'
const REPEAT_PROMPT = /^\s*(?:The \S+ plugin sent a message:\s*)?folio: the question again/
export const isRepeat = (text: unknown) => typeof text === 'string' && REPEAT_PROMPT.test(text)

type Options = PersonAsk['items'][number]['options']
const said = (value: unknown, most: number) => (typeof value === 'string' ? scrubSecrets(value.trim()).slice(0, most) : '')

/** The same words and options are the same question, whenever they are asked. */
export function askOf(items: PersonAsk['items']): PersonAsk {
  let h = 0x811c9dc5
  for (const c of JSON.stringify(items)) h = Math.imul(h ^ c.codePointAt(0)!, 0x01000193)
  return { id: (h >>> 0).toString(36), items }
}

// The app's own actions on wrap_up's buttons, in the words the person would answer with.
const ACTIONS: Record<string, string> = {
  commit: 'Commit it', create_pr: 'Create the PR', merge: 'Merge it', fix_ci: 'Fix CI', address_comments: 'Address the comments',
  resolve_conflicts: 'Resolve the conflicts', verify: 'Verify it', archive: 'Archive this chat', new_session: 'Start a new session',
}

/** wrap_up's question and its buttons; null when it asked nothing. */
export function boxAsk(input: Record<string, unknown>): PersonAsk | null {
  const text = said(input.ask, 600)
  if (!text) return null
  const options: Options = (Array.isArray(input.actions) ? (input.actions as { label?: unknown; action?: unknown }[]) : [])
    .map(one => ({ label: ACTIONS[String(one?.action)] ?? said(one?.label, 200), note: '' }))
    .filter(one => one.label)
  return askOf([{ text, options, isMulti: false }])
}

/** A question card's questions, or the plan Claude wants a yes to (that one is answered in Claude alone: no options). */
export function cardAsk(tool: string, input: Record<string, unknown>): PersonAsk {
  if (tool !== 'AskUserQuestion' || !Array.isArray(input.questions)) return askOf([{ text: 'Claude made a plan and waits for your yes.', options: [], isMulti: false }])
  return askOf(
    (input.questions as Record<string, unknown>[]).map(q => ({
      text: said(q.question, 1000),
      options: (Array.isArray(q.options) ? (q.options as Record<string, unknown>[]) : []).map(o => ({ label: said(o.label, 200), note: said(o.description, 400) })),
      isMulti: q.multiSelect === true,
    })),
  )
}

// The card open now: its question as published, as Claude asked it, and what answers it from outside the app.
let card: { ask: PersonAsk; questions: { question: string; options?: { label: string }[] }[]; answer: (result: unknown) => void } | null = null

export function resetQuestion() {
  card = null
  answeredAt = 0
}

/**
 * Claude's question card, answered in the app or from the phone, whichever comes first. Answered from the phone, the call
 * ends here with the answer: the app takes its card away, and Claude reads it as any other answer.
 */
export async function orFromPhone<T>(input: Record<string, unknown>, inApp: Promise<T>): Promise<T> {
  let mine: typeof card = null
  const fromPhone = new Promise<unknown>(answer => {
    mine = card = { ask: cardAsk('AskUserQuestion', input), questions: input.questions as [], answer }
  })
  // (The app's own side ends with an error once the phone was first.)
  inApp.catch(() => undefined)
  try {
    return (await Promise.race([inApp, fromPhone])) as T
  } finally {
    if (card === mine) card = null
  }
}

/** What Claude's closing message asks: its last paragraph with a question in it and the list after it, else its last one. */
export function closingWords(answer: string): string {
  const blocks = answer.trim().split(/\n{2,}/).filter(b => b.trim())
  const at = blocks.findLastIndex(b => /[?？][\s*_)"”']*$/m.test(b))
  const isAsked = at >= 0 && blocks.slice(at + 1).every(b => /^\s*(?:[-*•]|\d+[.)])\s/.test(b))
  const plain = (isAsked ? blocks.slice(at).join('\n') : (blocks.at(-1) ?? ''))
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*`]+|^#+ /gm, '')
  return said(plain, 600)
}

/** Claude's turn ended: its last words, for points left open with no question of wrap_up's. */
export function noteClosing(m: Model, answer: unknown) {
  m.closing = typeof answer === 'string' ? closingWords(answer) : ''
}

/** A new turn, or the person's own words: the reply suggested before it is no longer meant. */
export function clearReply(m: Model) {
  m.reply = null
  m.closing = ''
}

/**
 * The reply Claude Code suggests in the message box, after a turn. It is written by a small helper without a name, whose end
 * says it (the desktop app raises no event of its own for it). One short line; any other helper's answer is longer.
 */
export function noteReply(m: Model, text: unknown): boolean {
  const reply = typeof text === 'string' ? text.trim() : ''
  if (m.phase === 'working' || m.reply || !reply || reply.length > 120 || /[\n{}<>]/.test(reply) || reply.split(/\s+/).length > 14) return false
  if (scrubSecrets(reply) !== reply) return false
  m.reply = reply
  return true
}

/** What the phone shows of the question: null while the chat asks nothing. */
export function questionFor(m: Model) {
  if (!needsPerson(m)) return null
  const waiting = (m.actions ?? []).find(a => a.isWaiting)
  if (waiting) return waiting.ask ? { ...waiting.ask, reply: '', canClose: false, canAnswer: card?.ask.id === waiting.ask.id && waiting.ask.items.every(i => i.options.length) } : null
  const ask = m.asked === 'open' && m.ask ? m.ask : askOf([{ text: m.closing || 'Claude stopped with points still open.', options: [], isMulti: false }])
  const hasOptions = ask.items.some(i => i.options.length)
  return { ...ask, reply: hasOptions ? '' : (m.reply ?? ''), canClose: true, canAnswer: hasOptions }
}

/** The person closed the question unanswered: the chat needs them no more, and leaves as a stopped one until Claude works again. */
export function closeAsk(m: Model) {
  m.asked = null
  m.ask = null
  m.isFaded = true
}

// An answer older than this is no longer meant.
const ANSWER_NOTE_MS = 60_000
let answeredAt = 0

type AnswerNote = { session?: unknown; at?: unknown; question?: unknown; picks?: unknown; isReply?: unknown; isClosed?: unknown }

/** The options picked for each question, as places in its list; null unless they fit it. */
function picksOf(ask: PersonAsk, picks: unknown): number[][] | null {
  if (!Array.isArray(picks) || picks.length !== ask.items.length) return null
  const fits = ask.items.every((item, i) => {
    const mine: unknown = picks[i]
    return Array.isArray(mine) && mine.length > 0 && (item.isMulti || mine.length === 1) && new Set(mine).size === mine.length && mine.every(n => Number.isInteger(n) && n >= 0 && n < item.options.length)
  })
  return fits ? (picks as number[][]) : null
}

/**
 * An answer from the phone (PulseWise Go): a note in ~/.claude/progress/answers/<this session>.json, {v: 1, session, at,
 * question, picks | isReply | isClosed}. It holds no words, only which of the options shown was pressed, and counts for the
 * question it names alone: the words sent are Claude's own options or the reply it was suggested.
 */
export async function readAnswerNote($: Api, now: number) {
  const m = await read($, model)
  const asked = home ? questionFor(m) : null
  if (!asked) return
  const text = await Promise.resolve($.fs.read(`${home}/.claude/progress/answers/${session}.json`)).catch(() => '')
  if (!text) return
  let note: AnswerNote = {}
  try {
    note = (JSON.parse(String(text)) ?? {}) as AnswerNote
  } catch {
    return
  }
  const at = typeof note.at === 'number' ? note.at : 0
  if (note.session !== session || at <= answeredAt || Math.abs(now - at) >= ANSWER_NOTE_MS || note.question !== asked.id) return
  answeredAt = at
  if (note.isClosed === true) {
    if (!asked.canClose) return
    await mutate($, one => {
      closeAsk(one)
      return true
    })
    return redraw($, Date.now())
  }
  if (note.isReply === true) return void (asked.reply && (await sendWords($, asked.reply)))
  const picks = asked.canAnswer ? picksOf(asked, note.picks) : null
  if (!picks) return
  if (card?.ask.id === asked.id) {
    const { questions, answer } = card
    const answers = Object.fromEntries(questions.map((q, i) => [q.question, picks[i]!.map(n => q.options![n]!.label).join(', ')]))
    return answer({ result: { questions, answers } })
  }
  await sendWords($, asked.items[0]!.options[picks[0]![0]!]!.label)
}

/** Sends the answer as the person's own words: it begins Claude's next turn. (A mod's own prompt isn't heard by its own prompt.submit hook.) */
async function sendWords($: Api, text: string) {
  const mark = (from: Model['asked'], to: Model['asked']) =>
    mutate($, m => {
      m.request = text
      if (m.asked !== from) return true
      m.asked = to
      return true
    })
  await mark('open', 'answered')
  redraw($, Date.now())
  const sent = await Promise.resolve($.prompt.submit({ text, asUser: true })).catch(() => ({ drop: 'failed' }))
  // Not taken: the question stands.
  if (sent.drop !== undefined) await mark('answered', 'open')
}

