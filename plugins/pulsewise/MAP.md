# PulseWise · code map

Built by `tools/make_map.py` from each file's opening lines; don't edit by hand. `hooks/register.tsx` is the module
`hooks/hooks.json` names; it imports the rest, so there is no load order to keep. For a change, open the file named
below and the files its Needs names.

Rules of this code: a piece of state is changed only in the file that declares it (others read it, and change it
through that file's functions); `$` is handed to another file only through a plain `function` (the mod loader reads no
other), and each file declares the state atoms it reads.

## To change…

| what | open |
| --- | --- |
| a word, size or colour in the band's pictures | band-pictures.ts (colours: `COLOR` in band-segments.ts) |
| what a beat, a close-up or a track is made of | band-segments.ts, band-tracks.ts |
| the now line | band-tracks.ts (`nowLine`) |
| a button, a hover box, a click area, the credit lockup | band-parts.tsx |
| where things sit in the band, the folded band, the terminal's band | band.tsx |
| how full or how wide a beat is | points.ts (`pointWeight`, `subFraction`), band-segments.ts (`pointFill`) |
| the time left and its hover note | list-timeleft.ts; for a job, work-times.ts |
| how past estimates correct Claude's | list-timelog.ts (`ratiosFrom`), list-counts.ts (`applyEstimate`) |
| what a new, renamed or regrown list does | list.ts (`applyPlan`) |
| when a chat counts as waiting for the person | points.ts (`needsPerson`) |
| whether the app really draws the band, and the log of it | band-shown.ts |
| what is ticked when a turn ends | list-turnend.ts (`wrapUp`) |
| which point a job, agent or command joins | points-match.ts; for a job file, work-jobs.ts too |
| when a job counts as silent, stopped or gone | work-alive.ts |
| the taskbar flash, toasts, the list kept over a restart | writer.ts |
| the words Claude reads | tell-tools.ts (once), tell-reminders.ts (between calls), tell-briefs.ts (agents) |
| the small model's label or layout | names.ts, list-layout.ts |
| Nudge | nudge.ts |
| when PulseWise Live is started | live.ts |
| Other pulses | chats.ts (which show), band-pictures.ts (how they look) |
| what happens at a tool call | toolcalls.ts; at any other event, register.tsx |
| a kind of code or password to take out | secrets.ts, and the same kinds in progress/progress_files.py |

## Code (hooks/)

| file | lines | holds | needs | gives | tests |
| --- | --- | --- | --- | --- | --- |
| band-opened.ts | 53 | the beat the person has opened: followed to the next point when it ends, closed again. | band-segments, model. | followKeys, pressCount, countPress, closeOpen, followOpenPoint. | band |
| band-parts.tsx | 392 | the desktop band's pressed and hovered parts: click areas, hover boxes, chevron buttons, the credit lockup, the Other pulses rows. | band-opened, band-pictures, band-segments, chats, model. | clickArea, cornerButton, hoverArea, hoverBox, chevronButton, buttonTips, creditMark, otherPulses, scrollAnchor, steadyBand. | band |
| band-pictures.ts | 495 | the desktop band's pictures (SVG): the pulse, the readout, the close-up, the tracks, other chats, the Done list, and their sizes. | band-segments, band-tracks, model, points. | mainPicture, headerPicture, waitingPicture, detailPicture, miniBarsPicture, otherChatsPicture, donePicture, placeSegments, pulseWidth, the px sizes. | band, band-segments |
| band-segments.ts | 263 | what each bar is made of: the pulse's beats, an opened beat's parts, a job's steps, and whether the band shows. | model, points, tell-briefs, work-times. | mainSegs, detailSegs, stepSegs, taskSeg, overall, shares, isVisible, isBandDue, isBusy, COLOR. | band-segments |
| band-shown.ts | 97 | whether the app really asks for the band (when it last did, how long a redraw has gone unanswered), and the log of it. | chat, model. | noteAsked, noteOwed, noteSecond, isUnasked, askAgain, logBand, logSurfaces, lastAskedAt. | band-shown |
| band-tracks.ts | 145 | the now line and the tracks under the pulse, in words and rows. | band-segments, list-timeleft, model, points, points-match, tell-briefs, work-times. | nowLine, lineItems, laneRows, Lane. | band, band-segments |
| band.tsx | 507 | the whole band put together, on the desktop and as text in the terminal (one long draw, kept whole). | band-opened, band-parts, band-pictures, band-segments, band-shown, band-tracks, chat, chats, list, list-timeleft, model, nudge, points, poll, work-times, writer. | drawBand. | band |
| chat.ts | 86 | which chat this is: its session, project, folders and title, and the engine's clock. | model. | session, home, project, chatTitle, focusedAt and the rest (read anywhere, changed only here), learnChat, learnProject, setOwnRecord, realProject, isSameFolder, folderName, clockNow. | chats |
| chats.ts | 332 | the other chats on this computer: their files read, this chat's own written, the app's chat records, which were seen. | band-segments, band-shown, band-tracks, chat, list-timeleft, live, model, nudge, points, question, work-jobs. | readRecords, publish, fetchSideChats, applySideChats, writeSeen, markSeenDirty, openChat. | chats |
| helper.ts | 98 | the progress helper put in ~/.claude/progress, and the note that an update waits for a restart. | chat, model, writer. | installHelper, noteLoaded, checkUpdated, RESTART_TEXT. | helper |
| list-counts.ts | 283 | Claude's count and estimate tools: a point's count, its sub-tasks, a job's end, minutes and heading. | chat, list, list-timeleft, list-timelog, list-turnend, model, points, secrets, work-jobs, work-tasks, work-times, writer. | applyCount, applyEstimate, applyWork. | list-counts |
| list-layout.ts | 184 | a new list laid out by the small model: the ask, its answer read as a plan, the note that hands it to Claude. | model, names, points-match, secrets, tell-tools, writer. | organiseList, organisePrompt, parsePlan, isPlanSentBack, isLayoutLost, plannedPoint. | list-layout |
| list-timeleft.ts | 183 | the time left the bar shows for the list and for an opened point, and its hover note. | model, points, work-times. | listLeft, listTimeLeft, listRight, openPointLeft, etaNote. | list-timeleft |
| list-timelog.ts | 252 | the time log of finished lists, and what it says about how Claude's estimates turn out. | chat, model. | logList, etaRecord, ratiosFrom, correctedList, correctedPoint, appendEtaLog, learnMachine, listTimes. | list-timelog |
| list-turnend.ts | 132 | the end of Claude's turn: which points are ticked, which run on in the background, which wait for the person. | band-segments, band-shown, list, model, points, tell-tools. | wrapUp, isOnlyShort, wrapNote, tickRefused, tickCounted, settleWrapped, followAsk, fadeAsk, barState. | list-turnend |
| list.ts | 275 | the task list put on the bar: a new one, a renamed or regrown one, points starting and ending, ticks refused. | list-timelog, model, points, points-match, tell-tools, work-jobs, work-tasks, work-times. | applyPlan, endPoint, skippedTicks, addedPoints, isSameList, shortTicked. | list |
| live.ts | 61 | starting PulseWise Live, where the person has set it up, as this chat's pulse starts. | chat, model. | followPulse. | live |
| model.ts | 242 | the bar's model: its empty state, the types used everywhere, the timings and name limits, a task's life, small helpers. | nothing of PulseWise's own. | EMPTY, the types Api, Seg, Effect, JobFile, isFinal / isPaused / isAnyWorkRunning, tell / takeNotes, copy, clip, labelOf. | all |
| names.ts | 175 | short labels for long names: the small model's ask, the check of its answer, the cut at a word when it fails. | model, secrets, writer. | shortenLong, cleanLabel, isLabelOf, wordCut, longNamesNote, SMALL_MODEL. | names |
| nudge.ts | 204 | Nudge: the button's press, a press from outside the chat, the quiet question to an idle Claude and its answer. | chat, list, list-counts, list-timeleft, model, points, secrets, work-times, writer. | pressNudge, readNudgeNote, quietNudge, clearNudge, hasNudge, nudgeWaiting, nudgedAt. | nudge |
| points-match.ts | 330 | which point a piece of work belongs to: by its number, its name's words, its kind, or the point in progress. | model, tell-briefs. | pointFor, matchingPoint, kindPoint, noteStep, fileLateJobs, fileLeftovers, runningPoint, nameWords, workFit. | points-match |
| points.ts | 432 | a point of the list in figures: its share of the bar, its count, its sub-tasks, its background job, how long it should take and has left. | model, points-match, tell-briefs, work-times. | pointWeight, subViews, subFraction, subForm, countJob, carriedFraction, pointLeft, pointLeast, jobStatus, hasOtherParts, mainLeft, workLeft, isStoppedByPerson, isWaitingForReply, isAsking, needsPerson. | band-segments, list-counts |
| poll.ts | 164 | the check that runs once a second: jobs, agents, processes and other chats read, then applied in one change. | band-opened, band-segments, band-shown, chat, chats, helper, list-turnend, model, names, nudge, question, work-alive, work-jobs, work-tasks, writer. | poll, lastPollAt. | work-alive, work-jobs |
| question.ts | 212 | what Claude asked the person, as PulseWise Go shows it on a phone, and the answer that comes back from there. | chat, model, points, secrets, writer. | askOf, boxAsk, cardAsk, orFromPhone, questionFor, noteClosing, noteReply, clearReply, closeAsk, readAnswerNote, isRepeat, REPEAT_CALL, resetQuestion. | question |
| register.tsx | 343 | the registering of PulseWise's hooks (the module hooks.json names), and the clean slate at a reload. | band, band-opened, band-parts, band-shown, chat, chats, helper, list-counts, list-layout, list-timelog, list-turnend, live, model, names, nudge, points, points-match, poll, question, secrets, tell-briefs, tell-tools, toolcalls, work-alive, work-jobs, work-tasks, writer. | register. | all |
| secrets.ts | 33 | what a password, key, token or code in a text looks like, and taking it out. | nothing of PulseWise's own. | scrubSecrets, holdsSecret. | list-layout |
| tell-briefs.ts | 166 | what an agent is told: the progress lines in its brief, fresh ones after a follow-up, the points a brief names. | model. | agentProgressLines, freshAgentLines, briefPoints, handedPoints, markHanded, unlaidPoints, bareName. | agents |
| tell-reminders.ts | 166 | what Claude is reminded of between its calls: a stale count, missing parts, a stalled part, a long foreground command. | list-layout, model, points, points-match, tell-tools, work-times. | progressReminder, longCommandNote. | tell |
| tell-tools.ts | 187 | what Claude is told once: the count and estimate tools' words, the four aims, the standing text on long jobs, the asks for an estimate or heading. | model. | registerTools, longJobsBlock, PARALLEL_NOTE, addedNote and the other notes' texts. | tell |
| toolcalls.ts | 361 | what PulseWise does at each tool call of Claude and its agents (one long hook, kept whole), and at a background task's end. | band-opened, chat, list, list-layout, list-turnend, model, names, nudge, points-match, question, secrets, tell-briefs, tell-reminders, tell-tools, work-tasks, writer. | onToolCall, endFromNotification, countRequest. | tell, list, agents |
| work-alive.ts | 201 | whether running work is still alive: process checks, overdue and stale jobs, the app's word on each agent. | chat, model, work-jobs, work-tasks, work-times. | checkPids, applyPids, noteWake, settleOverdue, reapStale, applyAgents, moveAgent, agentStateOf. | work-alive, stale, agents |
| work-jobs.ts | 328 | the progress helper's job files: read, turned into tasks, linked to the agent, command or redo they belong to. | chat, model, points, points-match, secrets, work-tasks. | fetchJobs, readChanged, applyJobFile, jobToTask, followJobs. | work-jobs, stale |
| work-tasks.ts | 171 | background work coming and going: added, ended, held, opened again, let go; what is only a server or a wait. | model, points-match, secrets, work-times. | addTask, endTask, reviveAgent, reopenJob, dropTasks, addHeld, isWaitOnly, isServiceWork. | work-alive, agents |
| work-times.ts | 236 | a job's own progress in figures: how full it is, how its steps share it, its time left and its status words. | model. | taskFraction, taskWeight, taskLeft, taskLeftAt, leastLeft, stepMs, stepShares, taskStatus, fmt, leftText. | work-times |
| writer.ts | 219 | the one writer of the model: a change worked out, written, its effects run (toasts, the taskbar flash, files), the list kept with the conversation, a redraw asked for. | band-segments, band-shown, chat, list-timelog, list-turnend, model, points. | mutate, redraw, restoreList, takeOwnKept, LIST_LOST. | work-alive, list |

## Tests (tests/, `python tools/run_tests.py`; `claude plugin test` on this folder runs them one after another)

| file | lines | holds |
| --- | --- | --- |
| agents.test.tsx | 715 | background agents: their lines and points, their own jobs, waiting, stopped, coming back. |
| band-row.test.tsx | 198 | the row over the pulse: what runs now or the opened beat's readout, its % and time left, its × and hover note. |
| band-segments.test.tsx | 415 | the pulse's beats and an opened beat's parts: how full, how wide, which moves, which label shows. |
| band-shown.test.tsx | 158 | tests of band-shown.ts: whether the app asks for the band, what Claude is told, the log; and the row of a chat that waits for an answer. |
| band.test.tsx | 748 | the band as drawn and pressed: when it shows, hover boxes, chevrons, folding, scrolling. |
| chats.test.tsx | 635 | the other chats: Other pulses, their titles from the app's records, seen and gone. |
| helper.test.tsx | 104 | the progress helper put in place, and the note of an update not loaded. |
| helpers.ts | 418 | what several test files share: the band's mount, the list tool, a chat with its files, agents, jobs and counts, all stubbed. |
| list-counts.test.tsx | 217 | Claude's counts and a point's sub-tasks. |
| list-layout.test.tsx | 228 | a list laid out by the small model, and what of the chat reaches it. |
| list-timeleft.test.tsx | 300 | the time left of the list and of an opened point. |
| list-timelog.test.tsx | 282 | the time log and the correction of Claude's estimates by it. |
| list-turnend.test.tsx | 477 | the end of a turn: what is ticked, what waits, what runs on. |
| list.test.tsx | 264 | the task list on the bar: ticks, renames, new points, the list kept over a restart. |
| live.test.tsx | 99 | starting PulseWise Live as a pulse starts: only where it is set up, not running, and not quit by the person. |
| names.test.tsx | 133 | short labels for long names. |
| nudge.test.tsx | 286 | Nudge: when it shows, mid-turn, idle, and pressed from outside the chat. |
| odd-moments.test.tsx | 207 | odd input and odd moments: a job file with a number for its point, two chats writing the time log at once, a new session id, sleep, a process number used again. |
| points-match.test.tsx | 380 | which point a job, a command, an agent or a step joins. |
| question.test.tsx | 165 | a question as the phone shows it, and the answer that comes back from there. |
| stale.test.tsx | 171 | stale and failed jobs: whose bar and which list's points they may show on, and when they leave. |
| tell.test.tsx | 224 | what Claude reads: the standing text, the notes with a new list, the reminders. |
| time-solid.test.tsx | 173 | which time left counts: a measured one stands in for Claude's estimate, a rough one never does. |
| work-alive.test.tsx | 289 | background work's life: ends told once, silent and gone jobs, processes, servers and waits, the taskbar flash. |
| work-jobs.test.tsx | 607 | the progress helper's job files: which point, agent, command or redo each belongs to. |
| work-times.test.tsx | 219 | a job's time left and its steps' sizes. |
