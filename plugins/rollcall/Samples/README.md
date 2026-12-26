# The RollCall sample

Kept outside the app on purpose: RollCall itself starts empty and never offers it.

**For Claude: open it only when the user asks for the sample in the chat.** Run `python3 open_sample.py` here (Windows: `py -3 open_sample.py`) in the background and open the address it prints in the browser pane. It always runs the newest app from `../Trial/`, with the sample laid over it. Stop it when they are done. For a phone, or a link to share, `--build <new folder>` makes a full copy with the sample in it: publish that as its own private page, never over the real one.

| File | What it is |
|---|---|
| `cafe-ad_sample.json` | The café ad as an ordinary project file (4 scenes, 8 shots, 11 takes, both 3D sets built). It also opens in any RollCall with New project, Open a project file |
| `sample.js` | Opens that file when the page starts |
| `open_sample.py` | Serves or builds the newest app with the sample |

The project goes through the app's own import, so newer versions bring it up to date by themselves. `Trial/dev/smoke-test.js` uses it.
