# Folio

**Folio — a quiet archive that keeps long chats light.**

A long chat fills Claude's context, and Claude Code's own compaction then squeezes all of it into one summary. Folio
splits the chat into chunks as it goes, has Haiku summarise the older ones, and folds them out of the context. Every
original stays on your computer word for word, and Claude can bring any of it back with Folio's recall tool.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/folio-panel-dark.png">
  <img alt="Folio's panel: how full the chat is, its chunks from oldest to newest, the to-dos, recent activity, the brief, the tasks with their chunks and FolioPack" src="images/folio-panel-light.png" width="480">
</picture>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/folio-footer-dark.png">
  <img alt="Folio in the prompt footer: the tokens saved so far" src="images/folio-footer-light.png" width="480">
</picture>

## What it does

- **The footer and the panel.** "Folio" sits at the right of the prompt footer, with the tokens saved so far: the
  chat's whole total, across every session id Claude Code has given it (a chat carried on under a new id keeps its
  record, and two records already split are joined once). Press it,
  or type `/folio`, to open the panel beside the chat. Its meter shows the work a fold can take, in red once it is
  past the point where a fold starts, with the whole context small at its right and the tokens saved under the bar.
  Button missing? Send a message or type `/folio`. If it stays away, quit the Claude app and open it again.
- **Watch or Automatic.** In Watch, Folio shows what it would fold and you press **Fold now** (or type `/fold`). In Automatic it folds the
  oldest work by itself. Every fold can be undone: **Restore** for one chunk, **Undo all** for a fold.
- **How full a chat gets.** Sizes are real tokens, as Claude's requests count them, of the work a fold can take: the
  context less what never folds (Claude Code's own part, Folio's folded history and kept chunks, and the newest work: the
  open turn and, before it, 4% of the model's window, at least 10k and at most 40k, which always stays word for word).
  Light folds at 400k, Balanced at 300k, Lean at 200k; Custom sets where a fold starts, from 100k to 700k, in chats
  whose context is big enough. On a smaller window each comes down to stay under the point where Claude Code would
  compact, so Folio folds first. Every fold goes as deep as it can: down to the newest work. A fold runs only between
  replies, and one long reply can add 100k, so in Automatic it comes up to 50k early: at the end of a reply that leaves
  the chat that close to the ceiling (less on a small one). On three weeks of real chats a Custom ceiling of 150k to 200k
  cost the least; lower saved no more, and the panel says so when a number is that low. In Automatic a fold at the ceiling waits until it frees at least a third of what it keeps, and never comes within 30 requests of the last
  one. After an hour or more idle, when the prompt cache has gone, Automatic folds before the next request. A chat that was
  closed meanwhile folds as it opens: give it a few seconds before you send, or your message goes first.
- **Quiet connectors.** Once a chat has 20 chunks, each fold moves the connectors its newest 20 chunks didn't use behind
  ToolSearch, for that chat alone: their tools' schemas leave the context, their names stay listed, and Claude can
  load one when it needs it. One used again comes back at the next fold.
- **Small windows.** On a model window of 200k or less, Folio hides the strategies and uses one setting picked for that
  size: each fold starts just under the point where Claude Code would compact and goes deep, and Folio's own part
  (the brief and the folded history) stays small.
- **Keeping the cache warm.** While you're away, Folio sends a tiny check-in 55 minutes after the last reply, so the
  next message reads the prompt cache instead of writing the whole chat again (see `keepWarm` below). It needs the chat
  open: once the app closes it (a restart, or to free memory), no check-in can go until Claude has answered there again.
- **Stripped, then folded.** A fold first strips the oldest chunks: your words and Claude's stay exactly as they were,
  and each big tool input (a script written, a long command, a long edit) and each big output becomes a one-line note
  that names the chunk to recall. Short commands and small edits stay whole. A stripped chunk folds at a later fold.
  A chunk you keep is never stripped or folded, and **Fold now** may fold a chunk at once. A whole turn of side talk
  (chatter, or talk about other chats) folds first and leaves no line in the history.
- **Folding in time.** Near its fold point, Folio writes the summaries a fold needs while Claude is still replying, and
  sends the fold the moment the reply ends. If a waiting message starts the next reply first, the fold runs at the next
  quiet moment. Past the fold point Claude reads one line that asks it to keep big things out of the chat and to stop at
  a good place, and you get a short notice. A fold that waits always has its reason in Folio's log.
- **Claude Code's own compaction.** In Watch Folio never steps in: Claude Code compacts the chat by itself, as without
  Folio. In Automatic Folio answers it with a fold, in the middle of a long reply too: the older chunks fold and the
  reply goes on. If Claude Code's compaction window is lowered (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`) and nothing can fold,
  Folio hands the chat back unchanged while it is still under the model's own compaction point, so the chat goes on as
  if the window were not lowered. Past that point Claude Code compacts. Claude Code stops a reply when its compaction comes
  within three requests of the one before, three times in a row, so where handing the chat back would make the third,
  Folio skips that compaction (a "not compacted" line shows) and goes on after a few requests.
  In the desktop app a fold runs as a `/compact` prompt, whose end would mark the chat unread. Folio marks it read again
  when you have seen Claude's last reply: the chat was on screen as it ended, you have opened it since, or you pressed
  something in Folio's panel. Otherwise the dot stays, as it may be that reply's own.
  Such a prompt also closes the question Claude had just asked, with its buttons and the suggested reply. Folio asks
  the same one again right after the fold, word for word and without the model, so it costs nothing. In the app, on
  Windows and on a Mac, what a fold leaves in the chat is `/fold` and one small line under it ("Folio · Chat folded");
  the one that brings a question back also says how much was freed ("about 200k tokens freed"). If you write something
  first, it isn't asked again. The suggested reply may come back worded differently: in the app that text is Claude
  Code's.
  On a model that takes a million tokens, Automatic also sets Claude Code's window: `/autocompact 750000` while the fold
  point is 500k or less, so a very long reply folds on its way, at about 717k; `/autocompact 1000000` above that.
  Pressing Watch puts back what was there before (`auto`, or the window you set). The command saves the window for the
  model, so it covers every chat on it: a chat in Automatic that needs the lower one takes it back after its next reply,
  one with a higher fold point is left as it is until that point, and a chat in Watch compacts at about 717k meanwhile.
- **What fills the context.** The panel shows each part of the context, the work that counts toward the next fold,
  the newest to-dos, and what Folio did recently, each recall as one line.
- **Suggestions.** Ways to cut what every message reads again (tools loaded in every chat, long CLAUDE.md lines, the
  memory index, the skills list), and kept chunks or connectors a chat no longer uses, shown only while there are some,
  each with what it would change. Folio changes a file only when you press **Do it**, keeps a backup and offers
  **Undo**; **Got it** puts a row away.
- **Tasks.** Every chunk belongs to a task. The panel lists the tasks, newest first, each with how much of it is
  folded; a task opens to its chunks (the other tasks step aside until you go back), and a chunk to its card, where you
  can keep it word for word. Empty chunks (a compaction's own marks, with no messages) are left out of the lists.
- **The brief.** The rules, decisions, terms, files and to-dos from every chunk. In the folded
  history every rule stays in view, and what you asked for in the work at hand; decisions, terms, files and values are those of the topics worked on last, and every
  other topic is one line that says how much it holds, for recall to open.
- **Recall.** Claude calls `recall` to look up anything folded, stripped or compacted. With no model, at once, it
  returns the best passages word for word (whole messages), only one kind of content when asked (the commands that
  were run, your own messages, Claude's replies, outputs, files), a chunk's card by its number ("32", "31-33", "32.B")
  or a task's ("T9"), or the brief's rules, decisions, terms, values and to-dos, and the chat's tasks, with their status. Asked to, Haiku answers from the
  passages, with checked quotes. It says so when words asked for are nowhere in the chat, and which newer chunks speak
  of the same thing. Several asks can go in one call, and a passage Claude already has in view is not
  given twice. It works after Claude Code's own compaction too, and in subagents: each brief Claude writes gets a line
  about recall. Each answer ends with the chunks that share its files or terms. Another chat's history stays in that
  chat: Claude asks it there with a message.
- **Pointers.** When your prompt names a file, an id such as A29, or a task that only folded chunks hold, Claude gets
  one line saying which chunks mention it ("Folded chunks that mention A29: 77, 79, 96."), with no model call.
- **Long outputs.** A shell command's output over 20,000 characters, or a connector's list, search or log, reaches Claude
  as its start, its end and a note. Folio saves the whole output first, and recall gives any of it back word for word:
  all of it, a stretch of lines, or the lines with some words. A font or file embedded in a page a connector gives is
  left out with a note, and a call that would save or publish the page with that note in it is refused. Files Claude reads, pages and skill notes always arrive whole, and so does a
  shell command that only prints files (`cat`, `sed -n`, `grep` over named files) and every output inside a subagent.
  Claude Code itself already moves outputs over about 30,000 characters into a file.
- **FolioPack.** Packs this chat or the whole project into one folder and zip: the summaries, the brief, the outline
  and the originals, plus any files you tick. Use it to carry the work to a new chat or another computer. A chat with
  Folio opens a pack with its `import_pack` tool; without Folio, the pack's `START-HERE.md` tells Claude how to read it.
  The files you tick are listed by the project's own folders: a section for each folder at its top, its folders as
  rows, and the `Renders` folder as it is kept (Drafts, then Final, each animation's renders by round). A file never
  leaves its folder. Haiku only splits the files that sit together in one folder by kind (stills apart from boards, say);
  with no answer from it, each folder is one row. A pack carries each chunk's card, the tasks and the
  ledger. Its chunks take the next numbers of the chat that opens it, so recall reaches them by number. With **Saves
  to** left empty, a pack goes to the project's `Work/Folio/Folio packs` folder (made when needed), or to `~/FolioPacks`
  for a chat with no project folder or in a code repository; earlier packs in that folder are never packed again.
  Looking through a big project can take a minute or two: past 2 seconds, the box shows what it is doing, the time
  since it started, a bar and each step with its own time.
  Every pack holds what you tick, whole, and says what is new since the last one: `START-HERE.md` lists the packs before
  it, then the new chunks, rules, decisions and to-dos, and the files new, changed and removed, by folder. The form says
  when the project was last packed, and a second pack on one day takes a number, `(2)`. Opened where an older pack is, it
  works as an update: new chunks come in and changed ones are brought up to date, and a file you haven't touched is
  replaced. A file changed on that computer stays, with the pack's copy beside it, and nothing is ever deleted: Claude
  lists what was removed and asks. For this Folio keeps a record of each project's packs in `~/.claude/folio/packs`
  (times, the computer's name, chunk ids, the brief's lines, and each file's size and SHA-256), which goes in the pack too.
  A MarkRoom board travels as its files and notes, never as the board: its `board.json` and page go without the
  board's link and uploaded files, its live round docs stay behind, and Claude on the other computer is told to make a
  board of its own from the files.
- **Project folders.** Folio gives every chat a short rule for laying out a project's folders, shaped to the way you
  work and keeping one order: a README at the top saying what goes where, a few top-level folders named as you name
  things, what you make kept apart by stage (drafts apart from deliveries) and grouped by piece with every version
  logged, sorted `References` with `SOURCES.md`, and `Work` for everything else (`Work/Backup` and a folder for each
  tool), folder names starting with a capital letter. For video work that is `Animations`, `Renders/Drafts` and
  `Renders/Final` by animation, `Segments` by animation and `Work/Scripts`, the groups FolioPack's list follows; for
  other work (a writer's chapters and drafts, a researcher's sources and notes) Claude takes the folders from what you
  ask for and the files you have, and says in one line what each holds. A project's own layout rule comes first, and a
  code repository keeps its own. Claude offers to tidy a project that has drifted, or to change the layout when the way
  you work changes, and moves files only on your yes.
- **Changing the folder structure.** The structure is your own setting: ask Claude to change how Folio lays out
  folders. Claude first asks whether the change is for just this project or for all projects, then settles a few
  questions with you (what your work makes and its stages, how you name things, where drafts, deliveries and
  references go, which tools you use, what to keep) and shows the proposed folders and rule in the chat. Folio checks
  the draft: `Work` and the tools' folders in it stay as they are, and no folder is made empty. Nothing is saved until
  you say yes. For all projects it becomes the rule every chat carries; for one project, that project's chats carry it
  instead, and Claude offers to reorganise the project into it (moving files only on your yes, never deleting). Ask to
  go back to Folio's own rule, or to undo the last change. It is kept in `~/.claude/folio/folders.json`; with nothing
  saved, Folio's own rule above is used.
- **Where new files go.** As a chat starts, Folio reads where the project already keeps each kind of file (renders,
  editing and design projects, references, sound) and tells Claude in a short note (about 150 tokens). The
  project-folders rule comes first: the note fills in where a project doesn't follow that layout yet, or where the rule
  names no place, and Claude moves files only as the rule says, on your yes. With the rule turned off, the note tells
  Claude to save new files of each kind where they already live and never to move one. Folders that differ in one name
  only read as one place: `segments/A16/renders` and `segments/A19/renders` become `segments/<animation>/renders`, and
  renders numbered `r01_…` keep being numbered. A skill's own place still wins. Auto-save, backup and scratch folders
  don't count. In a folder of several projects, a place counts as `<project>/…` only when every project keeps that kind
  there. Folio itself never moves, renames or tidies a file; a project with no clear layout, one too big to read whole,
  and the home folder get no note. The note is saved per folder, so a chat that starts before its read is done uses the
  last one.
- **A copy in the project.** In a project with a `Work` folder at its top, Folio keeps a copy of each chat's files there
  as it writes its own: the summaries in `Work/Folio/<chat id>/`, and the originals, shortened outputs and log in
  `Work/Backup/Folio/<chat id>/`. It still reads only its own store, so recall keeps working if the project moves.

## Install

In a terminal:

```
claude plugin install folio --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools`, then `/plugin install folio@zoke`.

Open a new chat afterwards. To update, send Claude "Update Folio, PulseWise and MarkRoom from
https://github.com/Zoke-Hub/claude-tools: read its UPDATE.md and follow it." `claude plugin update folio@zoke` alone
keeps the copy you have when an update keeps the version number; the repository's `UPDATE.md` reinstalls it then.

## What it needs

- Claude Code in the Claude desktop app. Tested on Claude Code 2.1.308. The panel also draws in the terminal.
- Haiku writes the summaries, titles and the brief, and sorts FolioPack's files. Those calls go through Claude Code like
  any other request and count toward your own usage. Sorting a big project's files the first time takes a few calls:
  about one for every 1,000 files, at most 12.

## Your data

- Everything stays on your computer. Each chat's index, summaries and originals are in
  `~/.claude/folio/sessions/<chat id>/` (on Windows, the same path under your user folder). In a project with a `Work`
  folder at its top, a copy of the same files goes in `Work/Folio/<chat id>/` and `Work/Backup/Folio/<chat id>/`; the
  private file is never copied.
- A chat's copy holds all of its words: yours, also those you send while Claude is still working, Claude's, every call
  and its result, and what helpers and other chats sent. Messages Claude Code doesn't hand to Folio are read from the
  chat's own file (`~/.claude/projects/`) after each reply; older chats get theirs at the next start, while that file is
  still there. Left out: the pictures in tool results, Claude's notes between steps, and the steps helpers took. `node tools/check-archive.mjs` compares every chat with its copy.
- The pictures you send are kept once each in that chat's `pictures/` folder, made small: at most 1280 pixels on the
  longest side, as a light JPEG (on Linux, and where that can't be done, as you sent them). Their message names the file,
  and recall gives Claude its full path. They are never copied to the project. When a
  FolioPack comes with a FolioFiles zip, they go in the zip, in `Folio pictures/`, and the pack names each by that path;
  opened elsewhere, they go into Folio's own folder there. They go as they are: a private item you can see in a picture
  is not hidden.
- Private items (keys, tokens, passwords, card and phone numbers, email addresses) are swapped for placeholders before
  anything is saved. Summaries, recall's answers and packs hold the placeholders. The real values stay in that chat's
  private file on this computer: recall reads email addresses and phone numbers back from it, but never a key, token,
  password, code or card number; a chunk you restore word for word gets all of them back.
- Long shell outputs Folio shortened are kept whole in that chat's `outputs/` folder, private items swapped out the same
  way.
- A log of what Folio did, sizes and times only (never the chat's words), is in
  `~/.claude/folio/log/<date>/<chat id>.jsonl`: each Haiku call, fold, wait, recall and shortened output, one line each.
- `~/.claude/folio/prefs.json` keeps where packs are saved, the settings picked last and your default. With no folder
  set, packs go to the project's `Work/Folio/Folio packs`, or to `~/FolioPacks` for a chat with no project folder.
- To split a folder's files by kind, Haiku reads each file's name, size and kind, and the first 240 characters of up to 300 small
  text files. Folio never sends the start of its own private file, or of files named like keys, passwords, tokens or
  secrets. Before it cuts a file's start, Folio runs its private-value finder over the whole file (keys, tokens,
  passwords, card and phone numbers, email addresses, and any value the chat already set apart) and swaps what it finds
  for placeholders, so a value the cut would split is never sent. Names in the listing get the same check. Its answer
  is kept in `~/.claude/folio/categories/`, one file per project, and asked for again only where files changed.
- Each folder's last note on where its project keeps its files is in `~/.claude/folio/layouts/`.
- A saved file Folio can't read as it wrote it is kept, as it was, in a `damaged-<time>/` folder in that chat's folder,
  and the log says so. A chat whose files can't be read at all, or that a newer Folio saved, is left alone: Folio says
  so once and changes none of its files.

## Settings

In the panel: Watch or Automatic, the strategy and Custom's ceiling are kept for each chat, and the ones picked last
are what a new chat starts with until another is picked. FolioPack's **Saves to** is kept for every chat.

**A default that stays:** ask Claude, for example "make Balanced Automatic my default in Folio". Every new chat then starts
with it, whatever you pick in another chat; chats you already have keep their own setting. For Claude: add
`"default": {"mode": "auto", "strategy": "balanced"}` to `~/.claude/folio/prefs.json` and leave the rest of the file as it
is (make the file if there is none). `mode` is `watch` or `auto`; `strategy` is `light`, `balanced`, `lean` or `custom`, and
`custom` takes `customFold`, from 100000 to 700000 in steps of 50000. Take `default` out again and the last pick counts as before. This is
one of the person's own settings, so it may be changed on any computer.

Plugin settings:

- **Shorten long shell outputs and lists** (`shortenOutputs`), on by default.
- **Point Claude to folded chunks** (`promptPointers`), on by default: the one line added to a prompt or a subagent's
  brief that names something only folded chunks hold.
- **Keep project folders organised** (`projectLayout`), on by default: the project-folders rule, about 550 tokens, sent
  at the start of a chat and after each compaction.
- **Tell Claude where this project keeps its files** (`projectPlaces`), on by default: the note a chat's first
  message carries, after the project-folders rule (see "Where new files go").
- **Keep a copy of each chat in its project** (`projectCopies`), on by default: the copy in `Work/Folio` and
  `Work/Backup/Folio`. Turned off, no new copies are written; the ones written stay.
- **Ask Claude for a note before a fold** (`foldNote`), off by default until it has been tried in the app. Before
  Automatic folds while the prompt cache is warm, Folio asks Claude itself what is still open, what it is in the middle
  of, and what in the chunks about to fold it needs word for word. The answer closes finished to-dos, writes the
  map's State now, and can hold a chunk back from that fold. It costs about one ordinary request a fold, and a fold waits
  at most 30 seconds for it. Never on a cold fold or Claude Code's own compaction.
- **Keep the prompt cache warm while you're away** (`keepWarm`), on by default: a check-in 55 minutes after the last
  request, at most 3 in a row, never while Claude works (a reply that waits on a question or a long tool gets one), after a fold, on a chat under 20k or one already cold. Each costs
  one cache read of the chat and counts as Folio's own cost.
- **Where the list of tasks sits** (`tasksPlace`): under the chat strip (the default), or in a box of their own.
- **Where FolioPack sits** (`footerPlace`): pinned at the bottom of the panel under a thin rule (the default), or right
  after the last box.

Change them in Claude Code's plugin settings, or in `~/.claude/settings.json`:

```json
"pluginConfigs": { "folio@zoke": { "options": { "shortenOutputs": false, "projectCopies": false, "foldNote": true } } }
```

## Uninstall

```
claude plugin uninstall folio@zoke
```

Your saved chats stay in `~/.claude/folio/`. Delete that folder too if you want them gone. Without Folio, folded
chunks stay as their summaries and recall stops working.

## Licence

Copyright 2026 Zoke. Free to use, paid work included, and to share unchanged; fixes only, no other changes. The "by Zoke" credit stays.
The full terms are in [LICENSE](LICENSE).

Folio · by Zoke
