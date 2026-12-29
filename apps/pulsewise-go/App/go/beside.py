# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Tailscale comes and goes with PulseWise Live, where it is set up for away from home: opened as Live starts, closed as Live closes. One that
the person opened by hand is left open, and so is one they switched off themself. As PulseWise Live brings both, neither this helper nor a
Tailscale that PulseWise Go installed has to open at the sign-in. Where the person wants to keep it (settings.py, keeps_tailscale), it opens
at the sign-in as well, and stays.
Needs: computer.py, settings.py. Gives: Beside (follow)."""
import os
import threading
import time

from . import computer

# The phones hear that PulseWise Live is off before the way to them closes; and a Live that is back at once needs nothing closed.
LAST_WORDS = 4
PATIENCE = 60   # how long Tailscale may take to answer once it is open


class Beside:
    def __init__(self, settings, last_words=LAST_WORDS, patience=PATIENCE):
        self._settings, self._last_words, self._patience = settings, last_words, patience
        self._wanted, self._change, self._lock = None, threading.Event(), threading.Lock()
        self._is_first = True
        threading.Thread(target=self._run, daemon=True).start()

    def follow(self, is_live):
        """Told each time PulseWise Live starts or closes, and once as the helper starts. The work is done beside it."""
        with self._lock:
            self._wanted = is_live
        self._change.set()

    def _run(self):
        while True:
            self._change.wait()
            self._change.clear()
            is_first, self._is_first = self._is_first, False
            is_live = self._wanted
            if not is_live and self._change.wait(self._last_words):
                continue
            for step in (self._open, self._leave_sign_in, self._at_sign_in) if is_live else (lambda: self._close(is_first), self._at_sign_in):
                try:
                    step()
                except (OSError, ValueError):
                    pass   # (what the system refuses now, Live's next start or end tries again; the other steps are done all the same)

    def _leave_sign_in(self):
        home, kept = os.path.dirname(self._settings.path), self._settings.tailscale
        if self._settings.is_at_sign_in and computer.live_starts_us():   # (PulseWise Live was updated after PulseWise Go)
            computer.leave_sign_in(os.path.join(home, "app", "pulsewise_go.py"))
            self._settings.note_sign_in(False)
        if self._settings.public and kept.get("isOurs") and not self._settings.keeps_tailscale:
            self._settings.note_tailscale(aside=computer.keep_from_sign_in(home, kept.get("aside")))

    def _at_sign_in(self):
        is_kept, kept = self._settings.keeps_tailscale, self._settings.tailscale
        if is_kept or kept.get("entry"):   # (only an entry noted here is taken away: another helper's, as a test's, is none of its business)
            is_there = computer.open_at_sign_in(os.path.dirname(self._settings.path), is_kept)
            self._settings.note_tailscale(entry=is_there, **({"aside": 0} if is_kept else {}))

    def _open(self):
        tool = computer.tailscale() if self._settings.public or self._settings.keeps_tailscale else None
        if not tool or computer.tailnet_state(tool) == "Running":
            return
        if not computer.tailscale_app():
            computer.open_tailscale()
            self._until(computer.tailscale_app)
            self._settings.note_tailscale(pid=computer.tailscale_app())
        # Off, though it is open: only what was switched off here is switched on again.
        if self._settings.tailscale.get("isDown") and self._until(lambda: computer.tailnet_state(tool)) == "Stopped":
            computer.call([tool, "up"])
        self._settings.note_tailscale(isDown=False)

    def _close(self, is_first):
        if self._settings.keeps_tailscale:
            return
        pid, kept = computer.tailscale_app(), self._settings.tailscale
        # One that PulseWise Go put on this computer and that opened by itself as the person signed in is there for the phones, too.
        # (Not as the helper starts: that is at the sign-in as well, when Live is still to come.)
        if not pid or pid != kept.get("pid") and (is_first or not kept.get("isOurs") or not computer.opened_by_itself(pid)):
            return
        computer.close_tailscale(pid)
        self._settings.note_tailscale(pid=0)
        # (Where its connection outlives its window, that is switched off by itself.)
        tool = computer.tailscale()
        if tool and self._until(lambda: computer.tailnet_state(tool) != "Running", 5) is None:
            self._settings.note_tailscale(isDown=True)
            computer.call([tool, "down"])

    def _until(self, is_so, seconds=None):
        """What it says once it says something; None when it never does, or Live has changed again."""
        end = time.monotonic() + (seconds or self._patience)
        while time.monotonic() < end and not self._change.is_set():
            so = is_so()
            if so:
                return so
            time.sleep(0.5)
        return None
