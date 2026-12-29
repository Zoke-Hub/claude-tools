# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What the phones are sent: whole snapshots of the chats, made once for all of them, and whether PulseWise Live is on. While it is
off, or no phone looks or waits for a notification, no chat file is read.
Needs: chats.py, app.py; push.py's Notifier where phones asked for notifications. Gives: Feed (start, stop, turn_on, nudge, answer, saw, look_again, look_now, cut, listen, is_on, phones)."""
import json
import os
import threading
import time

from . import VERSION
from .app import Apps
from .chats import now_ms

# A phone gets the whole picture this often even when nothing changed, so it can tell a quiet computer from a lost one.
SIGN_OF_LIFE = 5
MOST_PHONES = 20


class Feed:
    def __init__(self, chats, settings, live_is_running=lambda: False, start_live=lambda: False, every=1.0):
        self._chats, self._settings, self._live, self._start_live, self._every = chats, settings, live_is_running, start_live, every
        self._cond = threading.Condition()
        self._now, self._shape, self._turn = [], None, 0
        self.is_on, self.page = False, ""   # (server.py says which version of the page it serves)
        self._ended, self._has_begun, self.phones, self.notifier, self.kind = False, False, 0, None, "pc"   # (kind: computer.py's)
        self.on_live = lambda is_live: None   # (beside.py's: Tailscale comes and goes with it)
        self.apps = Apps(os.path.dirname(settings.path))

    def start(self):
        self._follow_live()
        self._has_begun = True
        self.on_live(self.is_on)
        threading.Thread(target=self._run, daemon=True).start()

    def stop(self):
        with self._cond:
            self._ended = True
            self._cond.notify_all()

    def turn_on(self):
        """Starts PulseWise Live and waits until it runs. Says whether it does."""
        if not self._live() and self._start_live():
            for _ in range(40):
                if self._live():
                    break
                time.sleep(0.1)
        self._follow_live()
        return self.is_on

    def nudge(self, which):
        with self._cond:
            return self.is_on and self._chats.nudge(which)

    def answer(self, which, asked):
        with self._cond:
            return self.is_on and self._chats.answer(which, asked)

    def saw(self, ids):
        with self._cond:
            self._chats.saw(ids)

    def look_now(self):
        with self._cond:
            self._look()

    def cut(self):
        """The key changed: every phone that used the old one is let go, and hears nothing more."""
        if self.notifier:
            self.notifier.phones.clear()
        self.apps.clear()
        self.look_again()

    def look_again(self):
        """The key changed, or a phone left: every one that waits checks whether it may stay."""
        with self._cond:
            self._cond.notify_all()

    def _follow_live(self):
        """On while PulseWise Live runs, and only then."""
        is_live = self._live()
        with self._cond:
            if is_live == self.is_on:
                return
            self.is_on = is_live
            self._look()
        if self._has_begun:
            self.on_live(is_live)

    def _run(self):
        looked = time.monotonic()
        while not self._ended:
            with self._cond:
                self._cond.wait(self._every if self.phones and self.is_on else 2)
                notifier = self.notifier   # (it comes and goes with the door for away)
                is_watched = notifier is not None and notifier.wants()
                if self.phones or is_watched:
                    self._look()
                now = list(self._now) if self.is_on else None
            if notifier:
                notifier.see(now if is_watched else None)
            if time.monotonic() - looked >= 2:
                looked = time.monotonic()
                self._follow_live()

    def _look(self):
        """Reads the chats and wakes the phones when something they show changed. (Called with the lock held.)"""
        found = self._chats.read() if self.is_on else []
        if found is None:
            return
        # The ready time moves a little with every save: a change of some seconds is none the page can show.
        shape = (self.is_on, self._settings.name, json.dumps([dict(c, ends=c["ends"] and round(c["ends"] / 15000)) for c in found]))
        if shape != self._shape:
            self._now, self._shape, self._turn = found, shape, self._turn + 1
            self._cond.notify_all()

    def _snapshot(self):
        # Which phones have the Android app, and which of those get their notifications there (2).
        loud = self.notifier.phones.app_words() if self.notifier else ()
        return {"apps": {w: 2 if w in loud else 1 for w in self.apps.here()}, "v": 1, "version": VERSION, "name": self._settings.name, "kind": self.kind, "at": int(now_ms()), "on": self.is_on, "page": self.page, "chats": self._now}

    def listen(self, key, has_left=lambda: False):
        """Snapshots for one phone, as they come, for as long as its key holds and it stays. The last one says when it was cut off."""
        with self._cond:
            if self.phones >= MOST_PHONES:
                return
            self.phones += 1
            self._look()
            self._cond.notify_all()   # (the reader sleeps longer while nobody looks)
        try:
            turn = None
            while True:
                with self._cond:
                    if turn == self._turn:
                        self._cond.wait_for(lambda: self._ended or has_left() or key != self._settings.key or turn != self._turn, SIGN_OF_LIFE)
                    if self._ended or has_left():
                        return
                    is_cut = key != self._settings.key
                    turn, news = self._turn, {"v": 1, "cut": True} if is_cut else self._snapshot()
                yield news
                if is_cut:
                    return
        finally:
            with self._cond:
                self.phones -= 1
