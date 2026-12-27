# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Made-up chats for the tests and the pictures: a folder like PulseWise's own, with nothing real in it.
Gives: Folder (chat, half, opened, remove), minutes, delete."""
import json
import os
import time


def minutes(m):
    return m * 60_000


def delete(path):
    """(Windows refuses while the program reads the file, which is over in a moment.)"""
    for left in range(40, -1, -1):
        try:
            return os.remove(path)
        except PermissionError:
            if not left:
                raise
            time.sleep(0.05)


class Folder:
    def __init__(self, root):
        self.root, self.chats, self.records = root, os.path.join(root, "chats"), os.path.join(root, "records")
        os.makedirs(self.chats); os.makedirs(self.records)
        self._tick, self.written = 0, set()

    def chat(self, name, title="A chat", busy=True, pct=40, left=10, needs=False, stopped=False, done_ago=None, updated_ago=0, opened_ago=30, segs=None, **more):
        """Writes a chat's file; times in minutes. A finished one was last opened `opened_ago` minutes ago."""
        now = time.time() * 1000
        d = {"v": 1, "session": "secret-session-" + name, "host": "local_" + name, "project": "D:/Secret folder", "title": title, "busy": busy, "pct": pct,
             "left": None if left is None else minutes(left), "line": "2. Second: the step now", "needsInput": needs, "isStopped": stopped, "canNudge": True,
             "finishedAt": None if done_ago is None else now - minutes(done_ago), "focusedAt": now - minutes(opened_ago), "updated": now - minutes(updated_ago),
             "segs": segs if segs is not None else [{"name": "First", "fill": 1, "state": "done", "weight": 30}, {"name": "Second", "fill": .3, "state": "running", "weight": 70}]}
        d.update(more)
        self._save(os.path.join(self.chats, name + ".json"), json.dumps(d))
        self.written.add(name + ".json")
        self.opened(name, opened_ago)

    def opened(self, name, ago, archived=False):
        self._save(os.path.join(self.records, "local_%s.json" % name), json.dumps({"lastFocusedAt": int(time.time() * 1000 - minutes(ago)), "isArchived": archived}))

    def half(self, name):
        path = os.path.join(self.chats, name + ".json")
        with open(path, encoding="utf-8") as f:
            text = f.read()
        self._save(path, text[:len(text) // 2])

    def remove(self, name):
        delete(os.path.join(self.chats, name + ".json"))

    def _save(self, path, text):
        with open(path, "w", encoding="utf-8") as f:
            f.write(text)
        # (Two saves within one tick of the disk's clock would look the same.)
        self._tick += 1
        t = time.time_ns() + self._tick * 1_000_000
        os.utime(path, ns=(t, t))
