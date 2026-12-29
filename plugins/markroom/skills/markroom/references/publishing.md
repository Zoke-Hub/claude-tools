# Publishing: a new board, republishing, files and links

The step numbers go on from `SKILL.md`, "Make a board", step 1 (build).

## Publish a new board

2. **Publish**, using exactly what the script prints. Whichever toolset publishes:
   - the full capability set `{"db": {}, "user": {"scopes": ["profile"]}, "comments": {}, "assets": {}, "downloads": true}` (`comments`
     powers **Send notes to Claude**; `assets` holds pictures and videos pasted into notes and lets later rounds arrive live, without
     a republish: `SKILL.md`, "Next round"; `downloads` saves the frame or image on screen)
   - `contract: "0.2.96"`, on every publish. On the app's newer runtimes 0.2.98 and 0.2.99, Send notes to Claude is refused
     (`claude_unavailable` just after `canSendToClaude` says "available"); on 0.2.96 it sends. Move to a newer runtime only
     once a real Send has gone through on it.
   - `icon: "pencil"`

   **With the Artifact tool:** `file_path` `<board>/index.html`, `files` the image map, `capabilities` the full set,
   `contract`, `icon`, and a one-line `description`. Do the Artifact tool's own first-publish steps (its quickstart
   call), but no design work: the page is already designed.

   **With the `claude-artifacts` server:** read its `guide` (topic `pages`) once per session before the first publish, then:
   1. `publish_files` with `title` (the board's title), `icon: "pencil"`, `contract: "0.2.96"` and `files`: `index.html`
      and every image, each as `{"as": "<path the page uses>", "path": "<absolute path>"}` (the script prints the list).
      `publish_files` takes no capabilities.
   2. `declare_capabilities` with the result's `slug`, its version as `base_version`, and the full set above. It
      publishes a new version with the same files, so take the next `base_version` from its result.
   A later republish ("Republish" below) passes `slug` and `base_version` (from `get_artifact`) and only the files that changed or are
   new (patch mode keeps the rest); the declared capabilities stay. No design work: the page is already designed.
3. **Check once:** write a probe doc in `marks`, list the collection, then delete it with its version. Artifact tool:
   `ArtifactData` `set`, `list`, `delete` with its `if_version`. Server: `db_write` `[{"op": "set", "path":
   "marks/probe", "data": {...}}]`, `db_list` on `marks`, then `db_write` `[{"op": "delete", "path": "marks/probe",
   "ifVersion": <its version>}]`.
4. **Save the URL** into `board.json` (`"url": …`; with the server also `"slug": …`, the UUID its calls take, which the
   claude.ai url doesn't hold) and into the project notes, then refresh the page once with
   `build_board.mjs --append --out <board>` and republish, so the Send button's message carries the board's url. After
   that publish, record the page it runs, and the toolset, with `build_board.mjs --out <board> --published --tool
   artifact|server` (as after every publish).

Then watch the board and give the user the link: `SKILL.md`, "Make a board", step 3.

## Republish

When to, and when never to: `SKILL.md`, "Next round".

If the upload is refused because the board doesn't declare `assets`, the board needs ONE republish with the full set
(as below; with the server, `declare_capabilities` with the full set, which publishes a new version too), at a moment the
user agrees to, since that republish opens the board on their screen. Every live round after that
is silent. A brand-new board (no url yet) is built and published normally ("Publish a new board" above).

After a template update, refresh a board's page with
`build_board.mjs --append --out <board>` (no files).
With the Artifact tool, republish the same `file_path`. Pass `files` with only the new image (the page is sent anyway), no icon, and **always the
full capability set** `{"db": {}, "user": {"scopes": ["profile"]}, "comments": {}, "assets": {}, "downloads": true}` and `contract: "0.2.96"` ("Publish a new board" above), exactly as the script prints them. A board
published without `comments` shows the Send button but can't send: it says so and copies the notes instead. Passing the full
set every time is harmless and keeps that from happening (a non-empty set replaces the stored one, so never leave out `db`
or `user`). With the server, `publish_files` with `slug`, `base_version` (from `get_artifact`), `contract: "0.2.96"` and
`index.html` plus any new file (patch mode keeps the rest; omit `title` and `icon`); its declared capabilities stay. A
board missing one of them gets `declare_capabilities` with the full set (`read_declaration` first, for `base_version`). Publish from the chat that works on the board's notes: publishing makes that chat the one watching the board, so
its Sends reach the right chat. Right after every publish, run `build_board.mjs --out <board> --published`, so the
links Claude sends next match the page the board now runs ("The link's form" below).
From another conversation, pass the board's `url` and read the artifact first.

## The link's form

Page 2 and later read `<board url>#open-<file id>`;
a page from before those links (page 1) opens only the plain `<board url>#<file id>` and would show the first tab for
an `#open-` link.
A board with no `"page"` yet (published before pages were stamped) makes `--link` stop and say so:
read the published page once with the Artifact tool (`action: "read"`, the board's `url`, `path: "index.html"`; it only
saves the file), then run `--published <that saved file>`. On a page-1 board, `--link` also says, once per board, to
tell the user that one republish would bring its page up to date; republish only on their OK (it brings the board
to the front of their screen).

## Files the build takes, and the board's title

- Images and videos mix freely. Video files (.mp4 .mov .m4v .webm .mkv) are remuxed with faststart when they are already
  H.264, at most 1920 px wide, under 15 MB and have a keyframe at least every second; otherwise they are re-encoded to
  H.264 (max 1920 px wide, CRF 23 → 32 until they fit under 15 MB) with a keyframe every half second, so dragging the
  playhead shows each frame as it goes (renders often have one every 10 s, which made the picture trail the drag by
  seconds). A poster frame is made for the tab; fps and duration are stored.
  ffmpeg comes from the PATH; Homebrew's `ffmpeg-full` is tried first when it's installed.
- Optional beats lane for a video: put `<video>.beats.json` next to it, `[{"label": "Title in", "a": 2.2, "b": 3.9}, ...]`.
- The page shows no board name: the artifact's own title names the board (`--title` becomes that title on the first
  publish, and the name a Send and Copy all notes give). When the user renames the artifact, pass its new title
  (`get_artifact` gives it) as `--title` on the next build so the Send text follows; the page can't read the title
  itself in a way it may send (the runtime's `artifact.metadata()` titles are for showing to the viewer only, and the
  0.2.96 runtime boards are pinned to may predate it). `--subtitle` is accepted and ignored. `--key` sets the browser-storage key
  (default: from the title; a rebuilt board keeps the one in `board.json`).
- Size handling:
  - JPEGs and small PNGs are copied as they are.
  - PNGs over 4 MB without transparency become JPEG q88.
  - Anything over 16000 px on a side is scaled down. Its `scale` in `board.json` records the ratio.
  - Other formats (WebP, HEIC, TIFF and so on) are converted.
  - Every file must stay under the 15 MB publish limit.
