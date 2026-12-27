# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The door for away from home: opened and closed while PulseWise Go runs, with what belongs to it, the notifications and the
person's other computers.
Needs: server.py, push.py, around.py. Gives: Door (open, close, has_phone, on_move)."""
import os
import sys
import threading

from .around import Around
from .push import Notifier, Phones
from .server import link_of, serve_outside


class Door:
    def __init__(self, settings, feed):
        self._settings, self._feed, self._server = settings, feed, None
        self._around = Around(settings, feed.cut)
        self._around.on_move = lambda: self.on_move()
        self.on_move = lambda: None

    def open(self, name):
        if self._server:
            return
        s, feed = self._settings, self._feed
        old = s.public
        s.set_public(name)
        phones = Phones(os.path.dirname(s.path), s)
        if old and old != name:
            phones.stay_at("https://%s/#%s" % (old, s.key))
        feed.notifier = Notifier(phones, lambda chat, page: link_of(s, chat, page))
        try:
            self._server = serve_outside(s, feed, around=self._around)
        except OSError:
            print("Port %d is in use by another program: PulseWise Go works on the home Wi-Fi only." % (s.port + 1), file=sys.stderr)
            return
        threading.Thread(target=self._server.serve_forever, daemon=True).start()
        self._around.start()

    def has_phone(self):
        """Whether a phone has the page from this computer's address. (One of another computer's page finds a new address by itself.)"""
        notifier = self._feed.notifier
        return self._settings.has_phone or bool(notifier) and any(not p.get("page") for p in notifier.phones.all())

    def close(self, is_for_good=True):
        """For good, or only because PulseWise Go stops."""
        self._around.stop()
        if self._server:
            self._server.shutdown()
            self._server.server_close()
            self._server = None
        if is_for_good:
            self._feed.notifier = None
            self._settings.set_public("")
            self._settings.set_others([])
