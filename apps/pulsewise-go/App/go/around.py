# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The person's other computers with PulseWise Go: Tailscale knows which are signed in to the same account, and says so of every
request that comes through it (it takes that mark off a stranger's). Each asks the others what a phone needs to look at them too.
Needs: computer.py, settings.py. Gives: Around (start, stop, look, login, mine)."""
import http.client
import json
import re
import socket
import threading

from . import computer

EVERY = 30
# What another computer says about itself, and what it has to look like.
SHAPES = {"key": r"[A-Za-z0-9_-]{32,64}", "push": r"[0-9a-f]{64}"}


class _At(http.client.HTTPSConnection):
    """To that computer itself inside the person's own network, never by way of the internet, where nobody is told who asks."""
    def __init__(self, name, ip):
        super().__init__(name, timeout=5, context=computer.trust())
        self._ip = ip

    def connect(self):
        self.sock = self._context.wrap_socket(socket.create_connection((self._ip, self.port), self.timeout), server_hostname=self.host)


def ask(name, ip):
    """What the computer says about itself; False when it has no PulseWise Go for this person, None when it doesn't answer."""
    link = _At(name, ip)
    try:
        link.request("GET", "/mine")
        answer = link.getresponse()
        said = json.loads(answer.read(4096)) if answer.status == 200 else False
    except (OSError, http.client.HTTPException):
        return None
    except ValueError:
        return False
    finally:
        link.close()
    fits = isinstance(said, dict) and all(isinstance(said.get(k), str) and re.fullmatch(shape, said[k]) for k, shape in SHAPES.items())
    return said if fits and isinstance(said.get("name"), str) and isinstance(said.get("since"), int) else False


def _former(was, name):
    """The addresses it had before, all in the same person's network."""
    return [w for w in was[:5] if isinstance(w, str) and re.fullmatch(r"[a-z0-9-]+" + re.escape(name[name.find("."):]), w)] if isinstance(was, list) else []


class Around:
    def __init__(self, settings, cut=lambda: None, net=computer.tailnet, ask=ask):
        self._settings, self._cut, self._net, self._ask, self._ended = settings, cut, net, ask, threading.Event()
        self.on_move = lambda: None   # (away.py's: this computer was given another name in Tailscale itself)
        self.login = ""   # who is signed in to Tailscale here

    def start(self):
        self._ended.clear()
        threading.Thread(target=self._run, daemon=True).start()

    def stop(self):
        self._ended.set()

    def _run(self):
        while not self._ended.is_set():
            try:
                self.look()
            except Exception:   # an odd answer never ends the looking
                pass
            self._ended.wait(EVERY)

    def mine(self):
        """What this computer tells the others."""
        s = self._settings
        return {"v": 2, "name": s.name, "key": s.key, "push": "%064x" % s.push_key, "since": s.since, "was": s.was}

    def look(self):
        """Asks each of the person's computers. One that is asleep stays known; one that left the account, or PulseWise Go, doesn't."""
        net, s = self._net(), self._settings
        if not net or not net["login"]:
            return
        self.login = net["login"]
        if s.public and net.get("name") and net["name"] != s.public and net["name"].partition(".")[2] == s.public.partition(".")[2]:
            self.on_move()
        known, found = {c["address"]: c for c in s.others}, []
        for name, ip, is_online in net["others"]:
            address = "https://" + name
            said = self._ask(name, ip) if is_online else None
            if said:
                # A new code was made there: it has to cut off old phones here too, before this one hands on the new key.
                if said["since"] > s.made:
                    s.new_key(said["since"])
                    self._cut()
                found.append({"address": address, "name": said["name"][:40], "key": said["key"], "push": said["push"], "v": said.get("v"), "was": _former(said.get("was"), name)})
            elif said is None and address in known:
                found.append(known[address])
        if found != s.others:
            s.set_others(found)
