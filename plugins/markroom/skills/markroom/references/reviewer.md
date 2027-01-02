# What the reviewer gets

The keys named here are the ones MarkRoom comes with. The user may have changed some: `node "${CLAUDE_SKILL_DIR}/scripts/shortcuts.mjs"`
lists the ones in force (`shortcuts.md`), and the board shows them in its shortcuts window (the keyboard button beside View).

**The window**: one ground, with the picture as the only shape on it. Row 1: the MarkRoom lockup (the red mark beside "MarkRoom" over "by
Zoke") with the save state, the tools in the middle, and at the right the zoom, **View** and **Full screen** (F). Row 2: the file tabs, and at
its end the round on screen. The picture sets the layout: as large as the height allows, the notes
beside it, and no height left empty. In a narrow window (the app's side panel) the picture runs edge to edge and the timeline, the
player and the notes follow under it.

**View** holds what is needed now and then: Fit (0), Fill (L) and actual size; the marks, on or off; the **last round's notes** (W): in the notes panel under this round's, whatever the filter, and faint: hollow
pins on the timeline (a click goes there) and each mark dashed in its place on its frame (the last round is the nearest earlier one that has notes, and of the same sort: an
animation's for an animation, a storyboard's or picture's for one of those); **Guides** (G): safe area, thirds, centre, a 9:16, 4:5 or 1:1 crop, and any you added for the user (`data.md`,
`layout/guides`); **Copy** (⌘/Ctrl + C) and **Save** (Shift + S) the image or frame at full size, without marks (saving goes to the browser's Downloads
folder: a page can't choose another; the name says what it is, `Bridge film r04 00-41-12.png`); the preview alone, full screen.

**Compare** (Q for the round before, or the Compare button a round shows in the round list when the pointer is on it): another round of the same file over this one with a slider, or side by side; a video's two rounds stay
on the same frame. The round on screen (the one selected) is always on the left; opening the other one swaps them. Side by side, the notes come under the two frames. Notes and marks are those of the round on screen. **Done**, Q or Esc ends it.

**Viewer**: scroll moves, ⌘/Ctrl + scroll or a pinch zooms, Space + drag pans; a very wide strip has a small map under it.

**Tools**

| Tool | Key | What it does |
|---|---|---|
| Move | V | Click a mark to select its note; drag to move the whole note (Alt/Option-drag moves one mark); drag empty space to pan |
| Marker | M | Click to drop a marker |
| Arrow | A | Drag from where it starts to what it points at |
| Box | B | Drag to frame an area |
| Draw | D | Freehand; every stroke is a mark |
| Text | T | Click and type words onto the image. Enter places them, Shift + Enter adds a line, and a double-click edits them later |

- Four colours, keys 1–4. One note can mix colours. A note takes its first mark's colour (a note with no marks, the
  colour picked in the tool bar); the swatches in its comment box change the note's own colour (its number and its
  marker on the timeline) and leave its marks as they are.
- Clicking a mark picks its whole note (a drag moves all its marks); clicking one of its marks again picks that mark
  alone (a drag moves just it; Esc goes back to the whole note).
- Undo with ⌘Z / Ctrl+Z (it takes back the last mark, move or edit, wherever on the board it was made: a change on another
  file opens that file first, a video at the note's moment, and a short notice names it). Delete or Backspace removes
  the picked mark, or the whole note when no single mark is picked.
- The eye button hides all marks. One key does both: a tap on E switches them like the button, holding it hides them only while
  it is held; a mark drawn meanwhile stays in view while E is held and after (the others come back on release, and the next press
  hides it like any other). Starting a new mark brings every mark back. E does nothing while a
  note or field is being typed in.

**Notes: marks gather into one note until Done**
- Marks made one after another all join the same numbered note, with no comment box in the way. A dashed frame shows which marks
  belong together, and every mark carries the note's number.
- A **Done** button sits at the frame's corner. Click it, or press Enter, and the comment box opens beside the group, ready to type.
- In the comment box, Enter saves and closes the note, and Shift + Enter adds a new line. Clicking anywhere outside the box also
  closes it, and that click does nothing else. The next mark then starts a new note.
- Clicking any mark later (or **Show** on its card) selects the whole note and opens its comment box. While it is
  selected, new marks join that note. Click into the box to edit the comment; Enter, Esc or a click outside finishes.
- Each note also has a card in the notes panel. The card shows the number, what marks it has (e.g. "2 Markers + Arrow"), a video
  note's timecode, any text written on the image, **Done** once it is, and Claude's reply, set in under the note with the round it names. The card's box edits the same comment.
- Card actions, on the card in hand: **Show**, **Mark done / Reopen**, **Delete**.
- Filters: All / Open / Done, plus This tab / All tabs when the board has several images or videos. This tab lists the notes of all the tab's versions:
  those of the version on screen first, then each other version's (the newest first) under a dashed line that starts with its name (r11, or v2·r02). **Show** opens that version at the note.
  All tabs lists every open tab's, each with its version, the highest number first. The Overall notes of a version that isn't on screen are a card in the list, to read, open or mark done.
- Editing a note that is marked Done, or adding a mark to it, reopens it.
- There is also an "Overall notes" box per version. It stays in view near the top of the notes panel, under
  **New note** and above the list of notes, which scrolls on its own.
- **Pictures and videos in notes:** paste (⌘V) or drop a picture (PNG, JPEG, GIF or WebP) or a video (MP4, MOV or WebM),
  up to 20 MB each (the file store's limit; a bigger file is refused with a plain message), into any note box: the comment
  box beside the marks, the docked video note box, a card's box or the whole-image box. It is stored in the board's file
  store and shows as a thumbnail under the box (a video's first frame with a play icon); a click opens a picture full size
  or plays the video there with its controls (Space plays or pauses, Escape or a click beside it closes), and × takes it
  off the note (the stored file stays). Only editors of the board can add them, on a board published with `assets`;
  anyone else is told why. Copy all notes and Send to Claude list them as "[+2 pictures, +1 video]".
- **Copy all** gives a plain-text list. It's the fallback when the page has no database, such as a local copy or a signed-out viewer, and notes then stay in that browser.
- **Saving.** Notes and the whole-image box save after a 0.6 s typing pause, and at once when the page is left or hidden;
  the chip at the top shows only while there is something to say: Connecting…, Saving…, then "Saved" for a moment before
  it goes. A change that didn't go keeps the chip on "Last change not saved"
  until it does: it is tried again by itself (after a few seconds, and when the browser is back online) and with the next
  edit, and a note whose first save failed is sent again in full. If the live link to the notes drops, the chip says
  "Lost the link to the board. Reconnecting…" until it is back. Claude's reply arriving while the reviewer types never
  overwrites their words, and a note deleted elsewhere while it is open closes with a short notice. If the database
  doesn't answer at first, the page asks again for a few seconds before keeping notes in this browser for that visit
  (showing only that visit's notes; earlier ones kept in the browser stay stored). While it is still connecting, Send and
  pasting a picture or video say so.
- **Send notes to Claude** sits at the foot of the notes panel, with the number of open notes it will send. With **This tab** it
  sends every open note of all the tab's versions, their open Overall notes with them, whatever the All / Open / Done filter shows; with **All tabs** it sends every open note and open whole-image/video box on the board, closed tabs left out.
  Notes marked Done, and a video note still being drafted, are never sent. A confirm opens inside the page first. The send is
  ONE comment on the artifact (comments capability, `sendToClaude`), anchored on the button, that names the board (title and
  url), the file(s) and each note's number, position or timecode and comment, so the Claude session watching the board starts
  on exactly those notes. A line under the button then stays, saying when the last Send went and with how many notes, or that
  it wasn't sent. Only editors of the artifact can send, only on a board published with `comments`, and only while a
  Claude session watches the board. Otherwise
  (no session watching, a viewer who isn't an editor, a local copy, a board published without `comments`) the button copies the
  same text instead and says why, for the reviewer to paste into their Claude chat. The comment holds 4 KB: a very long list
  ends with "…and N more lines: read them from the board's database".

**Several images, and rounds.** A board can hold several images and videos and shows them as tabs. Alt/Option + ←/→
opens the tab to the left or right, on any tab, and a link ending in
`#open-<id>` (the links Claude sends), or in a plain `#<id>` (older links), opens one file directly. Drag a tab, or press Alt/Option + Shift + ←/→, to move the
open tab along the row. When the tabs are wider than the board, the row scrolls (a wheel, a sideways swipe, or the
chevron on a faded edge, shown only on a side with more tabs, or the thin bar under the row, which can be dragged), and it keeps the open tab in view: when
the board opens, when another tab opens, and when the row changes under it (a new round or tab arriving, the window
resized); a row the reviewer scrolled stays where it is until then. Numbers run across the whole board, so "#7" is unambiguous.
Rounds of the same thing (built with `--group`) share **one tab**: the tab opens the latest round, and the round's button
at the right end of the tabs' row (outside the scrolling tabs, so it never scrolls away) opens an older one. It shows a
short form of the round ("r07 · latest": the label's round number, else "Round 7"); its list has each round's full
label with its open-note count, and a Compare button on each but the one on screen. Alt/Option + ↑/↓ steps to the newer or older
version. Notes stay on the round they were written on. None of these keys act while a note or field is being typed in.
Switching versions keeps your place, so the same part can be compared round to round: the other round opens at the same
zoom and on the same spot (mapped by proportion when the two are different sizes; an untouched, fitted view stays fitted).
A video also keeps the same moment, playing or paused, when the two renders are timed the same: the same length within a
frame and the same fps. Beats don't count (rounds rename and re-time their beats as the work changes, at the same
length). If the length or fps differs (something was cut or added), the other round starts from the beginning and a
short notice says why.

**Your place is kept in your browser.** The Claude app reloads the board whenever you come back to its chat, and that
reload keeps neither the page's own `#<id>` anchor nor your zoom, so each viewer's browser (local storage) remembers the
file they were on, the notes panel's Open / Done / All and This tab / All tabs and, for each file, its zoom, its spot and a video's moment. A reload or a return to the chat opens
where you left off (a video paused at that moment), on a live round too, once the rounds arrive. If a newer round came
in meanwhile, it comes forward as when it arrives while the board is open (below): only when it belongs with the file you
left off on.

**A new round comes forward where it belongs.** A round added while the board is open (a live round: `SKILL.md`, "Next round") opens by
itself on an open view only when it belongs with the file on screen: it is in the same tab (an older version of the
same file keeps your place, as when switching versions), or the two tabs are **related**: one tab's files are made for
the other (built with `--for "<tab>"`: a character sheet for an animation, say), or both are made for the same tab. A
notice in the corner then says "Now showing the new round: …" with **Back** (to what was on screen before) and
**Dismiss**. Only a note being made or edited, or a field being typed in, holds it back: the notice then says
"New round: … It opens when you finish this note", with **Open now** and **Not now**; the note stays exactly as it is,
and the round opens by itself once the note is saved or closed. A round in an unrelated tab moves no one: the notice
says "New round: …" with **Open** and **Dismiss**. On opening, a newer round than you last saw comes forward the same
way, by the file you left off on, and its notice comes back on each visit until you open or dismiss it; with no kept
place (a first visit) the board opens on the newest round. A plain
reload with no new round keeps your place (the page's own `#<id>`, naming the file you were last on, is part of it).
A link sent to open one file (`#open-<id>`, or a plain `#<id>` naming another file: the links sent to boards on page 1,
which older messages keep) opens that file the first time this browser follows it, even over a newer round, a live
round included: it waits for the rounds to bring it, however they arrive, and for an anchor the app sets just after the
page loads; the viewer's own first click, key press, scroll or zoom drops a link still waiting. The newer round then opens on the
next plain visit; the app brings the same link back whenever it reloads the board, and from then on that counts as a
plain visit (your kept place). Followed while the board is already open, a link switches to that file (or, while a note
is being typed, says to finish the note first). The newest render is
the last one added (`newest` in the page config, from each image's `added` time in `board.json`, or the newest doc in
the `rounds` collection). If its tab had been closed before it was added, the tab opens again for everyone;
a tab the reviewer closes after that stays closed. The page remembers per browser (local storage) which newest render
it last showed, the place above and the last link followed; where storage is blocked, the board always opens on the
newest render.

**Closing tabs.** Each tab has a small × at its right edge. Clicking it hides that tab at once, with every round
in it, for everyone on the board, and a message at the foot of the page says "Closed “Intro Preview”" with **Undo**. Several
closed one after another stack, three messages at most (a fourth pushes the oldest out); each goes by itself after 6 seconds. Nothing is deleted:
the image or video files, the notes and the whole-image box all stay. A **list button** beside the round (there only while a tab is closed or the tabs run past the row) opens All tabs, which lists
the closed ones with **Reopen**. An open tab's row dragged up or down there moves its tab (or Alt/Option + Shift + ↑ / ↓ on it). The board always keeps one tab open: the × disappears when only one is left. If the tab in view
is closed (here, by another viewer, or by Claude), the page moves to the nearest open tab and says so. Closed tabs are left out of
Alt/Option + ←/→, the "All tabs" note filter and **Copy all** (which names them at the end).

**Video tabs** (same page, same tools; the layout follows the image tabs)
- Top: the same header (Move, Marker, Arrow, Box, Draw, Text, colours, undo, hide marks, zoom). Marks are drawn on the paused
  frame; drawing pauses the video.
- The **New note** box is at the top of the notes, never over the video: typing starts a note at the playhead, and marks drawn on the frame join
  it. While marking, **Done** sits beside the marks (as on images); Done, Enter or C puts the cursor in the box. Enter or **Save** saves the
  note (so does Esc; one left empty is thrown away). It joins the cards only once it is saved, but is stored as you go. On an image the box
  makes a note without a mark, on Enter.
- Under the picture, as wide as it: an optional lane of the video's named parts (its beats: a click goes to where one starts, a double-click zooms the timeline to it, its open notes are counted on it), then the timeline with a pin for each note, and a range as one solid
  clip in its colour, from where it starts to where it ends. Click a pin or a clip to open its note. Drag a pin or an end of a clip to move that moment or end (an end never passes the
  other), and a clip by its middle to slide it whole (Shift + drag on an end does too). The playhead moves by its handle, or by a click or drag on the track beside or below the notes. The frame follows, ⌘Z / Ctrl+Z takes it back.
- **Mute** (Shift + M, or the speaker beside the wave's button): the sound off, for every video, until it is pressed again. Kept in that browser.
- **Sound wave** (R, or its button): the sound under the timeline, with the video's cuts. Off, its room goes to the picture. ↑ / ↓ go to
  the cut before or after.
- A playhead, note or range end dragged past the edge of a zoomed-in timeline takes the timeline along, faster the further out.
- **Zoom the timeline**: `.` and `,`, or ⌘/Ctrl + scroll on it; `;` shows the whole video, and back. The bar under it is
  always there: pull an end to zoom, the middle to move along, double-click for the whole video. Close in, each frame has its tick, every few their
  timecode, and the playhead a roof as wide as the frame it is on. Round ends are the video's own; where a stretch is cut from it the end is square.
- Beside it the player: speed (0.25× to 2×, kept for the visit), previous / next note, −1f, play, +1f, next. **Set in** (I) starts a range.
- **Preview full screen** (Shift + F): the picture alone, with one slim bar (play, time, seek line with the notes' pins). Esc comes back. Where the artifact itself is in the browser's
  full screen, Esc always leaves that one first (no page can stop it), so there Shift + F comes back.
- The notes' width: drag the edge between the picture and the notes; a double-click puts it back. Kept in that browser for that board.
- The timeline's height: drag its top edge, at the picture's foot; a double-click puts it back. Kept the same way.
- In a narrow window (the side panel), the picture's height: drag its lower edge, or scroll up over the notes when they are at their top (scrolling down takes
  it back first); a double-click on the edge puts it back. Kept the same way, images and videos apart.
- The notes panel on the right holds the cards, the same as images (**Show** seeks to the note).
- A note's marks show on its frame (or across its range, and 0.4 s after a single frame), and whenever the note is selected.
  Moving the playhead and marking again starts a new note.
- **Full screen** (F, or the button at the end of the tool bar; images and videos alike): the frame and the notes panel take
  the screen, the slim header stays so the tabs still switch files, and switching tabs stays in full screen. Esc or the button exits.
- Keys: Space play/pause · ←/→ one frame · Shift + ←/→ one second · ↑/↓ the cut before or after · I range in · N plays at 2×, and back to normal on N or a pause · C or Enter type the note · F full screen.
