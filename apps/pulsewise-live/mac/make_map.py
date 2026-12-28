#!/usr/bin/env python3
"""Builds MAP.md from the opening comment of each Swift file (what it holds, Needs:, Gives:).
Run after changing a file's header: python3 make_map.py"""
import pathlib, re

here = pathlib.Path(__file__).parent
# "to change X, open Y": kept here by hand, the rest comes from the headers
CHANGE = [
    ("which chats show, their order, when a finished one goes, Nudge's notes", "Chats.swift"),
    ("which chat counts as the one being looked at, and when each was opened", "InView.swift"),
    ("a size, a margin, a place; which parts the pill has", "PillLayout.swift"),
    ("how it moves between pill, list and tab", "PillFace in PillView.swift (`list`, `pill`, `headline`)"),
    ("hover, tucking away, when it comes and goes", "Panel.swift"),
    ("the notch and the island, desktops and full-screen Spaces", "FullScreen.swift"),
    ("closing with the Claude app, coming back after a Quit", "ClaudeRun.swift"),
    ("a menu item", "main.swift"),
    ("the code for a phone, in the menu", "PhoneMenu.swift"),
    ("the window with the code page", "PhoneWindow.swift"),
    ("the version, the zip", "Resources/Info.plist, build.sh --release"),
]

rows = []
for f in sorted([*here.glob("Sources/PulseWiseLive/*.swift"), *here.glob("Tests/*.swift")], key=lambda f: f.as_posix()):   # the same order on Windows
    lines = f.read_text(encoding="utf-8").splitlines()
    head = " ".join(l[2:].strip() for l in lines[: next(i for i, l in enumerate(lines) if not l.startswith("//"))])
    holds, needs, gives = re.fullmatch(r"(.*?) Needs: (.*?) Gives: (.*)", head).groups()
    rows.append(f"| {f.relative_to(here).as_posix().replace('Sources/PulseWiseLive/', '')} | {len(lines)} | {holds} | {needs} | {gives} |")

out = ["# PulseWise Live · code map", "",
       "Built by `make_map.py` from each file's opening lines; don't edit by hand. Swift builds all files together, so there is no load order.",
       "After any change: `Tests/run.sh`, then `./build.sh` and `./run.sh`.", "",
       "| File | Lines | Holds | Needs | Gives |", "|---|---|---|---|---|", *rows,
       "", "## To change X, open Y", "", *[f"- {x}: {y}" for x, y in CHANGE], ""]
(here / "MAP.md").write_bytes("\n".join(out).encode())
print(f"MAP.md: {len(rows)} files")
