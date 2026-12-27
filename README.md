# Zoke's tools for Claude

Five tools that work inside Claude, by Zoke. Install any one of them, or all.

| Tool | What it does |
|---|---|
| [Folio](plugins/folio/README.md) | **A quiet archive that keeps long chats light.** It folds the older parts of a long chat into summaries and keeps every original on your computer, so Claude can recall any of it word for word. |
| [PulseWise](plugins/pulsewise/README.md) | **A live bar for everything Claude is doing.** A progress bar under the task list, filled by real work, with a bar for each background job. An optional app, [PulseWise Live](plugins/pulsewise/README.md#pulsewise-live-optional), shows it in a pill on your screen, and another, [PulseWise Go](apps/pulsewise-go/README.md), on your phone. |
| [MarkRoom](plugins/markroom/README.md) | **Your review room: mark it, note it, and Claude changes it.** A review page for images and videos: you draw on them and write notes, and Claude reads the notes, makes the changes and replies on the same page. |
| [RollCall](plugins/rollcall/README.md) | **A shoot planner: plan the shots on a computer, run the day from an iPad or a phone.** Scenes and shots, the shooting order, a take log that counts the camera's file names up, and sets built in 3D. |
| [Spine](plugins/spine/README.md) | **A script studio: from a topic to a checked script, for long videos, Shorts and reels.** Angles, outline and hooks to pick from, checks that point at the lines likely to lose viewers, and a list of facts to verify before you record. |

## Install

In a terminal, one line per tool:

```
claude plugin install folio --marketplace Zoke-Hub/claude-tools
claude plugin install pulsewise --marketplace Zoke-Hub/claude-tools
claude plugin install markroom --marketplace Zoke-Hub/claude-tools
claude plugin install rollcall --marketplace Zoke-Hub/claude-tools
claude plugin install spine --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools` once, then `/plugin install <tool>@zoke` for each.

Open a new chat afterwards. MarkRoom, RollCall and Spine open as private pages on your own claude.ai account: ask Claude for one by
name, and it makes the page and gives you the link. Each tool's README says what it needs and where it keeps its data.

**Updating:** send Claude "Update my tools from https://github.com/Zoke-Hub/claude-tools: read its UPDATE.md and follow it."
It updates only the tools whose files changed, also when an update keeps the version number, and says what's new from
[CHANGES.md](CHANGES.md).

## Licence

Copyright 2026 Zoke. Free to use, paid work included, and to share unchanged; fixes only, no other changes. The "by Zoke" credit stays.
The full terms are in [LICENSE](LICENSE), and each tool's folder has its own copy.
