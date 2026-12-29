# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What PulseWise Go keeps between runs: the key in the code, this computer's own key for its code page, the computer's name, the port,
its address from anywhere, the key that signs its notifications, and the person's other computers. One small file, readable by this person only.
Gives: Settings (key, made, since, admin, name, port, public, was, tailscale, note_tailscale, is_at_sign_in, note_sign_in, keeps_tailscale, has_said_keep, keep_tailscale, reread_keep, push_key, others, signers, is_named, has_phone, can_follow, note_phone, new_key, set_public, set_others, set_name, on_name), HOME (where it is kept)."""
import functools
import json
import os
import secrets
import threading
import time

from . import computer, crypt

HOME = os.path.expanduser("~/.claude/pulsewise-go")
PORT = 47610


@functools.lru_cache(maxsize=64)
def _public(key):
    return crypt.b64(crypt.public(key))


class Settings:
    def __init__(self, folder=HOME):
        self.path, self._lock = os.path.join(folder, "settings.json"), threading.Lock()
        self.on_name = lambda: None   # (away.py's: its name in Tailscale goes with it)
        try:
            with open(self.path, encoding="utf-8") as f:
                kept = json.load(f)
        except (OSError, ValueError):
            kept = {}
        self._kept = kept if isinstance(kept, dict) else {}
        before = dict(self._kept)
        for key in ("key", "admin"):
            if not (isinstance(self._kept.get(key), str) and len(self._kept[key]) >= 32):
                self._kept[key] = secrets.token_urlsafe(24)   # 192 random bits
        if not isinstance(self._kept.get("made"), int):
            self._kept["made"] = int(time.time() * 1000)
        for old in ("join", "hub"):
            self._kept.pop(old, None)
        if not isinstance(self._kept.get("port"), int):
            self._kept["port"] = PORT
        if not isinstance(self._kept.get("push"), str):
            self._kept["push"] = "%064x" % crypt.new_key()
        if self._kept != before:
            self._save()

    key = property(lambda self: self._kept["key"])
    admin = property(lambda self: self._kept["admin"])
    # When the key was made, and when somebody last pressed for a new one on any of the person's computers (0: never). In ms.
    made = property(lambda self: self._kept["made"])
    since = property(lambda self: self._kept.get("since", 0))
    # The person's other computers (around.py): address, name, key and push, the key that signs their notifications.
    others = property(lambda self: self._kept.get("others") or [])
    port = property(lambda self: self._kept["port"])
    push_key = property(lambda self: int(self._kept["push"], 16))
    # Its name on the internet ("pulse.yak-bebop.ts.net"), or "" while it only works at home.
    public = property(lambda self: self._kept.get("public") or "")

    # The addresses it had before, the latest first: a phone keeps the page from where it was scanned, and goes on asking from there.
    was = property(lambda self: self._kept.get("was") or [])

    # Tailscale here: the process PulseWise Go opened (pid), whether it switched the connection off (isDown), whether it installed it (isOurs), and
    # the version whose shortcut for the sign-in it put aside (aside), and whether an entry of its own opens it at the sign-in (entry).
    tailscale = property(lambda self: dict(self._kept.get("tailscale") or {}))

    def note_tailscale(self, **now):
        with self._lock:
            kept = dict(self.tailscale, **now)
            if kept != self.tailscale:
                self._kept["tailscale"] = kept
                self._save()

    # Whether Tailscale opens at the sign-in and stays open when PulseWise Live closes, for a computer that is reached through it for other things
    # as well. Off, unless `pulsewise_go.py keep-tailscale on` was run here; and whether anything was said about it here at all.
    keeps_tailscale = property(lambda self: self._kept.get("keepTailscale") is True)
    has_said_keep = property(lambda self: isinstance(self._kept.get("keepTailscale"), bool))

    def keep_tailscale(self, is_on):
        with self._lock:
            if is_on != self._kept.get("keepTailscale"):
                self._kept["keepTailscale"] = is_on
                self._save()

    def reread_keep(self):
        """What the command wrote down while this helper was starting and couldn't be asked yet."""
        try:
            with open(self.path, encoding="utf-8") as f:
                said = json.load(f).get("keepTailscale")
            if isinstance(said, bool):
                self._kept["keepTailscale"] = said
        except (OSError, ValueError, AttributeError):
            pass

    # Whether the system starts the helper at every sign-in, as PulseWise Live here is too old to start it.
    is_at_sign_in = property(lambda self: bool(self._kept.get("atSignIn")))

    def note_sign_in(self, is_so):
        with self._lock:
            if is_so != self.is_at_sign_in:
                self._kept["atSignIn"] = is_so
                self._save()

    # Whether the person gave it a name; whether a phone has the page from its address here; and whether that page finds a new address.
    is_named = property(lambda self: bool(str(self._kept.get("name") or "").strip()))
    has_phone = property(lambda self: bool(self._kept.get("phone")))
    can_follow = property(lambda self: self._kept.get("phone") == "follows")

    def note_phone(self, can_follow=False):
        now = "follows" if can_follow else True
        if self._kept.get("phone") != now:
            with self._lock:
                self._kept["phone"] = now
                self._save()

    def signers(self):
        """The keys a phone may have asked for notifications with, on any of the person's computers: public -> own."""
        return {_public(k): k for k in [self.push_key] + [int(c["push"], 16) for c in self.others]}

    @property
    def name(self):
        """The computer's name, as the phone shows it."""
        name = self._kept.get("name")
        return name if isinstance(name, str) and name.strip() else computer.own_name()

    def new_key(self, since=None):
        """A new code: made here now, or because one was made on another computer at `since`."""
        with self._lock:
            now = int(time.time() * 1000)
            # (Later than that by any clock, or two that differ would go on making new ones.)
            self._kept.update(key=secrets.token_urlsafe(24), since=since or now, made=max(now, (since or 0) + 1))
            self._kept.pop("phone", None)
            self._save()

    def set_others(self, others):
        with self._lock:
            self._kept["others"] = others
            self._save()

    def set_name(self, name):
        """What the person calls this computer; the system's own name again when it is empty."""
        with self._lock:
            self._kept["name"] = " ".join(name.split())[:40]
            self._save()
        self.on_name()

    def set_public(self, name):
        with self._lock:
            old = self.public
            if name and old and name != old:
                self._kept["was"] = [w for w in [old] + self.was if w != name][:5]
            elif name != old:
                self._kept.pop("phone", None)
                self._kept.pop("was", None)
            self._kept["public"] = name
            self._save()

    def _save(self):
        """Written whole or not at all."""
        os.makedirs(os.path.dirname(self.path), exist_ok=True)
        half = "%s.%d.tmp" % (self.path, os.getpid())
        with os.fdopen(os.open(half, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(self._kept, f, indent=1)
        computer.put(half, self.path)
