# A board several chats post to

`${CLAUDE_SKILL_DIR}` in the commands is this skill's own folder, the one that holds `SKILL.md`. It isn't filled in here: put
the full path in its place.

## Post in a board another chat is using

When the user picks another chat's board (`SKILL.md`, "Make a board", step 0), this chat adds its files to that board instead of making one. The
board's folder is inside the project, so this chat can publish from it (a board kept outside the project folders can't be
joined until its folder is added to this session: the Artifact tool's publish and the server's `publish_files` and
`upload_asset` attach files only from this chat's own folders).
1. **Read the board first.** Artifact tool: `action: "read"`, its url. The page is too long to read in full, so expect
   the first publish (step 3) to be refused with a diff against the live page: that diff counts as the read. Check it
   holds only this chat's own changes (the page config, the first picture), then publish again; if that is
   refused once more as resent unchanged, publish once more. Server: `get_artifact` (its live version, for
   `base_version`) and `list_files` (the files already published, whose paths step 3 keeps).
2. **Add this chat's files** to that board's folder (`folder:` in the `--find` list), as new tabs of its own:
   ```bash
   node "${CLAUDE_SKILL_DIR}/scripts/build_board.mjs" --append --out <that folder> --chat "<name> [<ref>]" [--group "<tab name>"] <image|video>[=<label>] ...
   ```
   Never add rounds to another chat's tabs, and never close, rename or regroup them.
3. **Republish it** with its `url` (Artifact tool) or `slug` and `base_version` (server) and what the script prints (the
   full capability set and `contract`, as in `references/publishing.md`; the server keeps the capabilities already declared). This
   publish puts this chat's tabs on the published page and makes this chat watch the board; it also brings the board to
   the front of the user's screen, which they agreed to when picking it. Then
   `build_board.mjs --out <that folder> --published --tool artifact|server --chat "<name> [<ref>]"`. A Send reaches one of the board's chats,
   which passes this chat its part ("A Send on a shared board" below).
4. From then on this chat works the board as its own for its own tabs: later rounds go live (`SKILL.md`, "Next round"), with `--chat`, and the
   link it gives is to its own file.

Both chats build from the same folder and `board.json`, so a later publish by either keeps the other's tabs.

## A Send on a shared board

**A board several chats post to**: the Send names each file's chat ("chat: <name> [<ref>]"), but the app hands
it to ONE of the chats watching the board, not to each. The chat it reaches:
- Works only on its own files (`--find --chat …` marks this chat's tabs; `board.json` gives each file's `chat`), and
  leaves the other chats' notes alone: no replies, no status changes.
- Passes each other chat its part at once, before its own work, with SendMessage (`to`: that chat's `<name> [<ref>]`,
  or the `[<ref>]` alone if the name has changed): "MarkRoom Send for your files on <board title> (<url>), comment
  thread <thread id>:" followed by the Send's lines for that chat's files. A chat ListAgents doesn't list is closed: say
  in the thread reply that its files' notes wait for it, and leave them.
- Replies in the comment thread with its own part and who it passed the rest to.
A chat that gets such a message treats it as a Send for its own files: it reads them from the database (`SKILL.md`, "Read the feedback"),
replies to and resolves each note, and replies in the same comment thread with its part (`acknowledge_duplicate: true`,
since another chat has replied there already). Whichever chat finishes last, with every note the Send listed replied
to, resolves the thread.
