# Upkeep: saved copies, and testing the page

`${CLAUDE_SKILL_DIR}` in the commands is this skill's own folder, the one that holds `SKILL.md`. It isn't filled in here: put
the full path in its place.

## Save a copy for later

When the reviewer wants to keep a round as it was, for example before you reply and resolve:
```bash
node "${CLAUDE_SKILL_DIR}/scripts/snapshot_board.mjs" --board <board> --marks <board>/feedback/<date> [--overall <overall out_dir>] \
  [--assets <dir>] --out <board>/<name>-saved-copy.html
```
- This makes one self-contained, read-only HTML file: the images embedded, every mark, note, reply and whole-file note, panning, zooming and the note cards, but no editing.
- Pictures and videos attached to notes go in from `--assets`: a folder with each file fetched from the board and named by its asset
  id (`<id>.png`, `<id>.mp4`). The script names any that is missing; fetch those (`SKILL.md`, "Read the feedback", step 5) and run it again.
- Send it with SendUserFile (`display: "attach"`) so it stays in the chat, and keep it in the project.
- Size is roughly the images × 1.35.

## Changing the page

Open `assets/board/MAP.md` ("To change X, open Y"), then only the part it names and the parts its header says it needs. Keep each part's
four-line header. Then rebuild a test board and check it as below.

## Gotchas

- An asset (a live round's file) is served at `/_blob/<asset id>` from every version of the page. Asset files can be up to
  20 MB; keep review renders under the 15 MB the build script already aims for.
- The built-in browser pane shows `file://` pages without running scripts. To check the page:
  - Serve the board folder on localhost with a launch config running `npx --yes http-server@14.1.1 <board> -p 8766 -c-1`
    (it supports Range requests; Python's `http.server` doesn't, so a video can't seek there).
  - Load a **copy** of `index.html` that includes `<script src="mock-runtime.js"></script>` before the `markroom-config` script (`redline-config` on boards built when the tool was called Redline), with `mock-runtime.js` copied next to it.
  - Delete the copy afterwards.
- Re-navigating to the same URL with only a different `#hash` doesn't reload the page. Add `?v=N` when testing changes.
- The template needs its own `[hidden] { display: none !important }`. Elements with `display: grid` otherwise ignore `hidden`
  outside the publish skeleton.
- Very large images: sips JPEG q88 is heavier than Pillow's. A 12000×1790 strip is about 8 MB, which is fine. If a file is too big, the
  script retries at q72 and warns when it's still over 15 MB.
- The page works for anyone who can open the artifact and has Contributor access or higher. It's private by default; sharing is the user's call, from
  the Share menu.
