# MarkRoom

MarkRoom — your review room: mark it, note it, and Claude changes it.

MarkRoom is a review board for still images and videos that Claude builds as a private claude.ai artifact. You draw
markers, arrows, boxes, freehand lines and text on a picture or a paused video frame, gather the marks for one point
into a numbered note and write what should change. Notes save as you type. Claude reads them from the board, draws each
note onto its image or frame to see exactly what you pointed at, and makes the changes. Each note gets its reply on the
same page as soon as its change is made, so you can read them while the work goes on, and is closed once the new round
is up. New rounds of the same file land in the same tab, with older rounds a click away, and video
notes are pinned to a timecode or a range.

- **Compare two rounds** with a slider or side by side, a video's two rounds on the same frame, or show the last round's notes faintly over the new one.
- **A timeline that zooms** down to single frames, with the video's sound wave and its cuts.
- **Guides** over the picture: safe area, thirds, centre, crops, and any you ask Claude to add.
- **Copy or save the frame** you are on, or the image, at full size.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/markroom-board-dark.png">
  <img alt="A MarkRoom board on a video: a frame with numbered marks, the notes beside it, and under it the timeline with the notes' markers, a range and the sound wave" src="images/markroom-board-light.png">
</picture>

## Install

In a terminal:

```bash
claude plugin install markroom --marketplace Zoke-Hub/claude-tools
```

Or in a Claude Code chat:

```
/plugin marketplace add Zoke-Hub/claude-tools
/plugin install markroom@zoke
```

Then ask Claude for a review board, for example "make a MarkRoom board for these three frames".

**Update:** send Claude "Update Folio, PulseWise and MarkRoom from https://github.com/Zoke-Hub/claude-tools: read its
UPDATE.md and follow it.", then restart Claude Code. `claude plugin update markroom@zoke` alone keeps the copy you have
when an update keeps the version number; the repository's `UPDATE.md` reinstalls it then.

## What it needs

- **Claude Code**, tested with 2.1.309 in the desktop app.
- **A claude.ai account whose artifacts can use a database, comments, file uploads, downloads and the viewer's profile** (Claude
  uses them through its Artifact tools or the claude-artifacts server). Without the database a board can't save notes; it
  then offers to copy them as text instead.
- **Node.js** 18 or later, to build boards (no npm packages).
- **Python 3.10 or later with Pillow**, to draw the notes onto the images: `python3 -m pip install Pillow`.
  macOS's own `python3` is older and has no Pillow; use one from python.org or Homebrew.
- **ffmpeg**, for video tabs (and for converting unusual image formats where macOS's `sips` isn't there). If
  Homebrew's `ffmpeg-full` is installed, it's used first.

## Where things are kept, and what is sent

- Each board is a folder in your project (`Work/MarkRoom/<name>`: the page, the prepared images and `board.json`),
  plus the artifact on claude.ai, which is private until you share it.
- Notes, replies, closed tabs and tab order live in that artifact's database on claude.ai; pictures and videos pasted into
  notes and live rounds go to its file store. What Claude reads back is saved under the board folder (`feedback/`,
  `feedback-render/`).
- Shortcuts you change on a board are kept with that board. Your browser keeps a few conveniences (which round you last
  saw, where you left off, your guides, the sound and its wave on or off, which notes the list shows, notes made where the board has no database) in its local storage.
- **Save** puts the frame or image in your browser's Downloads folder.
- **Send notes to Claude** posts one comment on the artifact for the Claude chat watching the board. The page's fonts
  are inside the page itself, so it loads nothing from elsewhere. Nothing else leaves your computer or claude.ai.

## Settings

None.

## Uninstall

```bash
claude plugin uninstall markroom@zoke
```

Boards you made stay in your claude.ai artifacts and project folders.

## Change the shortcuts

On a board, the keyboard button beside **View** shows every shortcut: click a key and press the new one. For every board, ask Claude in the
chat, for example "in MarkRoom, make Z and X move one frame back and forward". Your keys stay through updates, and the buttons' hints show them. The shortcuts are not under the licence: change them as you like.

## Licence

Free to use, paid work included, and to share unchanged; no changes except fixes and the keyboard shortcuts, and the copyright line and the "by Zoke" credit stay.
Full terms in [LICENSE](LICENSE).

MarkRoom · by Zoke
