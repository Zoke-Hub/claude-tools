# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What every test of the server stands on: a computer with made-up chats on this computer's own address only, and a phone that looks.
Needs: madeup.py. Gives: case (notes a test), CASES, Setting, Phone, Sent, PHONE, APPLE, GOOGLE, MAC, AT, same, within."""
import contextlib
import hashlib
import http.client
import http.server
import io
import json
import os
import random
import socket
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import zipfile

sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__))), os.path.dirname(os.path.abspath(__file__))]
from go import app, computer, crypt, push, qr                             # noqa: E402
from go import server as server_file            # noqa: E402
from go.app import Apps                        # noqa: E402
from go.chats import Chats                     # noqa: E402
from go.feed import Feed                       # noqa: E402
from go.opened import Opened                   # noqa: E402
from go import around, away                    # noqa: E402
from go.door import Door                       # noqa: E402
from go.push import Notifier, Phones           # noqa: E402
from go.settings import Settings               # noqa: E402
import pulsewise_go                            # noqa: E402
import leftovers                               # noqa: E402
from madeup import Folder                      # noqa: E402

CASES = []


def case(f):
    CASES.append(f)
    return f


PHONE = {"key": crypt.b64(crypt.public(crypt.new_key())), "secret": crypt.b64(bytes(16)), "wants": {"needs": True, "done": True, "pct": True}}
MAC = {"v": 1, "name": "MacBook", "key": "m" * 32, "push": "%064x" % crypt.new_key(), "since": 0}
AT = "mac.test.ts.net"
APPLE, GOOGLE = "https://web.push.apple.com/abc", "https://fcm.googleapis.com/fcm/send/abc"


def pair():
    """Two ports side by side that nothing uses (home and away), away from those the system hands out: other tests run beside this one."""
    while True:
        port = random.randrange(20000, 40000)
        with contextlib.suppress(OSError), socket.socket() as a, socket.socket() as b:
            a.bind(("127.0.0.1", port))
            b.bind(("127.0.0.1", port + 1))
            return port


class Sent(Phones):
    """Phones whose messages are kept here instead of sent."""
    def __init__(self, settings):
        self.all_sent = []
        super().__init__(os.path.dirname(settings.path), settings)

    def send_to(self, phone, message, topic, is_quiet=False):
        self.all_sent.append((phone["link"], message, is_quiet))
        return True

    def words(self, link):
        """What that phone was told since the last look: each notification's title and text."""
        mine, self.all_sent = [m for to, m, _ in self.all_sent if to == link], [x for x in self.all_sent if x[0] != link]
        return [(m["notification"]["title"], m["notification"]["body"]) for m in mine if "notification" in m]


class Setting:
    """One made-up computer: its chats, and a server when asked."""
    def __enter__(self):
        self.root = leftovers.folder("test")
        self.made, self.live_runs, self.server, self.outside = Folder(self.root), False, None, None
        self.chats = Chats(self.made.chats, Opened(lambda: [self.made.records]), "salt", os.path.join(self.root, "seen.json"))
        return self

    def __exit__(self, *_):
        self.stop()
        leftovers.remove(self.root)

    def titles(self, **more):
        return [c["title"] for c in self.chats.read(**more)]

    def serve(self, is_on=True, port=0):
        self.settings = Settings(os.path.join(self.root, "home"))
        self.settings._kept["port"] = port
        self.live_runs, self.has_live = is_on, True
        self.feed = Feed(self.chats, self.settings, lambda: self.live_runs, self.start_live, every=0.2)
        self.server = server_file.serve(self.settings, self.feed, "127.0.0.1")
        self.port = self.server.server_address[1]
        threading.Thread(target=self.server.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()
        self.feed.start()
        return self

    def open_outside(self):
        """The door for the address from anywhere, as Tailscale reaches it."""
        self.settings.set_public("pc.test.ts.net")
        self.net, self.answers = {"login": "me@example.com", "others": []}, {}
        self.around = around.Around(self.settings, self.feed.cut, lambda: self.net, lambda name, ip: self.answers.get(name))
        self.sent = Sent(self.settings)
        self.feed.notifier = Notifier(self.sent, lambda chat, page: server_file.link_of(self.settings, chat, page), is_direct=True)
        self.outside = server_file.serve_outside(self.settings, self.feed, 0, self.around)
        self.port = self.outside.server_address[1]
        threading.Thread(target=self.outside.serve_forever, kwargs={"poll_interval": 0.05}, daemon=True).start()

    def start_live(self):
        """PulseWise Live takes a moment to come up, where there is one."""
        if self.has_live:
            threading.Timer(0.3, setattr, (self, "live_runs", True)).start()
        return self.has_live

    def stop(self):
        if self.server:
            self.feed.stop(); self.server.shutdown(); self.server.server_close(); self.server = None
        if self.outside:
            self.outside.shutdown(); self.outside.server_close(); self.outside = None

    def ask(self, path, how="GET", key=None, here=None, body=None, **headers):
        c = http.client.HTTPConnection("127.0.0.1", self.port, timeout=8)
        sent = {k.replace("_", "-"): v for k, v in headers.items()}
        if key is not None: sent["X-Key"] = key
        if here is not None: sent["X-Here"] = here
        c.request(how, path, body, headers=sent)
        a = c.getresponse()
        return a, c

    def status(self, *a, **k):
        answer, c = self.ask(*a, **k)
        body = b"" if answer.status == 200 and a[0] == "/live" else answer.read()
        c.close()
        return answer.status, body

    def phone(self, key=None):
        return Phone(self, key or self.settings.key)


class Phone:
    def __init__(self, setting, key):
        self.answer, self.link = setting.ask("/live", key=key)
        self.status = self.answer.status

    def next(self):
        line = self.answer.readline()
        return json.loads(line) if line.strip() else None

    def until(self, test, within=3):
        end = time.monotonic() + within
        while time.monotonic() < end:
            news = self.next()
            if news is None or test(news):
                return news
        raise AssertionError("not within %s s" % within)

    def close(self):
        self.answer.close(); self.link.close()


def same(a, b):
    assert a == b, "%r is not %r" % (a, b)





def within(seconds, is_so):
    for end in [time.monotonic() + seconds]:
        while time.monotonic() < end:
            if is_so(): return
            time.sleep(.05)
    raise AssertionError("not within %s s" % seconds)
