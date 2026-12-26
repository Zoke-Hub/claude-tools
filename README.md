# Zoke's tools for Claude

Folio, PulseWise and MarkRoom work inside Claude Code. RollCall and Spine are pages Claude puts on your own
claude.ai account. Install any one of them, or all.

| Tool | What it does |
|---|---|
| [Folio](plugins/folio/README.md) | **A quiet archive that keeps long chats light.** It folds the older parts of a long chat into summaries and keeps every original on your computer, so Claude can recall any of it word for word. |
| [PulseWise](plugins/pulsewise/README.md) | **A live bar for everything Claude is doing.** A progress bar under the task list, filled by real work, with a bar for each background job. |
| [MarkRoom](plugins/markroom/README.md) | **Your review room: mark it, note it, and Claude changes it.** A review page for images and videos: you draw on them and write notes, and Claude reads the notes, makes the changes and replies on the same page. |
| [RollCall](apps/rollcall/README.md) | **A shoot planner: plan the shots on a computer, run the day from an iPad or a phone.** Scenes and shots, the shooting order, a take log that counts the camera's file names up, and sets built in 3D. |
| [Spine](apps/spine/README.md) | **A script studio: from a topic to a checked script, for long videos, Shorts and reels.** Angles, outline and hooks to pick from, checks that point at the lines likely to lose viewers, and a list of facts to verify before you record. |

## Install

### Folio, PulseWise and MarkRoom

In a terminal, one line per tool:

```
claude plugin install folio --marketplace Zoke-Hub/claude-tools
claude plugin install pulsewise --marketplace Zoke-Hub/claude-tools
claude plugin install markroom --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools` once, then `/plugin install <tool>@zoke` for each.

Open a new chat afterwards. Each tool's README says what it needs and where it keeps its data.

**Updating:** send Claude "Update Folio, PulseWise and MarkRoom from https://github.com/Zoke-Hub/claude-tools: read its
UPDATE.md and follow it." It updates only the tools whose files changed, also when an update keeps the version number,
and says what's new from [CHANGES.md](CHANGES.md).

### RollCall

Send Claude "Install RollCall from https://github.com/Zoke-Hub/claude-tools: read apps/rollcall/INSTALL.md and follow it."
The same line updates it later and keeps your projects.

### Spine

Send Claude "Install Spine from https://github.com/Zoke-Hub/claude-tools: read apps/spine/INSTALL.md and follow it."
The same line updates it later and keeps your scripts.

## Licence

Copyright 2026 Zoke. Free to use, paid work included, and to share unchanged; fixes only, no other changes. The "by Zoke" credit stays.
The full terms are in [LICENSE](LICENSE); RollCall's and Spine's own, with the parts made by others, in
[apps/rollcall/LICENSE](apps/rollcall/LICENSE) and [apps/spine/LICENSE](apps/spine/LICENSE).
