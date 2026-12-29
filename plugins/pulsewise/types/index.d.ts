// PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
// Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.

/** One point of the chat's task list, with when it started and ended. */
export type Point = {
  name: string
  state: 'pending' | 'running' | 'done'
  started: number | null
  ended: number | null
  /**
   * When one of Claude's own steps first matched this point closely (two words in common) while the list still had it
   * waiting (the list lagging behind); cleared when the turn ends with the point still waiting.
   */
  seenAt?: number | null
  /** When Claude's steps last matched this point: the status line puts Claude's current step here. */
  activeAt?: number | null
  /**
   * Claude's own count for this point (the count tool): pieces done of all it found, and what a piece is ("edits").
   * `none` when Claude said the point can't be counted. `call` is Claude's call count when it last sent one.
   */
  count?: PointCount | null
  /** Claude's estimate for this point, in minutes (the estimate tool), and PulseWise's correction of it by past ones. */
  estimateMin?: number | null
  correctedMin?: number | null
  /** Time this point spent waiting on the person (Claude's turn over or stopped while it was open), in ms. */
  heldMs?: number
  /** Claude's call count when this point started (the count reminder counts calls from there). */
  startCall?: number | null
  /** Claude's call count when PulseWise last reminded it to count this point. */
  remindedCall?: number | null
  /** Claude's call count when the point's count last moved (more done, or a new total): a stalled part is asked about. */
  movedCall?: number | null
  /** The movedCall a stalled-part note was sent for: one note per stall. */
  stallTold?: number | null
  /**
   * The point's sub-tasks, as Claude counts them (the count tool's `sub` / `subs`): with them, the point's own count is
   * theirs (subCount). Shown under the pulse while the point runs: a bar, a list with counts, or names (subForm).
   */
  subs?: SubTask[] | null
  /**
   * When Claude's wrap_up left this point open because its work still ran (a job, agent or command): shown as running
   * in the background, ticked when that work ends; cleared when Claude's turn starts. A short count of Claude's own is
   * not such work: its point stays open, waiting for the person, with no wrappedAt.
   */
  wrappedAt?: number | null
  /**
   * The time still to go Claude last gave for this point (the estimate tool: an estimate, corrected like the
   * list's, or a refresh, as given), with when it came and the point's held time then: the list's total time left counts
   * from it.
   */
  eta?: Eta | null
  /** Its time is mostly a machine's, an agent's or another chat's (the estimate tool's `runs`); missing where none was marked. */
  isRun?: boolean
}

/**
 * Minutes still to go as Claude gave them (an estimate corrected by past ones; a refresh as given), when, and the
 * held time (ms) then. The list's also keeps the minutes as sent (`said`), for the time left's hover note, and by how
 * much its figure is over its points' added up (`scale`; missing when it isn't).
 */
export type Eta = { min: number; at: number; held: number; said?: number; scale?: number }

/**
 * One sub-task of a point: its pieces done of all it has, and what a piece is ("clips"). `none` when it can't be counted
 * (shown by name only); `finished` marks such a one done. `min`: Claude's minutes for it, its share of the point.
 */
export type SubTask = { name: string; done: number; total: number; unit: string | null; none?: boolean; finished?: boolean; at: number; min?: number }

/**
 * Claude's own count for a point, as the count tool last sent it. `peak` is the most pieces it ever counted done for
 * the point: a count that never went past 0 stands aside for the point's background work while Claude waits on it.
 */
export type PointCount = { done: number; total: number; unit: string | null; at: number; call: number; none?: boolean; peak?: number }

/** One step inside a helper job (a script that reports its own progress). */
export type TaskStep = {
  name: string
  state: string
  done: number | null
  total: number | null
  started: number | null
  ended: number | null
  estMs: number | null
  weight: number | null
  /** '%' when done/total are a percentage or a time share, not a count of items. */
  unit?: string | null
  /** Its time in earlier stretches (ms), when it was finished and then started again; `started` is its last stretch's. */
  spentMs?: number
  /** Its count when that last stretch began: its pace is what it has done since. */
  fromDone?: number
}

/**
 * Where a piece of background work stands:
 *   running        working, and counted: the bar is busy while it runs
 *   silent         a helper job not heard from (past its ttl, or its process could not be checked): not counted, not
 *                  ended; it runs again the moment its file reports
 *   betweenTurns   an agent the app lists as idle (or by a word PulseWise does not know): not counted, not ended; it
 *                  runs again when the app says so or it acts
 *   done, failed   ended, once (`ended` is set only here); only an agent that acts again, or a job the bar ended
 *                  itself whose own file reports after that, comes back from them
 * Beside the state, `coveredBy` marks a background command whose helper job reports it (covered: not counted itself,
 * its job is) or a stopped job a redo replaced (superseded: ended, hidden).
 */
export type TaskState = 'running' | 'silent' | 'betweenTurns' | 'done' | 'failed'

/** One piece of background work: a background command, an agent, or a helper job. */
export type Task = {
  id: string
  kind: 'shell' | 'agent' | 'job' | 'task'
  name: string
  /** Index of the task-list point it belongs to; -1 for work outside the list. */
  point: number
  /** Explicit point name a helper job asked for. */
  pointName: string | null
  started: number
  /** When it ended: set only once it is done or failed. */
  ended: number | null
  state: TaskState
  /** When it went silent or between turns (its time stands still from then). */
  pausedAt?: number | null
  /** The agent whose end closed or quieted this task of its own: it reopens if that agent acts again. */
  heldBy?: string | null
  /** Its end was told with a toast and the taskbar flash: an end after a revival is not told again. */
  announced?: boolean
  /** A job whose own file said it ended (not the bar, on its process looking gone or a stop): that end stands. */
  endedByFile?: boolean
  steps: TaskStep[]
  actions: number
  command: string | null
  script: string | null
  pid: number | null
  heartbeat: boolean
  updated: number
  /** A helper job that reports this background command's progress. */
  coveredBy: string | null
  /** The background agent this task belongs to (its commands and step-by-step jobs). */
  owner?: string | null
  /** An agent's recent commands, to recognise the jobs it starts. */
  commands?: string[]
  /** An agent's model as the app names it ("fable", "claude-opus-5-5"): shown as a short tag with it. */
  model?: string | null
  /** A job with no process to watch stays alive this long after its last report. */
  ttl?: number | null
  /**
   * A job of an earlier list, first read after a new list was written (a restart, a late file): it never joins the
   * current list's points by number, and once ended it leaves the bar (reapStale).
   */
  older?: boolean
  /** The stopped job this one redoes (its name), shown on its line. */
  redoOf?: string | null
  /** A server or watcher that keeps running (its words, or Claude said so): not progress, kept off the pulse. */
  service?: boolean
  /** Claude's call count when it started, and when PulseWise last reminded Claude of it running on with no count. */
  startCall?: number
  remindedCall?: number | null
  /** An agent whose brief got PulseWise's progress lines (a working agent, not a look-up one): its follow-ups get them too. */
  briefed?: boolean
  /** Progress lines a follow-up (SendMessage) left for this agent, handed to it once with the answer to its next call. */
  followUp?: string
  /**
   * The points (indexes) an agent's last progress lines named, and how they stood then (planKey: names and parts). When
   * the list renames or re-plans them, the agent's next call brings fresh lines with the line to restart its job.
   */
  briefedOn?: { points: number[]; key: string }
  /** A helper job whose command has printed a while with no count (its file says so), and whether Claude was told. */
  noCount?: boolean
  noCountTold?: boolean
  /** A running job on a point with listed parts whose steps fill none of them, and Claude was told once. */
  partsMissTold?: boolean
  /**
   * A background command that only waits (a sleep, a wait-and-wake timer, a loop polling for a file or a process):
   * Claude's check on its own work, not work. Kept off the bar altogether, its tracks too (it is a service as well).
   */
  waits?: boolean
  message: string | null
}

export type Activity = { label: string; started: number; toolUseId: string; isWaiting?: boolean; ask?: PersonAsk }

/** A line of "Done so far"; `id` is the task's, so a task that ends again replaces its line instead of adding one. */
export type LogEntry = { text: string; ok: boolean; at: number; id?: string }

/**
 * Where this chat's own turn stands:
 *   idle             no turn seen yet
 *   working          Claude's turn is running
 *   awaitingReply    its turn ended with points still open: Claude's own part stands still until the next turn
 *   stoppedByPerson  the person pressed Stop with points still open: the same, and the list is not counted as busy
 *   finished         its turn ended with nothing left open
 */
export type ChatPhase = 'idle' | 'working' | 'awaitingReply' | 'stoppedByPerson' | 'finished'

/** Another local chat, as that chat published its progress: shown behind "Other pulses". */
export type SideChat = {
  session: string
  title: string
  pct: number
  busy: boolean
  line: string
  updated: number
  segs: { name: string; fill: number; state: string; weight: number }[]
  /** When that chat's work finished (none while it works). */
  finishedAt?: number | null
  /** When the person last opened that chat, from the app's own record of it. */
  focusedAt?: number | null
  /** That chat waits on the person: a question to answer, or Claude stopped with points still open. */
  needsInput?: boolean
  /** The person pressed Stop in that chat with points still open, and nothing of it runs now. */
  isStopped?: boolean
  /** That chat's id in the app (local_…): its own record there says when the person last opened it. */
  host?: string
  /** The name of that chat's project folder, when it is not this chat's. */
  place?: string
  /** About how long that chat's work has left, in ms, when every part still to do can tell (as of `updated`). */
  left?: number | null
  /** When this chat first listed it: its spot in the list, oldest on top. */
  listedAt?: number
}

export type Model = {
  points: Point[]
  tasks: Task[]
  /** Claude's tool calls running now, oldest first: several can run at once. */
  actions?: Activity[]
  log: LogEntry[]
  side: SideChat[]
  /** When the last point or task finished, once nothing is left running. */
  finishedAt: number | null
  /** Where this chat's own turn stands; kept here, so a hot reload of the code mid-turn keeps it. */
  phase: ChatPhase
  /** When the phase began: Claude's own part of the open points stands still from then while it waits or is stopped. */
  phaseAt: number | null
  /** The main loop's turns, counted, and the turn that last wrote or updated the task list. */
  turn: number
  listTurn: number
  /**
   * Helper jobs this bar ended or took off, by id, with their file's `updated` then: a re-read of a file (after a
   * reload) never brings one back unless the file reports again since.
   */
  closedJobs: Record<string, number>
  /** Claude's own tool calls in this chat's main loop, counted (the count reminder measures by them). */
  calls?: number
  /** When Claude's turn ended with points open and nothing of its own running: it waits on the person from then. */
  waitFrom?: number | null
  /** Since when only points left open ask for the person, with no question of Claude's (followAsk); null while they don't. */
  asksFrom?: number | null
  /** That went on for ASKS_FOR_MS (fadeAsk): the chat asks no more, and leaves until Claude works again (isAtRest). */
  isFaded?: boolean
  /** The current list: when it was written, Claude's estimate for all of it (minutes) and when that came, its held time. */
  list?: ListInfo | null
  /** Short labels for names longer than the bar shows whole, written by a small model (Haiku): name -> label. */
  labels?: Record<string, string>
  /** Notes for Claude waiting for its next call (the organised plan for a new list). */
  notes?: string[]
  /** The small model's layout of the current list (organiseList), kept to quote a point's parts when it starts. */
  plan?: Plan | null
  /** A layout asked for and not yet answered: the list's start, when it was asked, and how many times. */
  planAsk?: { list: number; at: number; tries: number } | null
  /** The person's latest message, for the small model (kept in memory with the model, never on disk). */
  request?: string
  /** Claude's steps since that message, by their labels, for the small model. */
  recent?: string[]
  /** The list (its start) whose long foreground command was already pointed at the helper: once per list. */
  longToldList?: number | null
  /** The turn whose wrap_up came (turn.complete runs the same end-of-turn tick when a turn ends without one). */
  wrapTurn?: number | null
  /** That turn asked the person nothing and left only short counts open: the list leaves the bar (isAtRest). */
  isLeft?: boolean
  /** The app has wrap_up (one came in this chat): Claude asks through it, so a turn that ends without one asked nothing. */
  hasWrapUp?: boolean
  /** What wrap_up asked the person: open until they write (the chat needs them, its list finished or not: needsPerson), then answered until that turn ends. */
  asked?: 'open' | 'answered' | null
  /** That question with its buttons, as the phone shows it (question.ts). */
  ask?: PersonAsk | null
  /** Claude's last words of the turn, for points left open with no question of wrap_up's; and the reply the app suggests to them. */
  closing?: string
  reply?: string | null
  /** Points Claude ticked this turn that were refused as never started (by name): the turn's end ticks them (wrapUp). */
  refusedTicks?: { turn: number; names: string[] } | null
}

/** What Claude asked the person: one question, or a card's few, each with its options (none: answered in Claude alone). */
export type PersonAsk = { id: string; items: { text: string; options: { label: string; note: string }[]; isMulti: boolean }[] }

/** The part of the model kept with the conversation (keptPart): the list, its counts, times and estimate. */
export type KeptList = Pick<Model, 'points' | 'list' | 'plan' | 'labels' | 'turn' | 'listTurn' | 'calls' | 'waitFrom' | 'asksFrom' | 'isFaded' | 'phase' | 'phaseAt' | 'finishedAt' | 'closedJobs' | 'wrapTurn' | 'isLeft' | 'hasWrapUp' | 'asked' | 'ask' | 'closing' | 'reply' | 'longToldList'> & {
  /** The conversation that kept it (its session id). */
  session?: string
}

/** One part of a point in an organised plan: its pieces and what they are, or none for one that can't be counted. */
export type PlanPart = { name: string; total?: number; unit?: string; none?: boolean }

/**
 * A point of an organised plan: its parts when it works through two or more named things; else its own count (total
 * and unit) when it is one thing or pieces of one kind; neither when the things it works through aren't named yet.
 */
export type PlanPoint = { name: string; parts: PlanPart[]; total?: number; unit?: string }

/** A list as the small model laid it out: its heading, and each point with its parts. `list` is the list's start. */
export type Plan = { list: number; at: number; heading: string; points: PlanPoint[] }

/** The current task list as a whole, for the estimate and the time log. */
export type ListInfo = {
  started: number
  /** The start of the list this one replaced; null (or missing) for a chat's first list. */
  prior?: number | null
  estimateMin: number | null
  /** The estimate corrected by how past ones turned out; null before enough are on record. */
  correctedMin?: number | null
  /** Time the whole list spent waiting on the person, in ms. */
  heldMs: number
  /** Written to the time log already (finished, or replaced by a new list). */
  logged: boolean
  /** The request the list is for, in a few words (the estimate tool's `heading`): shown over the pulse. */
  heading?: string | null
  /** Claude's call count when the list started, for the ask to lay out every point's parts (partsNote). */
  call?: number
  /** That ask was checked once for this list (sent, or not needed). */
  partsTold?: boolean
  /** The ask for a missing estimate or heading was checked once for this list (estimateDue). */
  estimateTold?: boolean
  /**
   * The time still to go for the whole list as Claude last gave it (an estimate, or a refresh since), for the
   * total time left in the row over the pulse. A refresh moves only this: the time log keeps the estimates.
   */
  eta?: Eta | null
  /** Points were added or replaced since the last estimate: the next one is the grown list's own, not a refresh. */
  hasGrown?: boolean
  /**
   * The last estimate that came after the points changed: minutes still to go as sent and as corrected, and how long the
   * list had run by then (waits for the person left out). The time log learns from it rather than from the first.
   */
  plan?: { estimateMin: number; correctedMin: number | null; ranMs: number } | null
}

declare module 'claude-code' {
  interface PluginState {
    'pulsewise': {
      model: Model
      tick: number
      selected: string | null
      showDone: boolean
      showSide: boolean
      /** The band folded down to one row by its chevron. */
      folded: boolean
      /** The list kept with the conversation (lasts: transcript), brought back after a restart, resume or compaction. */
      kept: KeptList
    }
  }
}
