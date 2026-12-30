# Spine

A script studio by Zoke. Give it a topic and it takes you to a checked script, for long videos, Shorts and Instagram reels.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/spine-write-dark.png">
  <img alt="Spine's Write step: a long script in the middle with flagged lines underlined, its parts on the left, and the checks for one part on the right, each with a suggested rewrite to accept or reject" src="images/spine-write-light.png">
</picture>

- **Long videos:** angle, brief, structure, outline, script, final.
- **Shorts and reels:** angle, brief, script with several hooks to pick from, final. YouTube and Instagram each keep their own version.
- **Checks:** Spine points at the lines likely to lose viewers, says why, and can suggest a fix. You accept or leave each one.
- **Facts:** every claim goes on a list to be checked before you record.
- **Your channel:** add a channel and Spine learns its wording rules from your own transcripts and retention, or learns the style of another channel from its popular videos. You approve each rule before it is used.
- **Export:** Word, PDF, plain text or Markdown, from the last step.

**A Short:** several hooks to pick from, the text on screen, and the checks for each platform.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/spine-short-dark.png">
  <img alt="Spine's Script step for a Short: three spoken hooks to choose from, text hooks, and the open checks on the right" src="images/spine-short-light.png">
</picture>

**The outline of a long video:** agree each part's points before anything is written.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="images/spine-outline-dark.png">
  <img alt="Spine's Outline step: the parts on the left, and the points of one part with Agree, Point, Rewrite and Skip" src="images/spine-outline-light.png">
</picture>

The pictures show made-up sample scripts.

Spine runs as a private Claude artifact. That is where its writing (your own Claude), its saving and its downloads come from. Opened anywhere else it only shows the screens.

It starts with the ground rules only: general script craft for any channel. No channel's data is included.

## Install

In a terminal:

```
claude plugin install spine --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools`, then `/plugin install spine@zoke`.

Open a new chat afterwards and say "open Spine". The first time, Claude sets up your own private Spine page and gives you the link.

**Update:** send Claude "Update my tools from https://github.com/Zoke-Hub/claude-tools: read its UPDATE.md and follow it."
It updates the page you have and keeps your scripts.

Your scripts are kept in the artifact's own database on claude.ai. The page is private until you share it.

## See a sample

Your Spine starts empty. To look around first, ask Claude in a chat: **"Show me the Spine sample."** It opens a copy filled with made-up scripts at every stage, on your computer only. Your own Spine never shows it and stays as it is. The writing buttons need Claude, so in the sample they say so.

Without Claude: `python3 samples/open_sample.py` (Windows: `py -3`), then open `http://127.0.0.1:8786/`.

## Tests

```
bash tests/run.sh
```

They need Node 18 or newer, Python 3, `puppeteer-core` and a browser: a windowless `chrome-headless-shell` where there is one, else Chrome, Edge, Brave or Chromium.
The browser stays hidden, has its own temporary profile and is closed at the end; yours is never touched.

## What is where

| Folder | What is in it |
|---|---|
| `app/` | The page. `MAP.md` says which file holds what |
| `rules/` | The ground rules: `house.md` to read, `build.py` is the source |
| `samples/` | Sample scripts, kept outside the app |
| `tests/` | The tests |
| `tools/` | The channel fetcher, and whole test scripts through the page |
| `TRAINING.md` | How Claude trains Spine from a file of yours |

## Licences

- **Spine:** © 2026 Zoke, under the [Use and Share Licence](LICENSE). Free to use, paid work included, and to share unchanged; fixes only, no other changes. The "by Zoke" credit stays.
- **Fonts** in `app/fonts/`: IBM Plex Sans and Hubot Sans, under the SIL Open Font License.
- **Export libraries, not included:** jsPDF and JSZip, loaded from cdnjs when you export.
- **Logo font, not included:** Bespoke Sans may not be handed on through a repository. Get it from [Fontshare](https://www.fontshare.com/) and save its 800 weight as `app/fonts/BespokeSans-800.woff2`. Without it, the name in the corner uses IBM Plex Sans and everything else is the same.
