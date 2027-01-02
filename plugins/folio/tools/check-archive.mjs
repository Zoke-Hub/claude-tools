#!/usr/bin/env node
// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Compares each chat's own file with Folio's copy of it, and lists, by kind,
// what the copy holds and what it doesn't. Reads only.
//   node tools/check-archive.mjs [start of a chat's id ...] [--sessions <folder>]
// Ends with an error when something that belongs in the copy is missing. Words
// Folio hides on purpose (passwords, codes) are missing by design: a message
// whose other words are there counts as kept.

import { createReadStream, existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { isMainThread, parentPort, Worker, workerData } from 'node:worker_threads'

import { archiveOf, compare, KEPT, LEFT_OUT } from './archive-kinds.mjs'

const AT_ONCE = 6

async function checkChat({ own, dir }) {
  const originals = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => JSON.parse(readFileSync(join(dir, f), 'utf8')))
  const kinds = await compare(createInterface({ input: createReadStream(own, { highWaterMark: 2 ** 22 }), crlfDelay: Infinity }), archiveOf(originals))
  const subs = join(own.slice(0, -6), 'subagents')

  return { kinds, helpers: existsSync(subs) ? readdirSync(subs, { recursive: true }).reduce((sum, f) => sum + statSync(join(subs, f)).size, 0) : 0 }
}

async function main() {
  const args = process.argv.slice(2)
  const at = args.indexOf('--sessions')
  const sessions = at >= 0 ? args.splice(at, 2)[1] : join(homedir(), '.claude/folio/sessions')
  const projects = join(homedir(), '.claude/projects')
  const files = new Map(readdirSync(projects, { withFileTypes: true }).filter(d => d.isDirectory()).flatMap(d => readdirSync(join(projects, d.name)).filter(f => f.endsWith('.jsonl')).map(f => [f.slice(0, -6), join(projects, d.name, f)])))
  const chats = readdirSync(sessions)
    .filter(id => args.length === 0 || args.some(a => id.startsWith(a)))
    .map(id => ({ id, own: files.get(id), dir: join(sessions, id, 'originals') }))
    .filter(c => c.own !== undefined && existsSync(c.dir))
    .sort((a, b) => statSync(b.own).size - statSync(a.own).size)
  const total = {}
  let helpers = 0
  let done = 0
  const waiting = [...chats]
  // Several chats at once, the biggest first, each in a thread of its own.
  const next = async () => {
    for (let chat = waiting.shift(); chat !== undefined; chat = waiting.shift()) {
      const got = await new Promise((ok, no) => new Worker(fileURLToPath(import.meta.url), { workerData: chat }).on('message', ok).on('error', no))
      const { kinds } = got
      helpers += got.helpers
      const bad = KEPT.filter(k => (kinds[k]?.missing ?? 0) > 0)
      console.log(`${++done}/${chats.length} ${chat.id.slice(0, 8)} ${bad.length === 0 ? 'whole' : bad.map(k => `${k}: ${kinds[k].missing} of ${kinds[k].all} missing (${kinds[k].examples[0]})`).join('; ')}`)
      for (const [k, v] of Object.entries(kinds)) {
        const t = (total[k] ??= { all: 0, missing: 0, bytes: 0 })
        for (const f of ['all', 'missing', 'bytes']) t[f] += v[f]
      }
    }
  }
  await Promise.all(Array.from({ length: AT_ONCE }, next))
  const mb = n => `${(n / 2 ** 20).toFixed(1)} MB`
  for (const k of KEPT) if (total[k]) console.log(`${k}: ${total[k].all - total[k].missing} of ${total[k].all} kept`)
  for (const [k, why] of Object.entries(LEFT_OUT)) if (total[k]) console.log(`not kept, ${k}: ${total[k].missing}, ${mb(total[k].bytes)} (${why})`)
  console.log(`not kept, what helpers did themselves: ${mb(helpers)} (their own files; their reports are kept)`)
  if (KEPT.some(k => (total[k]?.missing ?? 0) > 0)) process.exitCode = 1
}

if (!isMainThread && workerData?.own !== undefined) parentPort.postMessage(await checkChat(workerData))
else if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main()
