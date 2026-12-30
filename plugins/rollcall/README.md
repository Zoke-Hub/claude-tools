# RollCall

RollCall — a shoot planner: plan the shots on a computer, run the day from an iPad or a phone.

RollCall is a page Claude puts on your own claude.ai account as a private artifact. Plan the scenes and shots, put them in
the order you will film them, build the sets in 3D, and log every take on the day. Changes sync between your devices, and
a device that goes offline keeps its changes until it is back.

<img alt="RollCall's Shots page for a made-up café ad: scenes with their shots as cards, each with a picture, the line, the lens, the movement and who and what is in it" src="images/rollcall-shots.png">

## On set

The on-set view shows the shot being filmed, what it needs before you roll, and one big button that logs the take and
counts the camera's file name up, for one camera or several.

<img alt="The on-set view on an iPad: the shooting order on the left, the current shot with its line and checklist in the middle, and the take log with a large Log button on the right" src="images/rollcall-on-set.png">

## 3D sets

Build each set at its real size, indoors or outdoors, place people, props and cameras, and see what a lens will hold. A
phone can be one of the cameras: walk with it, and the camera in the set walks too.

<img alt="A café interior in the 3D set builder, with two people, furniture, a camera on a tripod and the room's settings" src="images/rollcall-3d-inside.jpg">

<img alt="A street with shop fronts, trees, a parked car, two people and a camera, lit for golden hour in the 3D set builder" src="images/rollcall-3d-street.jpg">

## What else it does

- **Breakdown:** actors, props, gear and locations, and which shots use them.
- **Sheets:** call sheet, shot list and take sheet as a PDF, a spreadsheet or copied text.
- **Projects:** as many as you like; each can be exported to a file and opened again elsewhere.

## Install

In a terminal:

```
claude plugin install rollcall --marketplace Zoke-Hub/claude-tools
```

Or in a chat: `/plugin marketplace add Zoke-Hub/claude-tools`, then `/plugin install rollcall@zoke`.

Open a new chat afterwards and say "open RollCall". The first time, Claude sets up your own private RollCall page and gives you the link.

**Update:** send Claude "Update my tools from https://github.com/Zoke-Hub/claude-tools: read its UPDATE.md and follow it."
It updates the page you have and keeps your projects.

## See a sample

Your RollCall starts empty. To look around first, ask Claude in a chat: **"Show me the RollCall sample."** It opens a copy with a made-up café ad, shots, takes and two 3D sets included, on your computer only. Your own RollCall never shows it and stays as it is.

## What it needs

- **Claude Code** with its artifact tools, and a claude.ai account whose artifacts can use a database, file uploads and the camera.
- **The same account on every device.** The phone camera opens in Safari or Chrome, not in the Claude app.

## Where things are kept

- Your projects are in the artifact's own database on claude.ai, and pictures in its file store. The page is private until you share it.
- Each device keeps a copy in its browser, so it works offline.
- The phone camera loads the tracking engine from jsDelivr when it opens. The rest of RollCall is served by your own page.

## Try it or test it on a computer

Run these in this folder. They need Python 3; the tests also need Node.js 18 or later, a browser (Chrome, Edge, Brave or Chromium) and `puppeteer-core`.

| Command | What it does |
|---|---|
| `python3 Samples/open_sample.py` | Opens RollCall with the café sample at `http://127.0.0.1:8787/`, on this computer only (Windows: `py -3`) |
| `node Trial/dev/run-smoke.mjs` | Tests every screen, the 3D sets, sync, export and import: 83 checks |
| `node Trial/dev/run-smoke.mjs --shoot` | Tests a made-up shoot of 150 shots on up to five devices with bad connections: 51 checks |

The app is in `Trial/`, and `Trial/MAP.md` says which file holds what.

## Licence

Free to use, paid work included, and to share unchanged; no changes except fixes, and the copyright line and the "by Zoke" credit stay.
Full terms in [LICENSE](LICENSE), with these parts under their own licences:

- **Phone tracking:** the [XR Engine](https://github.com/8thwall/engine/blob/main/LICENSE) by Niantic Spatial, Inc., not included here. It is
  free to use, but not as the main thing in a product that is sold. Its notice in `Trial/index.html` must stay.
- **Libraries and fonts:** each licence is beside its files, in `Trial/vendor/` and `Trial/fonts/`.
- **Logo font, not included:** Bespoke Sans may not be handed on through a repository, so the name in the corner shows in a system
  font. To have it, get the font from [Fontshare](https://www.fontshare.com/) and save its 800 weight as `Trial/fonts/BespokeSans-800.woff2`.

RollCall · by Zoke
