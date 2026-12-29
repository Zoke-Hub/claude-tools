# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Sets PulseWise Go up for away from home, one step after the other, and back: Tailscale on this computer, the person's sign-in,
their yes to Funnel, and the switch. Each page the person has to see is opened for them; the code page shows how far it is, in the words of page/away-steps.json.
Needs: computer.py, settings.py, door.py. Gives: Away (state, start, home, follow_name, follow_tailscale)."""
import functools
import json
import os
import re
import shutil
import subprocess
import threading
import time
import urllib.request
import webbrowser

from . import computer

LINK = re.compile(r"https://login\.tailscale\.com/\S+")
WINGET = ["install", "--id", "Tailscale.Tailscale", "--exact", "--silent", "--accept-source-agreements", "--accept-package-agreements"]
PATIENCE = 30 * 60   # how long a step waits for the person


@functools.lru_cache(maxsize=None)
def lines():
    """What the person does at each step, for this kind of computer."""
    with open(os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "page", "away-steps.json"), encoding="utf-8") as f:
        return json.load(f)["windows" if computer.IS_WINDOWS else "mac"]


class Failed(Exception):
    """In words for the person."""


class Away:
    def __init__(self, settings, door):
        self._settings, self._door, self._lock = settings, door, threading.Lock()
        self._step, self._link, self._words, self._is_busy = "", "", "", False
        if settings:
            settings.on_name, door.on_move = self.follow_name, self.follow_tailscale

    def state(self):
        """step: off, install, permit (Tailscale is here but doesn't answer yet), signin, allow, open, on or failed; link: the page the
        person has to see; words: what went wrong; lines: what the person does at each."""
        step = self._step if self._is_busy or self._step == "failed" else "on" if self._settings.public else "off"
        return {"step": step, "link": self._link if self._is_busy else "", "words": self._words, "lines": lines(),
                "address": self._settings.public, "wish": self._wish(), "hasPhone": self._door.has_phone(), "waits": self._waits()}

    def _waits(self):
        """What has to happen before a phone can follow it to a new address, in words; "" when nothing does."""
        if not self._door.has_phone():
            return ""
        behind = [c["name"] for c in self._settings.others if (c.get("v") or 1) < 2]
        if behind:
            return "Update PulseWise Go on %s first, or your phone loses it when this address changes." % " and ".join(behind)
        return "" if self._settings.can_follow else "Open PulseWise Go on your phone once first, so it can follow."

    def _wish(self):
        """The name it should have in Tailscale, or "" while it has that. (Tailscale adds a number where another computer has it.)"""
        name, now = computer.plain(self._settings.name), self._settings.public.partition(".")[0]
        return name if now and name and not re.fullmatch(re.escape(name) + r"(-\d+)?", now) else ""

    def follow_name(self, is_sure=False):
        """The computer's name in Tailscale becomes the one the person gave it. That is its address too: a phone with the page
        from there follows it while the app is open there, so then it only happens when the person says so."""
        with self._lock:
            if self._is_busy or not self._wish() or self._waits() or not is_sure and self._door.has_phone():
                return
            self._is_busy, self._step, self._link, self._words = True, "rename", "", ""
        threading.Thread(target=self._go, args=(self._rename,), daemon=True).start()

    def follow_tailscale(self):
        """It was given another name in Tailscale itself: its address there has to work, too."""
        with self._lock:
            if self._is_busy or not self._settings.public:
                return
            self._is_busy, self._step, self._link, self._words = True, "rename", "", ""
        threading.Thread(target=self._go, args=(self._move,), daemon=True).start()

    def start(self):
        with self._lock:
            if self._is_busy or self._settings.public:
                return
            self._is_busy, self._step, self._link, self._words = True, "install", "", ""
        threading.Thread(target=self._go, args=(self._run,), daemon=True).start()

    def home(self):
        """Back to the home Wi-Fi only. Tailscale itself stays."""
        with self._lock:
            if self._is_busy:
                return
        tool = computer.tailscale()
        if tool and self._settings.public:
            self._call([tool, "funnel", "--https=443", "off"])
        self._door.close()
        if self._settings.tailscale.get("aside"):
            computer.back_at_sign_in(os.path.dirname(self._settings.path))
            self._settings.note_tailscale(aside=0)
        self._step = ""

    # ---- the steps ----

    def _run(self):
        tool = computer.tailscale() or self._install()
        self._sign_in(tool)
        # (One that had a name in Tailscale before keeps it, unless the person named this computer here.)
        if self._settings.is_named:
            self._name(tool)
        self._allow(tool)
        self._open(tool)

    def _rename(self):
        tool = computer.tailscale()
        if not tool:
            return
        self._call([tool, "funnel", "--https=443", "off"])
        is_named = self._name(tool)
        self._move()
        if not is_named:
            self._words = "Tailscale kept the old name. Is it renamed by hand on Tailscale's website?"

    def _move(self):
        """To the address Tailscale says it has now. (A phone's open line lasts through this, and tells it the new address.)"""
        tool = computer.tailscale()
        self._door.close(is_for_good=False)
        self._allow(tool)
        self._open(tool)

    def _name(self, tool):
        """Gives it the person's name in Tailscale. Whether it has that now."""
        name, was = computer.plain(self._settings.name), computer.public_name(tool)
        if not name or re.fullmatch(re.escape(name) + r"(-\d+)?", was.partition(".")[0]):
            return True
        return self._call([tool, "set", "--hostname=" + name]).returncode == 0 and bool(self._wait(lambda: computer.public_name(tool) not in ("", was), "", 60))

    def _go(self, steps):
        try:
            steps()
            self._step = ""
        except Failed as e:
            self._step, self._words = "failed", str(e)
        except Exception as e:
            self._step, self._words = "failed", "Something went wrong: %s" % e
        finally:
            self._is_busy = False

    def _show(self, link):
        self._link = link
        webbrowser.open(link)

    def _install(self):
        winget = computer.IS_WINDOWS and shutil.which("winget")
        if winget:
            done = self._call([winget] + WINGET)
            tool = computer.tailscale()
            if tool:
                self._settings.note_tailscale(isOurs=True)
                return tool
            raise Failed("Tailscale wasn't installed. When Windows asks for permission, press Yes; its window can be behind the others." if done.returncode else "Windows says it installed Tailscale, but it isn't there.")
        self._show("https://tailscale.com/download/" + ("windows" if computer.IS_WINDOWS else "mac"))
        return self._wait(computer.tailscale, "Tailscale isn't on this computer yet. Install it, then press Set it up again.")

    @staticmethod
    def _open_it():
        if not computer.IS_WINDOWS:
            subprocess.run(["/usr/bin/open", "-a", "Tailscale"], capture_output=True)   # (with its window: there is something to allow)
        elif not computer.tailscale_app():
            computer.open_tailscale()

    def _sign_in(self, tool):
        self._step, self._link = "permit", ""
        if not computer.tailnet_state(tool):
            self._open_it()
        # (A new one on a Mac has to be opened, allowed and signed in by the person first, which takes minutes.)
        state = self._wait(lambda: computer.tailnet_state(tool), "Tailscale isn't ready yet. Open it, allow what it asks for and sign in. Then try again.")
        self._step = "signin"
        if state != "Running":
            self._talk([tool, "up"] + (["--hostname=" + (computer.plain(self._settings.name) or "computer")] if state == "NeedsLogin" else []), "You weren't signed in to Tailscale.")

    def _allow(self, tool):
        self._step, self._link = "allow", ""
        to = "http://127.0.0.1:%d" % (self._settings.port + 1)
        try:
            taken = [h["Proxy"] for name, site in (json.loads(self._call([tool, "serve", "status", "--json"]).stdout).get("Web") or {}).items()
                     if name.endswith(":443") for h in site.get("Handlers", {}).values() if h.get("Proxy") != to]
        except (ValueError, KeyError, AttributeError):
            taken = []
        if taken:
            raise Failed("Tailscale on this computer already shows something else on the internet, so PulseWise Go left it alone.")
        self._talk([tool, "funnel", "--bg", "--https=443", to], "Tailscale didn't allow it. On its page, press Enable Funnel.")

    def _open(self, tool):
        self._step, self._link = "open", ""
        name = computer.public_name(tool)
        if not name:
            raise Failed("Tailscale isn't signed in on this computer.")
        self._door.open(name)

        def answers():
            try:
                with urllib.request.urlopen("https://%s/" % name, timeout=10, context=computer.trust()) as a:
                    return a.status == 200
            except OSError:
                return False
        # (The first answer takes a while: its certificate is made then. It can go on by itself, so this is no failure.)
        self._wait(answers, "", 90)

    # ---- how ----

    def _wait(self, is_so, sorry, seconds=PATIENCE):
        end = time.monotonic() + seconds
        while time.monotonic() < end:
            so = is_so()
            if so:
                return so
            time.sleep(1)
        if sorry:
            raise Failed(sorry)

    @staticmethod
    def _call(command):
        return computer.call(command)

    def _talk(self, command, sorry):
        """Runs what may ask the person to open a page: it is opened for them, and this goes on when they are done there."""
        talk = subprocess.Popen(command, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, encoding="utf-8", errors="replace", creationflags=computer.QUIET, env=computer.as_command())
        late = threading.Timer(PATIENCE, talk.kill)
        late.daemon = True
        late.start()
        for line in talk.stdout:
            link = LINK.search(line)
            if link and link.group() != self._link:
                self._show(link.group())
        late.cancel()
        if talk.wait():
            raise Failed(sorry)
