# The Spine sample

Kept outside the app on purpose (Zoke, 2026-12-24): Spine itself starts empty and never offers it.

**For Claude: open it only when Zoke asks for the sample in the chat.** Run `python3 open_sample.py` here (Windows: `py -3 open_sample.py`) in the background and open the address it prints in the browser pane. It always runs the newest app from `../app/`, with the sample laid over it. Stop it when he is done. For a phone, or a link to share, `--build <new folder>` makes a full copy with the sample in it: publish that as its own private page, never over the real one.

| File | What it is |
|---|---|
| `sample.js` | One long-form script and one Short at every stage, three finished showcase scripts, their list, and two review cards |
| `open_sample.py` | Serves or builds the newest app with the sample |

If the app's script state changes shape, update `sampleState` here too; `tests/run.sh` opens every sample stage and fails when they no longer fit. Opened this way Claude isn't connected, so the writing buttons say so.
