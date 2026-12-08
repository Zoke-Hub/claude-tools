#!/usr/bin/env node
// Folio · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

// Folio's real saving for one chat, from its transcript and Folio's log:
// what the chat really cost, what it would have cost without Folio (with
// Claude Code's own compaction), and the difference, each request priced at
// its own model's rates and shown in tokens' worth at the main model's full
// input price, with Folio's own cost and the price basis. It runs Folio's own
// model (hooks/saving.ts), so it prints the number the panel shows for the
// same chat.
//
//   node real-saving.mjs <transcript.jsonl> [--log <folio log dir>] [--window <tokens>] [--json]
//
// The log folder defaults to ~/.claude/folio/log; the window to a million.
// Needs Node 22.18 or later (it reads the .ts file directly); on an older
// Node 22 it starts itself again with --experimental-strip-types.

import { spawnSync } from 'node:child_process'
import { createReadStream, existsSync, readdirSync, readFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { createInterface } from 'node:readline'
import { fileURLToPath, pathToFileURL } from 'node:url'

const here = dirname(fileURLToPath(import.meta.url))

async function loadModel() {
  try {
    return await import(pathToFileURL(join(here, '..', 'hooks', 'saving.ts')).href)
  } catch (err) {
    if (process.env.FOLIO_STRIPPED !== '1' && /ERR_UNKNOWN_FILE_EXTENSION|Unknown file extension/.test(String(err?.code ?? err))) {
      const again = spawnSync(process.execPath, ['--experimental-strip-types', '--no-warnings', fileURLToPath(import.meta.url), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, FOLIO_STRIPPED: '1' } })
      process.exit(again.status ?? 1)
    }
    throw err
  }
}

function argsOf(argv) {
  const o = { transcript: null, log: join(homedir(), '.claude', 'folio', 'log'), window: null, json: false }
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a === '--log') o.log = argv[++i]
    else if (a === '--window') o.window = Number(argv[++i])
    else if (a === '--json') o.json = true
    else if (o.transcript === null) o.transcript = a
  }

  return o
}

// The chat's lines in Folio's log, day by day, oldest first (rereads.ts logLinesOf).
function logLines(dir, chat) {
  if (!existsSync(dir)) return []
  const lines = []
  for (const day of readdirSync(dir, { withFileTypes: true }).filter(d => d.isDirectory()).map(d => d.name).sort()) {
    const file = join(dir, day, `${chat}.jsonl`)
    if (existsSync(file)) lines.push(...readFileSync(file, 'utf8').split('\n'))
  }

  return lines
}

const o = argsOf(process.argv.slice(2))
if (o.transcript === null || !existsSync(o.transcript)) {
  console.error('Usage: node real-saving.mjs <transcript.jsonl> [--log <folio log dir>] [--window <tokens>] [--json]')
  process.exit(2)
}
const model = await loadModel()
const chat = basename(o.transcript, '.jsonl')
const replay = model.replayChat(model.fromLog(logLines(o.log, chat)), { window: o.window })
// Streamed a line at a time: the transcript is never held whole.
const lines = createInterface({ input: createReadStream(o.transcript), crlfDelay: Infinity })
for await (const line of lines) replay.line(line)
const s = replay.end()
const saved = model.savedOf(s)
const way = model.otherWayOf(o.window, 0)
// Tokens' worth at the main model's full input price, and dollars (costs are kept in dollars a million tokens times tokens).
const worth = x => model.worthOf(s, x)
const dollars = x => `$${(x / 1_000_000).toFixed(2)}`
const main = model.priceOf(s.model)
// Each model as it was priced: its rates, and whether it was known.
const basis = (id, count, isLight) => {
  const p = isLight ? model.lightPriceOf(id, 0) : model.priceOf(id)
  const named = id === '' ? 'not named' : id
  const guessed = p.isKnown ? '' : `  (not on the price list: priced as ${model.DEFAULT_MODEL})`

  return `    ${named}: ${count} ${isLight ? 'calls' : 'requests'} · per MTok input $${p.input}, output $${p.output}, cache read $${+p.read.toFixed(4)}, write $${+(p.input * model.PRICE.write5m).toFixed(4)} (5 min) / $${+(p.input * model.PRICE.write1h).toFixed(4)} (1 h)${isLight && p.model === model.LIGHT_MODEL ? `, past 100k in: $0.5 / $2.5` : ''}${guessed}`
}

if (o.json) {
  console.log(JSON.stringify({ chat, ...s, saved, savedWorth: worth(saved), realWorth: worth(s.real), otherWorth: worth(s.other), ownWorth: worth(s.light), mainModel: main.model, isMainKnown: main.isKnown, compactAt: way.compactAt }, null, 1))
} else {
  const f = x => model.savingFigure(worth(x))
  console.log(`Folio real saving · ${chat}`)
  console.log(`  Real cost (with Folio):        ${f(s.real).padStart(7)}  (${dollars(s.real)})`)
  console.log(`    of it Folio's own calls:     ${f(s.light).padStart(7)}  (${dollars(s.light)}, ${s.lightCalls} calls)`)
  console.log(`  Without Folio (own compaction): ${f(s.other).padStart(6)}  (${dollars(s.other)})`)
  console.log(`  Saved:                         ${f(saved).padStart(7)}  (${dollars(saved)}, ${s.other > 0 ? Math.round((100 * saved) / s.other) : 0}% of the other way)`)
  console.log(`  Requests ${s.requests} · folds ${s.folds} · compactions the other way would run ${s.compactions} (at ${model.savingFigure(way.compactAt)}) · cold returns ${s.colds}`)
  console.log(`  Units: tokens' worth at ${main.model}'s input price ($${main.input} a million)${main.isKnown ? '' : ` (the chat's model ${s.model || 'was not named'} is not on the price list)`}; cache write now ${s.writeRate}x input`)
  console.log('  Price basis, the chat:')
  for (const [id, count] of Object.entries(s.models)) console.log(basis(id, count, false))
  if (Object.keys(s.lightModels).length > 0) console.log("  Price basis, Folio's light calls:")
  for (const [id, count] of Object.entries(s.lightModels)) console.log(basis(id, count, true))
}
