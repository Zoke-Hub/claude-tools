# Data, closing tabs, and this skill's files

## Data

Database collections (the page subscribes to all five):

```js
// marks/<id>: one doc per note (the collection keeps its old name)
{ v: 2, n: 7, img: "<image id>",
  text: "the comment, about all of the note's marks",
  items: [                    // every mark in the note, in the order drawn
    { kind: "pin" | "arrow" | "box" | "text", color: "red" | "blue" | "green" | "ink",
      x, y,                   // pin / text: the point; arrow: tail; box: top-left
      x2, y2,                 // arrow head / box bottom-right
      label },                // text only: the words shown on the image
    { kind: "pen", color, p: [x0, y0, x1, y1, ...] } ],   // one freehand stroke
  status: "open" | "done", at: ISO, by: "<user id>", edited: ISO,   // edited: changed after Claude replied
  past: ["<an earlier reply>", ...],   // kept by the page when the note is opened again after a reply; Claude never writes it
  atts: ["<asset id>", ...],  // pictures pasted or dropped into the note (asset store, served at /_blob/<id>)
  vids: ["<asset id>", ...],  // videos pasted or dropped into the note (the same)
  reply: "Claude's reply",    // written by Claude only
  awaiting: "<round label>" } // written by Claude only: replied, done once that round is up (SKILL.md, "Reply and resolve")
// video notes add: t (seconds, frame-rounded), tc ("MM:SS:FF"), t2 (end of a range, optional).
// A note may have no marks at all (items: []): on a video a comment at a timecode, on an image one written in New note.
// overall/<image id>: the "Overall notes" box
{ img, text, atts, vids, at, status: "open" | "done", reply, edited, awaiting }   // reply, awaiting and status written by Claude; atts, vids as in marks
// rounds/<round id>: a round added live (SKILL.md, "Next round"), without republishing the page
{ id, label, src: "<asset id>", w, h, added: ISO, group?, tab?: "<the tab's name from this round on>", name?: "A19_r12", closes?: ["<storyboard tab id>"], chat?: "<chat key>", chatName?: "<name> [<ref>]", type?: "video", poster?: "<asset id>", fps?, dur?, beats?, wave?, cuts? }   // wave, cuts: the sound and the cuts on the timeline (build_board.mjs works them out)
// tabs/<tab id with runs of other than [A-Za-z0-9._-] turned into "_">: a closed (or reopened) tab
{ id: "<group name, or image id for an ungrouped tab>", label, hidden: true | false, at: ISO, by: "<user id>" | "claude" }
```
```js
// layout/tabs: the tab order, set by dragging a tab along the row (or Alt + Shift + ← / →, which moves the open tab); the same for everyone
{ order: ["<group or image id>", ...], at: ISO, by: "<user id>" }
// layout/guides: guides you add when the user asks for one ("add a line where the captions sit"); on for everyone, and each viewer
// can switch one off in View, Guides. Numbers are shares of the picture (0 to 1); `for` keeps one to a single tab. Write the whole list.
{ list: [{ label: "Caption line", h: 0.84 }, { label: "Logo edge", v: 0.92 }, { label: "Face", box: [x, y, w, h], for: "<tab>" }], at: ISO }
// layout/keys-<user id>: the shortcuts that viewer changed in the board's own shortcuts window (shortcuts.md, "Changed on a board")
{ keys: { marker: ["p"], compare: ["y"] }, at: ISO }
```
- `board.json` also records the chats posting to the board: `chats` (`{ "<key>": { name, ref, last } }`, the key being the
  chat's session id, or its ref where the shell doesn't give the id), each file's `chat`, and `project` (the chat's working
  folder). `~/.claude/markroom/boards.json` lists every board built on this computer by folder, for `--find`.
- `board.json` keeps when the board was last published (`publishedAt`, written by `--published`): the build lists every file added
  since for the next publish.
- Tabs the `order` list doesn't name (a round added later, say) follow in the board's own order. No doc: the board's order.
- A tab with no `tabs` doc is open. The page reads `id` from the doc (falling back to matching the doc id), and if two docs
  name the same tab, the later `at` wins. Closing a tab changes nothing else on the board.
- Coordinates are integers in published-image pixels.
- The page writes only the field groups it changed: `text` + `edited` + `past`, `items` + `v`, `color`, `t` + `t2` + `tc`, `status`,
  or `atts`. `color` is the note's own colour (its number and its timeline marker; `null` or missing: its first mark's),
  separate from each mark's `color` in `items`.
- Only user ids are stored. Names come from `user.profiles()` at render time, and are shown only once there's more than one author.
- Version 1 docs held one mark each (`kind`, `x`, `y`, `x2`, `y2`, `strokes: [{p}]` at the top, and a text mark's words in `text`).
  The page, `render_marks.py` and `snapshot_board.mjs` read them as a one-mark note. The page's first change rewrites the doc as
  version 2, which leaves the old top-level fields behind. When `items` is there, it wins.
- The page, `render_marks.py` and `snapshot_board.mjs` also accept the older field name `comment` and a missing `img`, which the earliest boards (built when the tool was called Redline) used.

## Closing tabs

**Closing tabs yourself** (e.g. "close everything except the current video"): don't edit `board.json` or rebuild. Write the same
doc the page writes, all in one `ArtifactData` `batch` of `set` entries on the `tabs` collection, one per tab:
- Doc id: the tab's id (its `--group` name, or the image id for an ungrouped tab) with every run of characters other than
  letters, digits, `.`, `_` and `-` replaced by `_` (`"Intro Preview"` → `Intro_Preview`, `"Scene / 02"` → `Scene_02`).
- Data: `{ "id": "<the tab's id, unchanged>", "label": "<tab name>", "hidden": true, "at": "<ISO now>", "by": "claude" }`.
  Reopen with the same doc and `"hidden": false`. Never delete notes, `overall` docs or files to tidy a board.
- Leave at least one tab open. Open viewers update straight away; no republish is needed.

## This skill's files

Paths are from the skill's own folder.

| File | What it is |
|---|---|
| `assets/board.html`, `assets/board/` | The page template: `board.html` is its shell, and the parts in `board/` (styles, markup, and the script by area) hold the design and all behaviour. `board/MAP.md` says which part to open for a change. The scripts join them and fill in the title and the image/video list. |
| `assets/fonts/` | The lockup's font for "by Zoke" (Hubot Sans 400, SIL OFL 1.1; the name MarkRoom is a drawn shape in `styles.css`), and the interface fonts (IBM Plex Sans for all text, JetBrains Mono for timecodes, names and counts; each SIL OFL 1.1 with its licence beside it). The build embeds them in each page; never offer them as loose files to install. |
| `scripts/build_board.mjs` | Prepares images (size and format) and videos (H.264 under 15 MB, poster, fps, duration; ffmpeg) and writes `index.html`, `img/` and `board.json` into a board folder; `--link` prints the link to one file in the form the published page reads, `--published` records that page, `--chat` records which chat posted each file, and `--find` lists the boards other chats in the project use. Node, no npm dependencies. |
| `assets/shortcuts.json`, `scripts/shortcuts.mjs` | The keyboard shortcuts MarkRoom comes with, and the script that lists and changes the user's own (`~/.claude/markroom/shortcuts.json`): `shortcuts.md`. |
| `scripts/render_marks.py` | Draws the saved notes onto the images, or onto the video frame at each note's timecode (ffmpeg). It writes a full marked image, one close-up per note and `notes.md`. Needs Pillow. |
| `scripts/snapshot_board.mjs` | Freezes a board, with its images, marks and notes, into one read-only HTML file to keep or send in chat. |
| `assets/mock-runtime.js` | Test-only stand-in for the artifact runtime (database, user, comments, assets and permissions), for checking the page on localhost. Its header lists test hooks (failing writes, a slow or failing connect, changes made elsewhere). Never publish it. |
