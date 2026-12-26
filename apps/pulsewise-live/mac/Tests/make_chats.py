#!/usr/bin/env python3
"""Made-up chats for trying the pill: writes N of them into a folder and keeps them fresh until stopped (Ctrl+C), as a chat
that stops writing for 2 minutes is taken as gone. Usage: python3 make_chats.py <folder> [how many, 14 if not given]"""
import json, pathlib, sys, time

folder, count = pathlib.Path(sys.argv[1]), int(sys.argv[2]) if len(sys.argv) > 2 else 14
folder.mkdir(parents=True, exist_ok=True)
start = time.time() * 1000
STEPS = [("Read the notes", 1.0, "done"), ("Make the changes", 0.4, "running"), ("Check the result", 0, "pending")]
while True:
    now = time.time() * 1000
    for i in range(1, count + 1):
        chat = {"session": f"s{i}", "host": f"local_{i}", "title": f"Test chat {i}", "busy": True, "pct": 5 + i * 5, "left": i * 60000,
                "needsInput": False, "isStopped": False, "canNudge": True, "focusedAt": start - i * 1000, "updated": now,
                "segs": [{"name": n, "fill": f, "state": s, "weight": 60000} for n, f, s in STEPS]}
        new = folder / f"s{i}.tmp"
        new.write_text(json.dumps(chat), encoding="utf-8")
        new.replace(folder / f"s{i}.json")
    time.sleep(20)
