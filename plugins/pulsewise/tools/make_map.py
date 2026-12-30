#!/usr/bin/env python3
# PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
# Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.
"""Builds MAP.md from the opening lines of each code file (Holds, Needs, Gives), and says what is off: a Needs line that
doesn't match the file's imports, a file over 800 lines, files that import each other in a ring.
Run after changing a file's header or imports: python tools/make_map.py"""
import pathlib
import re

here = pathlib.Path(__file__).resolve().parent.parent
LIMIT = 800
# "to change X, open Y" and the tests of a file without tests of its own name: kept here by hand, the rest comes from the headers
CHANGE = [
    ("a word, size or colour in the band's pictures", "band-pictures.ts (colours: `COLOR` in band-segments.ts)"),
    ("what a beat, a close-up or a track is made of", "band-segments.ts, band-tracks.ts"),
    ("the now line", "band-tracks.ts (`nowLine`)"),
    ("a button, a hover box, a click area, the credit lockup", "band-parts.tsx"),
    ("where things sit in the band, the folded band, the terminal's band", "band.tsx"),
    ("how full or how wide a beat is", "points.ts (`pointWeight`, `subFraction`), band-segments.ts (`pointFill`)"),
    ("the time left and its hover note", "list-timeleft.ts; for a job, work-times.ts"),
    ("how past estimates correct Claude's", "list-timelog.ts (`ratiosFrom`), list-counts.ts (`applyEstimate`)"),
    ("what a new, renamed or regrown list does", "list.ts (`applyPlan`)"),
    ("when a chat counts as waiting for the person", "points.ts (`needsPerson`)"),
    ("whether the app really draws the band, and the log of it", "band-shown.ts"),
    ("what is ticked when a turn ends", "list-turnend.ts (`wrapUp`)"),
    ("which point a job, agent or command joins", "points-match.ts; for a job file, work-jobs.ts too"),
    ("when a job counts as silent, stopped or gone", "work-alive.ts"),
    ("the taskbar flash, toasts, the list kept over a restart", "writer.ts"),
    ("the words Claude reads", "tell-tools.ts (once), tell-reminders.ts (between calls), tell-briefs.ts (agents)"),
    ("the small model's label or layout", "names.ts, list-layout.ts"),
    ("Nudge", "nudge.ts"),
    ("when PulseWise Live is started", "live.ts"),
    ("Other pulses", "chats.ts (which show), band-pictures.ts (how they look)"),
    ("what happens at a tool call", "toolcalls.ts; at any other event, register.tsx"),
    ("a kind of code or password to take out", "secrets.ts, and the same kinds in progress/progress_files.py"),
]
TESTS = {
    "band-opened.ts": "band", "band-parts.tsx": "band", "band-pictures.ts": "band, band-segments",
    "band-tracks.ts": "band, band-segments", "chat.ts": "chats", "model.ts": "all", "points.ts": "band-segments, list-counts",
    "poll.ts": "work-alive, work-jobs", "register.tsx": "all", "secrets.ts": "list-layout", "tell-briefs.ts": "agents",
    "tell-reminders.ts": "tell", "tell-tools.ts": "tell", "toolcalls.ts": "tell, list, agents", "work-tasks.ts": "work-alive, agents",
    "writer.ts": "work-alive, list", "work-alive.ts": "work-alive, stale, agents", "work-jobs.ts": "work-jobs, stale",
    "work-times.ts": "work-times", "list-turnend.ts": "list-turnend",
}

off = []
needs_of = {}


def head(f):
    """A file's (lines, holds, needs, gives), its Needs line checked against its imports."""
    text = f.read_text(encoding="utf-8")
    found = [re.search(rf"^// {part}: (.*)$", text, re.M) for part in ("Holds", "Needs", "Gives")]
    if not all(found):
        off.append(f"{f.name}: no Holds / Needs / Gives lines")
        return text.count("\n"), "", "", ""
    holds, needs, gives = (m.group(1) for m in found)
    used = {m.split("/")[-1] for m in re.findall(r"^import .* from '(\.{1,2}/[^']+)'$", text, re.M)} - {"types"}
    said = set() if needs.startswith("nothing") else {n.strip().split("/")[-1] for n in needs.rstrip(".").split(",")}
    if said != used:
        off.append(f"{f.name}: Needs says {sorted(said - used)} too many, {sorted(used - said)} missing")
    lines = text.count("\n")
    if lines > LIMIT:
        off.append(f"{f.name}: {lines} lines, over {LIMIT}")
    if f.parent.name == "hooks":
        needs_of[f.stem] = used
    return lines, holds, needs, gives


def ring(name, path=()):
    """The first ring of imports found from here, or None."""
    if name in path:
        return [*path[path.index(name):], name]
    for other in sorted(needs_of.get(name, ())):
        found = ring(other, (*path, name)) if len(path) < 40 else None
        if found:
            return found
    return None


out = ["# PulseWise · code map", "",
       "Built by `tools/make_map.py` from each file's opening lines; don't edit by hand. `hooks/register.tsx` is the module",
       "`hooks/hooks.json` names; it imports the rest, so there is no load order to keep. For a change, open the file named",
       "below and the files its Needs names.", "",
       "Rules of this code: a piece of state is changed only in the file that declares it (others read it, and change it",
       "through that file's functions); `$` is handed to another file only through a plain `function` (the mod loader reads no",
       "other), and each file declares the state atoms it reads.", "",
       "## To change…", "", "| what | open |", "| --- | --- |"]
out += [f"| {what} | {where} |" for what, where in CHANGE]
out += ["", "## Code (hooks/)", "", "| file | lines | holds | needs | gives | tests |", "| --- | --- | --- | --- | --- | --- |"]
tests = {f.name.split(".test.")[0] for f in here.glob("tests/*.test.tsx")}
for f in sorted(here.glob("hooks/*.ts*")):
    lines, holds, needs, gives = head(f)
    covered = TESTS.get(f.name) or (f.stem if f.stem in tests else "")
    if not covered:
        off.append(f"{f.name}: no tests named")
    out.append(f"| {f.name} | {lines} | {holds} | {needs} | {gives} | {covered} |")
out += ["", "## Tests (tests/, `python tools/run_tests.py`; `claude plugin test` on this folder runs them one after another)", "", "| file | lines | holds |", "| --- | --- | --- |"]
for f in sorted(here.glob("tests/*.ts*")):
    lines, holds, _, _ = head(f)
    out.append(f"| {f.name} | {lines} | {holds} |")
for name in needs_of:
    found = ring(name)
    if found:
        off.append("a ring of imports: " + " -> ".join(found))
        break

(here / "MAP.md").write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
print(f"MAP.md: {len(needs_of)} code files")
print("\n".join(off) or "all headers match, no ring, no file over the limit")
