# Changing the keyboard shortcuts

The user asks in the chat ("make X step a frame forward", "I want F to fit"), on any computer. The shortcuts are not under the
licence (`LICENSE`, section 9), so change them as asked; everything else in MarkRoom keeps its terms.

`${CLAUDE_SKILL_DIR}` is this skill's own folder, the one that holds `SKILL.md`: put the full path in its place.

1. **See what there is:** `node "${CLAUDE_SKILL_DIR}/scripts/shortcuts.mjs"` lists every action with its keys, and marks the user's own.
2. **Change it**, everything asked for in one call:
   ```bash
   node "${CLAUDE_SKILL_DIR}/scripts/shortcuts.mjs" --set frameBack=Left,Z --set frameForward=Right,X
   ```
   - `--set` gives the action exactly these keys, so to add one, list the ones it has too. `--set fill=` leaves it with none.
   - `--reset frameBack` puts back the keys MarkRoom comes with; `--reset all` does so for every action.
   - A key is a letter, a number, a sign, or Left, Right, Up, Down, Space, Delete, Backspace, Home, End, PageUp, PageDown, F1 to
     F12 (a comma is written Comma), with `Shift+`, `Alt+` (Option) or `Mod+` (⌘ or Ctrl) before it. A sign goes by itself: `?` and
     `Shift+/` are the same.
   - If a key already belongs to another action, nothing is saved and the script says whose it is. Ask the user which key that
     action should have instead, then set both in one call.
   - Enter, Escape, Tab, Space held to pan, and the mouse are fixed.
3. **Put it on the board:** a page gets its shortcuts when it is built. New boards have them. A board already published gets
   them at its next republish: offer it for the board in use (it opens the board on the user's screen), and on their OK run
   `build_board.mjs --append --out <its folder>` with no files and republish (`publishing.md`, "Republish").

The user's keys are kept in `~/.claude/markroom/shortcuts.json`, only the actions they changed, so an update of MarkRoom never touches
them. Everyone who opens a board sees the keys of the computer that built it. Never edit `assets/shortcuts.json` for one user: an update
replaces it.

## Changed on a board

The board has its own shortcuts window (the keyboard button beside **View**): a click on a key, the new key, **Apply**. It works at once on that board
and only for that viewer, kept in its database as `layout/keys-<user id>` (`data.md`). When you read a board's feedback, list `layout` too:
if the user's own doc is there and its keys aren't yet in `~/.claude/markroom/shortcuts.json`, offer once to use them on every board, and on
their yes save them with one `--set` call (the ids there, such as `left`, `shift+z` and `mod+z`, go in as they are).
