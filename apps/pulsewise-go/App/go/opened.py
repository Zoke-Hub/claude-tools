# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""When a chat was last opened on this computer, or put away, from the Claude app's own records. It only reads.
Gives: Opened (of)."""
import glob
import os
import re
import sys
import time

HOST = re.compile(r"local_[A-Za-z0-9-]{1,64}\Z")


def record_folders():
    """The folders with the Claude app's record of each chat, one for each account that was signed in here."""
    if sys.platform == "darwin":
        homes = [os.path.expanduser("~/Library/Application Support/Claude")]
    else:
        local, roaming = os.environ.get("LOCALAPPDATA", ""), os.environ.get("APPDATA", "")
        homes = [os.path.join(local, "Claude"), os.path.join(roaming, "Claude")] + glob.glob(os.path.join(local, "Claude-Data", "*"))
        # The app from the Store keeps them in its own copy of these folders.
        for side in ("Local", "Roaming"):
            cache = os.path.join(local, "Packages", "*Claude*", "LocalCache", side)
            homes += glob.glob(os.path.join(cache, "Claude")) + glob.glob(os.path.join(cache, "Claude-Data", "*"))
    return [f for h in homes for f in glob.glob(os.path.join(h, "claude-code-sessions", "*", "*"))]


class Opened:
    def __init__(self, folders=record_folders):
        self._find = folders
        self._folders, self._found_at = [], None
        self._read = {}            # file -> (its time, when it was opened, whether it is archived)

    def of(self, host):
        """(When the person last opened that chat, or None when nobody can say; whether it was put away.)"""
        if not host or not HOST.match(host):
            return None, False
        if self._found_at is None or time.monotonic() - self._found_at > 30:
            self._folders, self._found_at = self._find(), time.monotonic()
        records = [r for r in (self._record(os.path.join(f, host + ".json")) for f in self._folders) if r]
        if not records:
            return None, False
        # A chat can have a record under each account: the newest time counts, and it is away when all of them say so.
        return max(r[1] for r in records), all(r[2] for r in records)

    def _record(self, path):
        try:
            stamp = os.stat(path).st_mtime_ns
            old = self._read.get(path)
            if old and old[0] == stamp:
                return old
            with open(path, encoding="utf-8", errors="replace") as f:
                text = f.read()
        except OSError:
            self._read.pop(path, None)
            return None
        m = re.search(r'"lastFocusedAt"\s*:\s*([0-9]+)', text)
        self._read[path] = (stamp, float(m.group(1)) if m else 0, re.search(r'"isArchived"\s*:\s*true', text) is not None)
        return self._read[path]
