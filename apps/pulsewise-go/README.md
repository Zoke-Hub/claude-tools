# PulseWise Go

[PulseWise](../../plugins/pulsewise/README.md)'s progress on your phone: which chats are working, how far each one is, and which one needs you.

<img alt="PulseWise Go on a phone. Left: the list of chats, one that needs you, two that work with their bars and time left, one that is done. Middle: one chat opened, with its beats and their parts. Right: two computers, with how many chats wait, work and are done on each" src="images/pulsewise-go.png" width="820">

- **On any phone:** it is a web page that your own computer shows. Scan its code once and add it to the Home Screen.
- **At home or away:** it works on your Wi-Fi as it is. Away from home, and for notifications, it goes through a free Tailscale account of your own.
- **Notifications:** when a chat needs you, when it is done, and, if you like, how far it is, with every beat as a small square, plain or in colour. On Android a live progress bar can stand on the lock screen.
- **More than one computer:** each has its own place in the list, and shows with a picture of what it is.
- **Answers:** open a chat that needs you and Claude's question stands below its beats, with the same options as on the computer: one press sends it. Where Claude asked in plain words, the reply it was suggested is there with Send. A plan's approval and permission questions are answered on the computer.
- **Any size:** one column on a phone, two on a tablet held upright, and on its side the list with one chat beside it.
- Besides that the phone can press Nudge (for one chat, or for all of a computer's), turn PulseWise Live on, and name a computer.

<img alt="The settings of PulseWise Go, in dark and in light: notifications, the live progress bar, which notifications come, the beats shown plain or in colour, and three looks for the list" src="images/pulsewise-go-settings.png" width="551">

## What it needs

- PulseWise and [PulseWise Live](../../plugins/pulsewise/README.md#pulsewise-live-optional), as it works while PulseWise Live runs.
- Windows 10 or 11, or a Mac, with Python 3.9 or newer (nothing else to install).
- A phone with a current browser. Notifications on an iPhone need iOS 16.4 or newer and the page on the Home Screen.

## Install

Send Claude, on the computer:

```
Install PulseWise Go from https://github.com/Zoke-Hub/claude-tools: read apps/pulsewise-go/README.md and follow its steps for Claude.
```

Then open **PulseWise Go** from the Start menu (on a Mac: Applications in your home folder) and scan the code with your phone's camera. The code
is in PulseWise Live's menu too: on Windows from version 0.9.5, on a Mac from 0.9.7. Windows asks once whether Python may use the network: allow private networks only.

**Away from home, and for notifications:** press "Set it up" on the page with the code. It goes through Tailscale's install, your sign-in and switching it on,
and opens each page it needs. Then scan the new code once more. From then on Tailscale opens and closes with PulseWise Live, which closes when you quit
Claude: until Claude works again, a phone away from home can't reach that computer. A Tailscale you opened yourself stays open. To have it open from the sign-in on and
in any case, as you use it for other things too: `pulsewise_go.py keep-tailscale on` (`off` undoes it).

**The Android app (optional):** on an Android phone the page offers it. It shows the live bar with every beat, and each pulse as a notification of its own. It
comes from your computer, not from the Play Store, so Android asks whether to allow it. Install it and press Open: it knows your computer already. Your
computer puts its code into the file your phone gets, so don't pass that file on.

**Updating:** send the same message again. Your code, phones and names stay.

**Taking it away:** ask Claude to run `pulsewise_go.py uninstall`.

## What to know about privacy

- **The code is the key.** Whoever has it can see your chats' titles, their steps and what Claude is doing now, press Nudge, and answer Claude's questions with one of the options Claude gives. Don't share a picture of it.
  "Make a new code" cuts off every phone that used the old one.
- **On your Wi-Fi** it runs over plain http, so somebody already on the same network could in theory listen in.
- **From anywhere** it is encrypted all the way to your computer. The address itself (`your-computer.your-network.ts.net`) becomes public, as every web
  certificate is listed, so pick a computer name you don't mind being seen. Without the key the page shows no chats.
- **Notifications** go from your computer through Apple's, Google's, Mozilla's or Microsoft's push service, sealed so that only your phone can read them.
- Nothing goes to Zoke or to any other server. What it keeps is in `~/.claude/pulsewise-go` on your computer.

## Steps for Claude

1. PulseWise has to be there: `pulsewise@zoke` in `~/.claude/plugins/installed_plugins.json`, or the folder `~/.claude/mods/pulsewise`. If it isn't, or is older
   than 28 December 2026 (its `hooks/chats.ts` has no `beatDetails`), install or update it first ([UPDATE.md](../../UPDATE.md)). PulseWise Live too, as
   PulseWise's README says; ask the person first, as it is a program of its own.
2. Get this repository: `git clone --depth 1 https://github.com/Zoke-Hub/claude-tools` into a temporary folder, or its zip where there is no git.
3. In `apps/pulsewise-go/App`, run `python3 pulsewise_go.py install` (on Windows `py -3 pulsewise_go.py install`). It copies itself to `~/.claude/pulsewise-go/app`,
   and starts. From then on PulseWise Live starts it (one older than 0.9.9 can't: then it starts at every sign-in). Run over an earlier copy, it updates that one.
   - On Windows, run it in the person's own terminal (the Terminal panel, or give them the line): the Claude app keeps what it puts in the Start menu to itself.
4. `python3 pulsewise_go.py code` opens the page with the code. Leave the scanning to the person. Never print or repeat the code's link or the
   keys in `~/.claude/pulsewise-go`.
5. Away from home: only when the person asks. Tell them the steps in `page/away-steps.json` (for a Mac or for Windows, in those words), then run
   `python3 pulsewise_go.py away`: it opens each page they need and goes on by itself. Signing in to Tailscale is theirs to do, never yours.

## What is where

- `App/`: the program (plain Python), the phone's page, and its tests: `python3 Tests/test_server.py`, `python3 Tests/test_crypt.py`,
  `node Tests/test_page.mjs` (needs Chrome or Edge).
- `Android/`: the Android app's code (plain Java, no libraries). `App/page/pulsewise-go.apk` is the finished one.

The same licence as the tools: [LICENSE](App/LICENSE). What it uses of others: [App/THIRD-PARTY.md](App/THIRD-PARTY.md).
PulseWise Go · by Zoke · Copyright 2026 Zoke.
