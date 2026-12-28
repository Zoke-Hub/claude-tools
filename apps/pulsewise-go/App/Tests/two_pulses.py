# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Two made-up pulses at once, to try PulseWise Go on a real phone:  python Tests/two_pulses.py
They pass 20, 50, 75 and 90%; one waits for the person on the way; both finish. They leave by themselves (Ctrl+C: at once)."""
import json, os, time

CHATS = os.path.expanduser("~/.claude/progress/chats")
START = 20        # seconds to lock the phone
STEP = 12         # seconds between two steps
STAY = 180        # seconds the finished ones stay, to be opened from their notification
# (Each: its beats, which of them is done first, second and so on, and how far it is at each step.)
PULSES = {
    "Coffee explainer": (["Script", "Voice", "Drawings", "Sound"], [0, 1, 2, 3], [12, 22, 35, 52, 64, 77, 85, 92, 97, 100]),
    "Garden website": (["Plan", "Pages", "Pictures", "Go live"], [2, 0, 3, 1], [5, 12, 23, 38, "needs", "needs", 63, 78, 93, 100]),
}


def chat(name, beats, order, now, began):
    pct = 60 if now == "needs" else now
    share, segs = 100 / len(beats), []
    for i, b in enumerate(beats):
        turn = order.index(i)
        fill = min(1, max(0, (pct - turn * share) / share))
        segs.append({"name": b, "fill": round(fill, 3), "state": "done" if fill == 1 else "running" if fill else "pending", "weight": 1, "began": began, "ended": began + turn if fill == 1 else None})
    at, is_done = int(time.time() * 1000), pct == 100
    here = next((i for i, s in enumerate(segs) if s["state"] == "running"), len(beats) - 1)
    return {"session": "test-" + name.split()[0].lower(), "host": "", "project": "", "title": name, "busy": not is_done, "pct": pct,
            "left": None if is_done or now == "needs" else int((100 - pct) * 6000), "line": "" if is_done else "%d. %s" % (here + 1, beats[here]),
            "needsInput": now == "needs", "isStopped": False, "finishedAt": at if is_done else None, "focusedAt": at, "canNudge": False, "segs": segs, "updated": at}


def write(d):
    path = os.path.join(CHATS, d["session"] + ".json")
    with open(path + ".half", "w", encoding="utf-8") as f:
        json.dump(d, f)
    os.replace(path + ".half", path)
    return path


def main():
    began, paths = int(time.time() * 1000) - 15 * 60000, set()     # (begun long ago: small pulses send no progress)
    steps = max(len(at) for *_, at in PULSES.values())
    try:
        for i in range(steps):
            for name, (beats, order, at) in PULSES.items():
                paths.add(write(chat(name, beats, order, at[i], began)))
            print("%d/%d  %s" % (i + 1, steps, "   ".join("%s: %s" % (n, "needs you" if at[i] == "needs" else "%d%%" % at[i]) for n, (*_, at) in PULSES.items())), flush=True)
            if not i:
                print("Lock the phone now: it goes on in %d seconds." % START, flush=True)
            time.sleep(STEP if i else START)
        print("Both are done. They leave in %d minutes." % (STAY // 60), flush=True)
        time.sleep(STAY)
    except KeyboardInterrupt:
        pass
    finally:
        for p in paths:
            if os.path.exists(p):
                os.remove(p)
        print("Gone.")


if __name__ == "__main__":
    main()
