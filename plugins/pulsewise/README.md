# PulseWise

PulseWise — a live bar for everything Claude is doing.

PulseWise draws a progress bar under the chat's task list. Each point of the list is one beat of the bar, as wide as
the time it takes. Every background agent, command or counted script gets its own track. The other chats open on this
computer (local ones, from any project) show their own bars behind an "Other pulses" button, and clicking one takes you to that chat. The bars fill
from real work (the task list, Claude's tool calls, background jobs and scripts' own counts), not from Claude
remembering to update anything. Drawing it costs no Claude tokens; the short notes it gives Claude do (see "What it tells Claude").

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/pulsewise-dark.png">
  <img alt="PulseWise above the prompt box: a six-point task list under its heading at 47% with 11 min left, two tracks (a render and an agent), the Done and Nudge buttons, and the PulseWise lockup" src="images/pulsewise-light.png" width="792">
</picture>

## Install

From a terminal:

```bash
claude plugin install pulsewise --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools`, then `/plugin install pulsewise@zoke`.

To update, send Claude "Update Folio, PulseWise and MarkRoom from https://github.com/Zoke-Hub/claude-tools: read its
UPDATE.md and follow it.", then restart the app. `claude plugin update pulsewise@zoke` alone keeps the copy you have when
an update keeps the version number; the repository's `UPDATE.md` reinstalls it then.

## What it needs

- Claude Code 2.1.308 in the desktop app (Code tab), the version it was tested on. The band under the task list is
  the desktop app's own panel. In the terminal, PulseWise shows a one-line status instead. Phone and web clients of a
  Remote Control chat show neither.
- Python 3.9 or later (`python3`, or `python` on Windows) for the helper scripts use to report their counts. It uses
  only Python's standard library.

## PulseWise Live (optional)

PulseWise Live is a small companion app that shows the same progress outside Claude, in a pill that stays on your screen
while you work in other programs: at the bottom left on Windows, at the top on a Mac. When a chat needs you, the pill
says so.

<img alt="PulseWise Live on Windows. Top: the pill on the taskbar, saying that the chat Travel photo sorter needs you, with three more chats. Bottom: the list it opens into, with four chats, their bars, percentages and time left" src="images/pulsewise-live.png" width="480">

- **Every chat in one place:** point at the pill and it opens into a list of your working chats, each with its bar, its %,
  its time left and what it is doing.
- **One click to a chat:** click a chat to open it in Claude. The hand on the list is Nudge, as in the band.
- **Out of the way:** the arrow tucks the pill away at the edge of the screen. A chat that finishes stays green until you
  open it, for 2 hours at most.

**What it needs:** PulseWise, and Windows 10 or 11, or macOS 14 or newer (Apple silicon or Intel).

**How to get it:** `claude plugin install` doesn't bring it. It comes with Zoke's setup pack,
[Zoke-Hub/claude-setup](https://github.com/Zoke-Hub/claude-setup), and can be installed without the rest of the pack. Once
PulseWise is installed, send Claude:

```
Install PulseWise Live from https://github.com/Zoke-Hub/claude-setup: download the pack, run its `sync.py live --live yes` and install nothing else from it.
```

It isn't registered with Apple or Microsoft, so your computer may warn you the first time it opens. It opens at login
only if you turn that on in its menu.

Once it is set up, it comes and goes with Claude: PulseWise starts it when a chat begins to work, and it closes when you quit the Claude app. If you quit it
yourself, it stays closed until you open it, or until Claude has been restarted and a chat begins to work.

## PulseWise Go (optional)

PulseWise Go shows the same progress on your phone: which chats are working, how far each one is, and which one needs you, with Claude's question to answer right there, at home
and, if you set that up, away from home with notifications. It is a page your own computer shows, for an iPhone or an Android phone; Android
has an app of its own for it too. It works while PulseWise Live runs.

**How to get it:** once PulseWise and PulseWise Live are installed, send Claude:

```
Install PulseWise Go from https://github.com/Zoke-Hub/claude-tools: read apps/pulsewise-go/README.md and follow its steps for Claude.
```

What it needs, how it keeps your chats private, and how to take it away: [its own page](../../apps/pulsewise-go/README.md).

## The parts

| Name | What it is |
|---|---|
| pulse | a chat's main bar |
| beat | one segment of the pulse: one point of the task list. Click it to open its close-up |
| heading | what the task list is for, in a few words, on its own line over the pulse the whole time (the chat's name when a list has none) |
| chevron | the arrow at the heading's right end: it folds the band down to one row and, pointing up, brings the whole band back |
| folded band | this chat's pulse as one row, the way another chat's shows under "Other pulses": the heading, the %, a thin bar of the points and what runs now. Its bar unfolds it too |
| now line | the line under the heading while no beat is open: the point Claude is on and the part it is doing ("2. Work the notes into r03 · Note 2: photo entrance · 1 / 2 changes"), with the whole list's % and time left at its right end. With no time left to show, the % stands beside the pulse; once the list is done, the line says how long it took |
| waiting row | "Waiting for your answer": the band's one row while Claude has asked you something and no list is on the bar. It goes when you answer |
| readout | the now line's place while a beat is open: that beat's name, status and %, with a × to close it |
| sub-tasks | a point's parts, in its opened beat's close-up: its bar, a list with their counts, or their names |
| track | a background job's bar, under "Tracks" |
| sweep | the light block moving through a bar: work going on that has no count to measure |
| Other pulses, Done, Nudge | the buttons under the band. Nudge asks Claude to bring the task list and its counts up to date |

## How a beat fills

A beat fills from what it is told, never from a guess:

- **Claude's own work** fills by Claude's count: when a point starts, Claude sizes it by its pieces (files to change,
  cases to run) and sends the count through PulseWise's `count` tool as the pieces finish, in the same message as its
  other calls. The close-up shows it as "Claude · 2 / 5 edits". If more pieces turn up, the total grows and the fill
  steps back a little: it stays honest. A point Claude can't size shows as moving, with no fill.
- **Sub-tasks.** A point with parts of its own (footage rows FF6 to FF9, two notes) gets them as sub-tasks, each with
  its own count, and the point's count is theirs. They show in the beat's close-up, when you open it: as its bar, one
  segment per sub-task, when they are counted in one unit with a few pieces each and the point takes 2 minutes or more
  ("FF8 · 1 / 4 clips"); as a list with their counts when they are short ("Note 2: photo entrance 1 / 2 changes"),
  done ones bright; by name only when they can't be counted. Either way they take the place of Claude's own part.
  Claude gives each part its minutes too, so the point's % and the close-up weigh a long part more than a quick one; a
  part without minutes counts as the average of the others.
- **A job fills the part it was listed as.** A render, upload or check listed as a sub-task ("r03 render") is filled by
  its job when it runs ("Render A7 r03", matched by name within its point): one piece of work, under its listed name
  on the bar, its track and the readout, moving with the job. A job no sub-task names joins its point as a part of its
  own. Where the point has one part alone and its job has several steps, the opened beat shows those steps, as the track does.
- **Background jobs** fill by the counts their scripts report through the helper. A command and the job it starts
  show as one bar, and a job that names its point (`--point 3`) joins that point. A step's time is measured from the
  start: steps reported late or skipped over share the time since the last report, and a step's numbers count the
  items inside it ("Tests · 14 / 16 tests"), never the step's own place in the list.
- **Background agents** get PulseWise's progress lines in their brief, added by PulseWise itself: their job carries
  the agent's own name and its point's number, so it lands on its own beat. An agent that only looks things up
  (Explore, Plan) is left alone. A job with no point goes to the agent that started it, else to the best-named one.
  An agent running a different model from the chat shows it as a tag ("· Fable"), and a beat whose one agent is named
  like it says "Agent (Fable)" once instead of repeating the name.
- **Servers and watchers** (a preview server, a file watcher) are not progress: they show under Tracks as "serving"
  and never hold the bar open.
- A point whose jobs are done but whose own work has no count stops just short of full until it is ticked.
- A job that stops reporting shows "no report" after its time (30 minutes unless it says otherwise) and waits, since
  it may report again. One whose command or agent was stopped ends with it, and one with no report for 2 hours leaves
  the bar as stopped (a power cut, say); it comes back if it reports after all. A script whose heartbeat stops while
  the process list can't be read ends as stopped after 2 minutes.
- A job counts only on its own chat's bar and its own list. A new list starts clean: an ended job of an earlier list
  never shows on it, and a job of an earlier list still running joins a point only by its name, never by its number.
  A failed job shows as failed only while its own list is current.
- Changes to the task list (points added, taken off, renamed) show at once; a point renamed in place keeps its time
  but starts with no count or parts, and ended work under its old name leaves it.
- A name longer than 32 characters gets a short label for the bar, written by a small model (Haiku), once per name.
  The long names of one list go together in one call, so their labels read apart; each keeps its name's first word,
  and none cuts a word short.
- A hover box shows a beat's or a button's full text only while the pointer is on it, inside the band.

## What it tells Claude

- **What the bar is for (always on).** Once per conversation, and again after every compaction, PulseWise tells Claude
  in plain words what the bar is for, so Claude can judge any case by it rather than by a rule for each (about 1,000
  tokens in all): you follow its work on the bar instead of reading its messages, so the bar shows (1) the whole plan
  at once: one point per job, and every point's parts laid out with the list, the renders, uploads and checks included,
  each in the pieces it finishes one by one (a beat stays still until its point's work runs);
  (2) each piece of work once, counted in the things worked on (notes, clips, renders, files), never "steps", with a
  job named as the part it does so it fills it; (3) the truth about now: counts move as pieces finish and before a
  slow call; (4) the plan current: work and counts follow the list as it now stands. Then how to tell it: the task
  list, the `count` and `estimate` tools, the helper for anything over about half a minute, names of 32 characters or
  fewer.
- **New lists laid out (on unless you turn it off).** When Claude writes a new list, a small model (Haiku) lays it out
  against those four aims in the background, from your latest message, the draft and what Claude has done since: one
  job per point (a point joining two jobs is split), each point's parts in real units, its renders, uploads and checks
  listed up front, and a heading. Claude gets the plan with one of its next calls (about 200 tokens) and sends what
  fits. One Haiku call per new list (about 1,500 tokens in, 300 out); a list Claude sends back from the plan isn't laid
  out again.
- **Agents' briefs.** Each background agent that does work gets about 250 tokens of progress lines added to its brief:
  its job's name, its point's number, how to name and count its parts, and the list's other open points, which it
  leaves alone. An agent whose brief names several points by number gets one progress job per point. After a follow-up
  message the agent gets the lines again with the answer to its next call, with its point's number as the list stands
  then (or the points the message names); the message itself goes out unchanged, so auto mode's review still holds.
- **Count reminders.** A point that starts without a count is asked for one at once (about 60 tokens); when the plan
  laid out its parts, the reminder quotes them, ready to send. A count gone 8 of Claude's calls without a change, or a
  background command still running 20 calls on with none, gets a one-line note at Claude's next step, at most once per
  8 calls a point (40 a command). For background work Claude can answer that it keeps running (a server) or is done.
- **Headings and estimates.** When Claude writes a new task list, it is asked for its heading (about 40 tokens); a list
  of more than three points, or one with background work running, is also asked (about 60 tokens) for its estimate:
  minutes of clock time for the whole list and for each point, decimals allowed. See "The time log".
- **Nudge.** Nudge brings the bar up to date and writes nothing in the chat. While Claude works, a short reminder (about
  100 tokens) goes with the answer to its next tool call. With Claude idle, PulseWise asks it over a copy of the
  conversation where the list stands ("Checking…" on the button) and puts the answer on the bar: no message, no turn, no
  reply. That question reads the whole conversation once, from the cache while it is warm. If no answer comes, the
  reminder waits for Claude's next tool call. One press asks once.
- **Side-by-side planning (on unless you turn it off).** When Claude writes a new task list, PulseWise asks it to start the points that need nothing from each other at the same time, as background agents or commands, without being asked. See Settings to turn it off.

## The time log

Each task list that ran is written, once finished (or when a new list replaces it), as one line of
`~/.claude/progress/eta-log.jsonl`: Claude's estimate beside the real time, for the list and for each point, with the
time spent waiting for your replies left out, the list's heading, the point's count, which computer and which model.
Once three lists are on record, PulseWise corrects each new estimate itself by how past ones turned out (the median of
real time over estimated, recent lists counting more) and logs the corrected time beside it. Points that are mostly a
machine's, an agent's or another chat's work (Claude marks them: `runs`) are corrected by how such points turned out,
which is far less than Claude's own calls; and minutes beyond the longest estimate on record are kept as Claude gave
them, since nothing is known of lists that long. It goes by the nearest
work it knows: this chat's own past lists once there are three, else the project's, else all of them (only those by the
same Claude model, once there are enough of them). The bar sizes each point not yet done by that point's estimate,
corrected (as sent until there are enough on record), so the points ahead show the work they hold; a running point
grows past its estimate once it takes longer. A point with no estimate takes the chat's typical point length.

From the estimate, the row over the pulse shows the whole list's time left beside its % ("6 min left"): what the open points still
hold of the corrected estimate, at the pace the list has really gone (waits for your replies left out). A list whose first
points took longer than given shows more time for the rest, and one that goes faster shows less; a point running past
its time still has a part of its length to go, so the time left never runs out with work still to do. Running work's own
time left stands in wherever it can tell, and the total is never less than it. It reads "over the estimate" only when
Claude gave the open points no time at all. Nudge asks for a fresh estimate, and so does adding points to the list (a list
never estimated is not asked). The estimate Claude sends after
points were added or replaced is the list's real plan: it is corrected like the first one, logged beside it with the
time the list had already run, and later estimates learn from it. One sent with the points as they were (after a Nudge,
or a check on the time left) is a refresh: it renews only the time left, shown exactly as Claude gives it. The estimate
tool's reply names the figure the bar shows, and Claude tells you that figure, so its words and the bar always agree.

To bring in the log from another computer, append its lines to this file: each line names its computer.

## The helper

The plugin carries its helper, `progress.py`, with the two files it needs beside it (`progress_files.py`,
`progress_cli.py`). When PulseWise starts, it copies the helper to `~/.claude/progress/progress.py` if it is missing there or older, so scripts and agent briefs have one fixed path to
call:

```bash
python3 ~/.claude/progress/progress.py run --name "Render" -- ffmpeg -i in.mov out.mp4
```

`run` passes the command's output through unchanged and reads its progress from that output: ffmpeg's `time=`, `NN%`
or `done/total` lines. A Python script can `import progress` from that folder and use `progress.job`,
`progress.step` and `progress.track`. To try it, run `python3 ~/.claude/progress/demo.py`, a 20-second demo.

Step by step from a shell, `start "Board" --step "Cut, then sort" --step "Stills"` names the steps, each exactly as
written. `--steps "Cut,Stills"` is shorter but splits at every comma. A step added along the way (a retry, a check) goes
straight after the running one, and a step started again counts only the time it ran.

When a job's steps differ a lot in size, give each step its weight or item count at `start`, or every step counts as
an equal share: `progress.py start "Board" --steps "Encode:12,Stills:0.5"` (a rough length after the step's last colon; a
step with none takes the others' average) and `--totals "Encode:12 videos"` (its items, known before it runs), or, with
`--step`, `--step-weight "Encode" 12` and `--step-total "Encode" "12 videos"`.

A job's time left is measured when its remaining steps were sized (by a weight or a past run), or when its last step is
counting: its own items over its own time. Only a measured time may stand in for Claude's estimate of the list. A rough
one (equal shares, or items counted across steps) shows only where Claude estimated nothing, and not at all where its
steps count different things: beside an estimate, a track that is all its point has says the point's time left, so the
two never differ. No time left says less than the step running now still needs at its own pace.

## Where it keeps data

Everything stays in `~/.claude/progress/` on your computer. PulseWise sends three things anywhere, all through Claude
Code's own connection. Two go to Haiku: a name longer than 32 characters, for its short label on the bar; and, for each
new task list (setting `organiseLists`), your latest message (up to 2,000 characters), the draft list and the names of
Claude's steps since, to lay the list out. Your message is kept in memory only, never on disk. The third is a press on
Nudge while Claude is idle: the chat's own model reads a copy of the conversation (see "What it tells Claude").

- `jobs/`: one small status file per job. Finished ones are removed after a day.
- `chats/`: each chat's progress, its points and their parts, which the other local chats read for "Other pulses", and PulseWise Live and PulseWise Go for theirs. A chat
  that waits for your answer says it needs you there until you answer, with or without a list. One that only stopped with
  points still open, and asked nothing, says so for 5 minutes, then leaves until Claude works in it again. A file nobody has
  touched for two days is removed. `chats/.seen.json` remembers which stopped chats you have already seen.
- `nudges/`: presses on Nudge from outside a chat. PulseWise Live leaves a small note here for each chat, which that
  chat answers once, as if its own Nudge button had been pressed. Only notes under a minute old count, and nothing but
  the press itself is read from them. The folder is missing when nothing outside presses Nudge.
- `answers/`: your answers from PulseWise Go. A chat's file in `chats/` holds what Claude asks there with its options; a note here says which one you
  pressed, that you sent the suggested reply, or that you closed the question. It holds no words of its own, counts for that question alone and for a minute.
- `live-asked.json`, `live-quit.json`: when PulseWise last started PulseWise Live, and when you quit that yourself, so it stays closed. Each goes as Live
  starts again.
- `band-log/`: for each chat, when its windows came and went and whether the app still asked for the band (its last 500 lines, in the words Folio's
  log uses). For finding out why a band went missing; removed after a week. Claude is told the bar is on screen only while the app asks for it.
- `history.json`: how long each step of a job took, used to size the job's next run (the 400 job names used last).
- `eta-log.jsonl`: each task list's estimates beside its real times (see "The time log").

PulseWise also reads the desktop app's own record of each local chat (its title, when you last opened it, and whether
it is archived); a chat used under several Claude accounts has one per account, and the newest counts. "Other pulses"
lists only chats with a point open or work running: a finished or empty pulse leaves at once, and one you stopped leaves
once you open it, or if you were on it when it stopped.

## Settings

| Setting | Default | What it does |
|---|---|---|
| `organiseLists` (Lay out new task lists) | on | When Claude writes a new task list, a small model (Haiku) lays it out for the bar in the background (see "What it tells Claude"). Turn it off to keep Claude's lists as it writes them; Claude is still told what the bar is for. |
| `sideBySide` (Plan side-by-side work) | on | When Claude writes a new task list, PulseWise asks it to start the points that need nothing from each other side by side, as background agents or commands, without being asked (the rule once per conversation, then a line with each new list or added point). The rule lets a big but mechanical point go to an agent on a cheaper model, but only under the rules in `progress/cheaper-agents.md`. Turn it off if you'd rather Claude work through a list one point at a time. |

To change it, run `claude plugin configure pulsewise` in a terminal, or open `/config` in an interactive `claude`
terminal. You can also set it in `~/.claude/settings.json`:

```json
"pluginConfigs": { "pulsewise@zoke": { "options": { "sideBySide": false } } }
```

Settings take effect when the plugin next loads, after a restart or a new chat.

## Uninstall

```bash
claude plugin uninstall pulsewise@zoke
```

Then delete `~/.claude/progress/` if you don't want its job history.

## Licence

Free to use, paid work included, and to share unchanged. Fixes only, with no other changes. See [LICENSE](LICENSE).
PulseWise · by Zoke · Copyright 2026 Zoke.
