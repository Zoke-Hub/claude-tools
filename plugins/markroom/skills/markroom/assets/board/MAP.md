# MarkRoom · map of the page's code

Built by `tools/make-map.mjs` from each part's header and code; don't edit by hand: run `node tools/make-map.mjs` after changing what a part holds, needs or gives.
`../board.html` is the page's shell. `scripts/page.mjs` (boardTemplate) puts the parts in, in the order below, each without its header; the JavaScript parts are pieces of one closed block, so they share their names.
All of it is tested together, on the built page: `tests/board`, `tests/input`, `tests/send` and `tests/saved`.

## To change X, open Y

- how anything looks, or the layout in a small or short window: styles.css
- a button, a box or a label on the page: markup.html, then styles.css
- timecodes, zoom and pan limits, colours of marks: core.js
- what opens when a file or version is picked, the kept place: files.js; at the first load: start.js
- the tab row, the Version list, closed tabs, the small question boxes: tabs.js
- how a mark is drawn: marks.js; how one is made with the mouse: input.js
- what a new mark joins, Done, undo, the comment box: notes.js
- pasted pictures and videos: attachments.js
- a note's card in the list, the filters: cards.js
- when notes save, the save message, the whole-file box: saving.js
- what arrives from the board's database, new rounds: live.js
- which key does what: nothing here: references/shortcuts.md; what a shortcut does: input.js; how its keys are written on the page: keys.js
- a tool, the mouse on the picture: input.js
- the words Claude gets from Send or Copy all notes: send.js
- playing, the timeline, ranges, full screen: video.js

## The parts, in order

| Part | Lines | Holds | Needs |
|---|---|---|---|
| styles.css | 567 | Every style of the page: header, tabs, viewer, marks, notes panel, windows of every size. | - |
| markup.html | 226 | The page's elements. | - |
| core.js | 202 | The page's setup, video times, the state every part shares, and the geometry and view (pan and zoom). | files, tabs, marks, notes, attachments, cards, saving, send, compare, guides, start |
| keys.js | 63 | The keyboard shortcuts: which action a key press asks for, and how each action's keys are written on the page. | core, tabs, cards, saving, input, video |
| files.js | 130 | Which file is on screen: opening one, switching versions, and the place each browser keeps. | core, tabs, marks, notes, cards, saving, send, video, layout, compare, solo |
| tabs.js | 393 | The row of tabs: groups and versions, the Version list, closing and reopening, dragging into another order. | core, keys, files, notes, cards, saving, input, send, scrollbar, compare, start |
| marks.js | 136 | Drawing the marks over the picture, and the minimap. | core, guides |
| notes.js | 282 | Notes: adding marks, deleting, undo, text on the image, the Done button and the comment box. | core, files, tabs, marks, attachments, cards, saving, input, send, video |
| attachments.js | 122 | Pictures and videos pasted or dropped into notes, and their large view. | core, notes, cards, saving, send, frame |
| cards.js | 178 | The list of note cards and its filters. | core, keys, files, tabs, marks, notes, attachments, saving, live, input, send, video, wave, guides, frame |
| saving.js | 310 | Saving: what is written when, each note's save state, and the whole-file box. | core, tabs, marks, notes, attachments, cards, input, send |
| live.js | 261 | The live board: connecting to the store, its listeners, and rounds added without a republish. | core, files, tabs, notes, attachments, cards, saving, input, send, menus, compare, guides, panel, start |
| input.js | 276 | Mouse, touch and wheel on the viewer, hover hints, the tool bar and the keys. | core, keys, files, tabs, marks, notes, cards, saving, send, video, layout, wave, menus, compare, guides, frame, solo |
| send.js | 193 | Copy all notes, and Send notes to Claude. | core, tabs, marks, notes, saving, input, layout, frame, panel |
| video.js | 247 | The video's transport: playhead, timeline pins and ranges, speed, full screen. | core, keys, marks, notes, cards, saving, input, send, layout, wave, menus, compare, guides, solo |
| layout.js | 105 | How the window is shared out: the picture's size, the notes beside it, the player's rows. | core, marks, input, video, wave, compare |
| scrollbar.js | 51 | The thin scroll bars, of the tab row and of the notes: how one grows, is held and is dragged. | core, files, layout, start |
| wave.js | 125 | The timeline's zoom, the sound wave under it, and the cuts. | core, marks, input, send, video, layout |
| menus.js | 117 | What View, the rounds and All tabs open. | core, keys, files, tabs, input, compare, guides, frame, panel |
| compare.js | 63 | Two rounds of one file at once: over each other with a slider, or side by side. | core, tabs, input, send, video, layout, start |
| guides.js | 90 | The guides over the picture, and the last round's marks. | core, tabs, marks, cards, input, send, video, layout, menus |
| frame.js | 37 | Copying and saving the frame or image on screen. | core, keys, tabs, saving, send |
| panel.js | 95 | The shortcuts window: every key at once, changed by pressing another. | core, keys, tabs, notes, saving, video, guides, frame |
| solo.js | 40 | The preview alone, full screen, with its seek bar. | core, notes, video, layout, wave, menus, compare |
| start.js | 65 | The start: links to one file, the kept place, what opens first. | core, files, saving, live, send |
