# PulseWise Live · code map

Built by `make_map.py` from each file's opening lines; don't edit by hand. Swift builds all files together, so there is no load order.
After any change: `Tests/run.sh`, then `./build.sh` and `./run.sh`.

| File | Lines | Holds | Needs | Gives |
|---|---|---|---|---|
| Chats.swift | 224 | Reads PulseWise's own per-chat files (~/.claude/progress/chats/<session>.json) and says which chats to show, in order. It changes none of them: a Nudge is a note of its own, in the folder beside them. | ClaudeApp (InView.swift), FullScreen (FullScreen.swift). | ChatStore (the chats, once a second; the one in view, at once; nudge) and Chat, with its words. |
| Check.swift | 104 | For checking the pill on the real screen: `--check` hovers it, presses all over each row and every button, tucks it, draws the tab out, opens it again and leaves, says what happened, then quits. The pointer moves for about 10 seconds; presses go only to the pill's own window. Use it with a folder of test chats (`--chats`) and a place (`--menu-bar`, `--corner`, `--notch` or `--island`): without one there are two pills. The tests that leave the screen alone are in Tests/. | PillPanel (Panel.swift), PillLayout (PillView.swift). | Check, and one printed line for each thing it tries. |
| ClaudeRun.swift | 65 | Coming and going with the Claude app: closes PulseWise Live once Claude was quit, and keeps it closed after the person's own Quit until Claude has been restarted, though PulseWise starts it as a pulse starts. | nothing outside itself. | ClaudeRun (started, hasEnded) and Comeback (isWelcome, quit). |
| FullScreen.swift | 142 | What the main screen is like: what its camera hides, its Spaces, and whether something is full screen on it (an app in macOS full screen, or a window covering the whole screen: a game, some video players). No permission is needed. | nothing outside itself. | Camera, Spaces, FullScreen. |
| InView.swift | 105 | Which chat the person is looking at in the Claude app, and when they last opened each one. The app's log says at once which chat it shows; its record of each chat holds the time, a few seconds late. This only reads them. | nothing outside itself. | ClaudeApp (look, inView, openedAt, isPutAway). |
| Panel.swift | 381 | The window a pill lives in, and the pointer on it: always on top, never takes the keyboard. It keeps one size, see-through around the pill (clicks there reach whatever is underneath), so the pill can grow and shrink without the window moving. | ChatStore (Chats.swift), PillFace and PillLayout (PillView.swift), Camera, Spaces and FullScreen (FullScreen.swift). | PillPanel, one for the desktops and one for the full-screen Spaces. |
| PhoneMenu.swift | 129 | PulseWise Go's part of the menu: the code that shows the chats on a phone. PulseWise Go is a program of its own, and its helper on this computer makes the code; where it isn't installed, the menu says how to get it. | PhoneWindow. | PhoneMenu (add, openPage, startHelper). |
| PhoneWindow.swift | 109 | PulseWise Go's code page in a window of the app's own, so no browser opens for it. There is one window: asked for again, it comes to the front. What leads away from the page (Tailscale's sign-in above all, which Google refuses inside an app) opens in the browser. | nothing. | PhoneWindow (show, isUp, isInside). |
| PillLayout.swift | 160 | Every size and place in the pill, its list and its tab, worked out from the text itself, so the window and the drawing always agree. | Chat, with the figure it shows (Chats.swift, PillView.swift). | PillLayout, Spot (where the pill lives) and PillMode. |
| PillView.swift | 435 | The pill, the list it opens into and the tab it tucks into, drawn as one shape: the list grows out of the pill in one piece, in step with it. Colours are PulseWise's own (its dark set). | Chat (Chats.swift), PillLayout, Spot and PillMode (PillLayout.swift), openChat's Check (Check.swift). | PillFace (all of it at any moment). |
| main.swift | 120 | PulseWise Live, by Zoke: PulseWise's progress as a live pill at the top of the Mac's screen. This file starts it, closes it when the Claude app is quit, and holds its menu (the menu bar icon, or a right-click on the pill). | every other file. | the app itself. |
| Tests/main.swift | 544 | The tests: reading the chat files, finished chats, the chat in view, presses, margins, the screen's edge, moves, the two pills together, coming and going with the Claude app, and the phone's code: its entry in the menu and its window. | every file of the app but main.swift (run.sh builds them with this one). | one line per test, and the exit code. |

## To change X, open Y

- which chats show, their order, when a finished one goes, Nudge's notes: Chats.swift
- which chat counts as the one being looked at, and when each was opened: InView.swift
- a size, a margin, a place; which parts the pill has: PillLayout.swift
- how it moves between pill, list and tab: PillFace in PillView.swift (`list`, `pill`, `headline`)
- hover, tucking away, when it comes and goes: Panel.swift
- the notch and the island, desktops and full-screen Spaces: FullScreen.swift
- closing with the Claude app, coming back after a Quit: ClaudeRun.swift
- a menu item: main.swift
- the code for a phone, in the menu: PhoneMenu.swift
- the window with the code page: PhoneWindow.swift
- the version, the zip: Resources/Info.plist, build.sh --release
