# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The Android app's file, which finds its computer by itself. As a phone fetches it, the computer's link goes into it, in the block that
holds its signatures: they don't cover other entries there, so the app installs and updates as it is. That link is a key: a file with one is
made anew for each phone that has the key already, and is never written down. The phone's browser and the app share a word, by which the
computer knows that the two are on one phone.
Needs: nothing. Gives: with_link, link_in, Apps (note, may_fetch, here, clear), WORD."""
import json
import os
import re
import struct
import threading
import time

WORD = re.compile(r"[0-9a-f]{32}\Z")
MAGIC, OURS, PADDING = b"APK Sig Block 42", 0x50574C4B, 0x42726577
PATIENCE = 24 * 3600   # how long a phone may take from the page to the file
MOST = 20


def _block(apk):
    """(Where the block with the signatures begins, where it ends, where the end of the file's own list says so, its entries.)"""
    end = apk.rfind(b"PK\x05\x06")
    stop = struct.unpack_from("<I", apk, end + 16)[0] if end >= 0 else 0
    if stop < 32 or apk[stop - 16:stop] != MAGIC:
        raise ValueError("no signatures")
    start = stop - 8 - struct.unpack_from("<Q", apk, stop - 24)[0]
    entries, at = [], start + 8
    while at < stop - 24:
        size, name = struct.unpack_from("<QI", apk, at)
        entries.append((name, apk[at + 12:at + 8 + size]))
        at += 8 + size
    return start, stop, end + 16, entries


def with_link(apk, link):
    """The same app, with this link in it."""
    start, stop, says, entries = _block(apk)
    entry = lambda name, what: struct.pack("<QI", len(what) + 4, name) + what
    body = b"".join(entry(n, w) for n, w in entries if n not in (OURS, PADDING)) + entry(OURS, link.encode("ascii"))
    # (Android's tools keep the block a whole number of 4096 bytes.)
    body += entry(PADDING, bytes(-(len(body) + 12 + 32) % 4096))
    size = struct.pack("<Q", len(body) + 24)
    block = size + body + size + MAGIC
    out = bytearray(apk[:start] + block + apk[stop:])
    struct.pack_into("<I", out, says - stop + start + len(block), start + len(block))
    return bytes(out)


def link_in(apk):
    """The link in it, or ""."""
    return next((what.decode("ascii") for name, what in _block(apk)[3] if name == OURS), "")


class Apps:
    """The phones that fetch the app, or have it, each by its word."""
    def __init__(self, folder):
        self._path, self._lock = os.path.join(folder, "apps.json"), threading.Lock()
        try:
            with open(self._path, encoding="utf-8") as f:
                kept = json.load(f)
            self._all = {w: (float(at), is_here is True) for w, (at, is_here) in kept.items() if WORD.match(w)}
        except (OSError, ValueError, TypeError, AttributeError):
            self._all = {}

    def note(self, word, is_here, now=None):
        """A phone's page is about to offer the app, or the app itself was opened there. Says whether that is a word."""
        if not isinstance(word, str) or not WORD.match(word):
            return False
        with self._lock:
            was = self._all.pop(word, (0, False))
            self._all[word] = (time.time() if now is None else now, is_here or was[1])
            while len(self._all) > MOST:
                del self._all[next(iter(self._all))]
            self._save()
        return True

    def may_fetch(self, word, now=None):
        with self._lock:
            return word in self._all and (time.time() if now is None else now) - self._all[word][0] < PATIENCE

    def here(self):
        """The words of the phones that have the app."""
        with self._lock:
            return [w for w, (_, is_here) in self._all.items() if is_here]

    def clear(self):
        with self._lock:
            self._all = {}
            self._save()

    def _save(self):
        try:
            os.makedirs(os.path.dirname(self._path), exist_ok=True)
            with open(self._path + ".tmp", "w", encoding="utf-8") as f:
                json.dump(self._all, f)
            os.replace(self._path + ".tmp", self._path)
        except OSError:
            pass   # the page offers the app once more after a restart
