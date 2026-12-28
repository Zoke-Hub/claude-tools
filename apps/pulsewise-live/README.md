# PulseWise Live for the Mac

The code of the pill that shows [PulseWise](../../plugins/pulsewise/README.md)'s progress at the top of the Mac's screen. To install the
app you don't need this folder: PulseWise's own page says how. The same licence as the tools ([LICENSE](../../LICENSE)).

`mac/MAP.md` says which file holds what.

## Building a release (on a Mac)

The Command Line Tools are enough. In `mac/`:

1. **Tests:** `Tests/run.sh` (about 45 s). Every one must pass. A build error shows here first.
2. **Build:** `./build.sh`, then quit any running copy of PulseWise Live.
3. **On the screen**, with 5, 8 and 14 made-up chats. The pointer moves by itself for about 10 seconds each time, so say so first.
   - `python3 Tests/make_chats.py /tmp/pill-chats 14` in the background (an empty folder for each number)
   - `"build/PulseWise Live.app/Contents/MacOS/PulseWiseLive" --chats /tmp/pill-chats --check --menu-bar`, then the same with `--corner` and
     `--notch 200x32`. No line may say BAD.
4. **By hand**, with 14 chats (`./run.sh /tmp/pill-chats`):
   - Open the list, press its arrow to tuck it away, move off, push the pointer all the way up and click: the list opens. Ten times out of ten.
   - Tucked away, the tab looks as before: flush with the screen's edge, no gap and no line above it.
   - With the menu bar and the Dock both set to hide: a zoomed window leaves the pill where it is; a game or VLC filling the screen in a window of its
     own sends it to the corner.
   - After sleep and wake, and after a display is unplugged and plugged in again, the pill is back in its place.
5. **Release:** `./build.sh --release` puts the zip and its sha256 in `Releases/` here. Commit those two files.

If a check fails, fix it, run `python3 make_map.py` when a file's opening lines or length changed, and start again from step 1.

### New in 0.9.7 (not built yet: the finished app in `Releases/` is still 0.9.4)

- The menu always has PulseWise Go: its code, or "Get PulseWise Go…" with the line to send to Claude. Its code page opens in a window of the app's own
  (`PhoneWindow.swift`), also when PulseWise Go is opened from Applications. By hand: that window with a press on the code, asked for twice, in dark and light.

### Since the 0.9.4 in `Releases/`

- The menu has "Open PulseWise Go" with its code, where [PulseWise Go](../pulsewise-go/README.md) is installed (`PhoneMenu.swift`), the version and "by Zoke".
  Built and used on one Mac on 2026-12-28; the finished app in `Releases/` is from before it.

### New in 0.9.4

Built and checked on a Mac on 2026-12-26 (138 of 138 tests, and the checks on the screen). Not tried yet: sleep and wake, and a display unplugged.

- The window and the tab reach 4 points past the top of the screen (`PillPanel.over`, `PillFace.over`, `NotchShape.up`), so a click on the
  very top line lands inside them. Before, with 8 chats or more, such a click never reached the window after the list was tucked away.
- With the menu bar and the Dock hidden, a window covering the screen counts as full screen only for a game or a video player
  (`FullScreen.isGameOrPlayer`).
