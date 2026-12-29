# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The small web server on the computer: the phone's page, the live feed for whoever has the key, and the code page, which opens
on this computer only. It has two doors: one for the home network, and one for its address from anywhere (Tailscale brings those
requests to this computer), which knows nothing of the code page. That one also lets the person's other computers in (around.py),
and pages that a phone has from one of those.
Needs: app.py, feed.py, settings.py, computer.py, qr.py, crypt.py, push.py. Gives: serve and serve_outside (servers ready to run)."""
import hashlib
import hmac
import http.server
import itertools
import json
import os
import select
import threading
import urllib.parse

from . import VERSION, app, computer, crypt, qr

PAGE = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "page")
TYPES = {".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json", ".apk": "application/vnd.android.package-archive"}
FOR_PHONES = {"/": "index.html"}
FOR_PHONES.update({"/" + n: n for n in ("style.css", "link.js", "pieces.js", "computers.js", "draw.js", "all.js", "detail.js", "ask.js", "settings.js", "notify.js", "slide.js", "theme.js", "picture.js", "app.js", "main.js", "worker.js", "icon-180.png", "icon-192.png", "icon-512.png", "icon-done.png", "icon-needs.png", "badge-96.png", "icon.svg")})
APP = "pulsewise-go.apk"   # the Android app, where it is beside the page (Android/tools/build.ps1 makes it)
FOR_HERE = {"/code": "code.html", "/code.js": "code.js", "/code.css": "code.css"}
SAFE = {
    "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; manifest-src 'self'; worker-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
}
LOOPS = {"127.0.0.1", "localhost"}


class Handler(http.server.BaseHTTPRequestHandler):
    server_version, sys_version = "PulseWiseGo", ""
    timeout = 10   # a phone that went away doesn't hold its place

    def log_message(self, *_):
        pass   # nothing about who asked for what is written down

    # What the door for away does differently: which other computers' pages may ask here, and what a phone is told besides the chats.
    def _friends(self):
        return ()

    def _more(self):
        return {}

    def _own_origin(self):
        return "http://" + self.headers.get("Host", "")

    def _friend(self):
        """Another of the person's computers whose page asks, or None."""
        origin = self.headers.get("Origin")
        return origin if origin and origin in self._friends() else None

    def _say_safe(self):
        for name, value in self._safe().items():
            self.send_header(name, value)
        if self._friend():
            for name, value in (("Access-Control-Allow-Origin", self._friend()), ("Vary", "Origin")):
                self.send_header(name, value)

    def _safe(self):
        return SAFE

    def _answer(self, code, body=b"", kind="application/json", **more):
        self.send_response(code)
        self._say_safe()
        for name, value in more.items():
            self.send_header(name.replace("_", "-"), value)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        if self.command != "HEAD":
            self.wfile.write(body)

    def _file(self, name):
        try:
            with open(os.path.join(PAGE, name), "rb") as f:
                body = f.read()
        except OSError:
            return self._answer(404)
        # The page's worker is another one with each version of the page: a phone looks at every start whether it changed, and then
        # fetches it with all it keeps, whatever the page itself made of the news.
        if name == "worker.js":
            body += b"\n// " + self.server.feed.page.encode("ascii")
        self._answer(200, body, TYPES[os.path.splitext(name)[1]])

    def _is_named_right(self):
        """From the home network, asked for by one of this computer's own names (not another website's, pointed here)."""
        name = self.headers.get("Host", "").rsplit(":", 1)[0].lower().rstrip(".")
        return computer.is_home(self.client_address[0]) and name in computer.own_hosts() | {self.connection.getsockname()[0]}

    def _is_ours(self):
        """Named right, and not asked for by another website."""
        if not self._is_named_right():
            return False
        return bool(self._friend()) or self.headers.get("Origin") in (None, self._own_origin()) and self.headers.get("Sec-Fetch-Site", "none") in ("none", "same-origin")

    def _is_here(self):
        """Asked for on this computer itself."""
        name = self.headers.get("Host", "").rsplit(":", 1)[0].lower()
        return self.client_address[0] == "127.0.0.1" and name in LOOPS

    def _has(self, header, key):
        return hmac.compare_digest(self.headers.get(header, "").encode("utf-8"), key.encode("utf-8"))

    def do_GET(self):
        path = self.path.split("?", 1)[0]
        if not self._is_ours() and not ((path in FOR_PHONES or path == "/" + APP) and self._is_followed()):
            return self._answer(403)
        if path in FOR_PHONES:
            return self._file(FOR_PHONES[path])
        if path == "/" + APP:
            return self._app()
        if path == "/app.webmanifest":
            return self._manifest()
        if path == "/push/key" and self._has("X-Key", self.server.settings.key):
            return self._answer(200, json.dumps({"key": crypt.b64(crypt.public(self.server.settings.push_key))}).encode("ascii"))
        if path == "/live":
            return self._live() if self.command == "GET" and self._has("X-Key", self.server.settings.key) else self._answer(403)
        if path == "/mine":
            return self._mine()
        if self._is_here():
            if path in FOR_HERE:
                return self._file(FOR_HERE[path])
            if path == "/code/state" and self._has("X-Here", self.server.settings.admin):
                return self._state()
        self._answer(404)

    do_HEAD = do_GET

    def do_OPTIONS(self):
        """A phone's browser asks first whether the page of another computer may."""
        if not (self._is_ours() and self._friend()):
            return self._answer(403)
        self.send_response(204)
        self._say_safe()
        for name, value in (("Access-Control-Allow-Headers", "X-Key"), ("Access-Control-Allow-Methods", "GET, POST"), ("Access-Control-Max-Age", "600"), ("Content-Length", "0")):
            self.send_header(name, value)
        self.end_headers()

    def _mine(self):
        self._answer(404)

    def _is_followed(self):
        """The page itself, opened from a link elsewhere (a camera app, a message): it holds nothing private."""
        return self._is_named_right() and self.headers.get("Origin") is None and self.headers.get("Sec-Fetch-Mode", "navigate") == "navigate"

    def do_POST(self):
        path, server = self.path.split("?", 1)[0], self.server
        if not self._is_ours():
            return self._answer(403)
        # What a phone can do: start PulseWise Live, press Nudge, answer what Claude asks, ask for notifications, say what it showed, and name this computer.
        if path == "/on" and self._has("X-Key", server.settings.key):
            return self._answer(200 if server.feed.turn_on() else 503, b"{}")
        if path.startswith("/nudge/") and self._has("X-Key", server.settings.key):
            return self._answer(200 if server.feed.nudge(path[len("/nudge/"):]) else 409, b"{}")
        if path.startswith("/answer/") and self._has("X-Key", server.settings.key):
            return self._answer(200 if server.feed.answer(path[len("/answer/"):], self._asked(4096) or {}) else 409, b"{}")
        if path in ("/push/on", "/push/off", "/push/here") and self._has("X-Key", server.settings.key):
            return self._push(path[len("/push/"):])
        if path == "/seen" and self._has("X-Key", server.settings.key):
            ids = (self._asked(4096) or {}).get("ids")
            server.feed.saw([i for i in ids if isinstance(i, str)] if isinstance(ids, list) else [])
            return self._answer(200, b"{}")
        if path == "/app" and self._has("X-Key", server.settings.key):
            asked = self._asked(1024) or {}
            return self._answer(200 if server.feed.apps.note(asked.get("word"), asked.get("isHere") is True) else 400, b"{}")
        if path == "/name" and self._has("X-Key", server.settings.key):
            return self._answer(200 if self._name() else 400, b"{}")
        if self._is_here() and self._has("X-Here", server.settings.admin):
            if path == "/code/name":
                return self._state() if self._name() else self._answer(400)
            if path in ("/code/away", "/code/home") and server.away:
                server.away.start() if path == "/code/away" else server.away.home()
                return self._state()
            if path == "/code/address" and server.away:
                server.away.follow_name(is_sure=True)
                return self._state()
            if path in ("/code/keep-tailscale/on", "/code/keep-tailscale/off"):
                server.settings.keep_tailscale(path.endswith("/on"))
                server.feed.on_live(server.feed.is_on)   # (beside.py does at once what follows from it)
                return self._state()
            if path == "/code/on":
                return self._state() if server.feed.turn_on() else self._answer(503)
            if path == "/code/new":
                server.settings.new_key()
                server.feed.cut()
                return self._state()
            if path == "/code/quit":
                self._answer(200, b"{}")
                server.feed.stop()
                return server.quit()
        self._answer(403)

    def _asked(self, most):
        """What was sent along, or None."""
        try:
            size = int(self.headers.get("Content-Length", 0))
            asked = json.loads(self.rfile.read(size)) if 0 < size <= most else None
            return asked if isinstance(asked, dict) else None
        except (ValueError, RecursionError):
            return None

    def _app(self):
        """The Android app, with the link to this computer in it: only for a phone whose page, which has the key, just said its word."""
        word, s = urllib.parse.parse_qs(self.path.partition("?")[2]).get("w", [""])[0], self.server.settings
        if not s.public or not self.server.feed.apps.may_fetch(word):
            return self._answer(404)
        try:
            with open(os.path.join(PAGE, APP), "rb") as f:
                body = app.with_link(f.read(), link_of(s) + "&w=" + word)
        except (OSError, ValueError):
            return self._answer(404)
        self._answer(200, body, TYPES[".apk"], Content_Disposition='attachment; filename="PulseWise-Go.apk"')

    def _name(self):
        name = (self._asked(1024) or {}).get("name")
        if not isinstance(name, str):
            return False
        self.server.settings.set_name(name)
        self.server.feed.look_now()
        return True

    def _push(self, what):
        """A phone turns its notifications on (and says which), or off, or says whether the app is open there."""
        asked, notifier = self._asked(4096), self.server.feed.notifier
        if not notifier or not asked or not isinstance(asked.get("link"), str):
            return self._answer(400, b"{}")
        if what == "here":
            return self._answer(200 if notifier.phones.here(asked["link"], asked.get("open") is True) else 404, b"{}")
        if what == "off":
            notifier.phones.remove(asked["link"])
        elif not notifier.phones.add(asked):
            return self._answer(400, b"{}")
        first = {True: notifier.hello, "preview": notifier.preview}.get(asked.get("hello") if isinstance(asked.get("hello"), (bool, str)) else None)
        phone = next((p for p in notifier.phones.all() if p["link"] == asked["link"]), None)
        if what == "on" and first and not (phone and first(phone)):
            return self._answer(502, b"{}")
        self._answer(200, b"{}")

    def _manifest(self):
        """What makes the page an app on the Home Screen. It starts with the key only for a phone that has it already."""
        given = urllib.parse.parse_qs(self.path.partition("?")[2]).get("k", [""])[0]
        has_key = hmac.compare_digest(given.encode("utf-8"), self.server.settings.key.encode("utf-8"))
        self._answer(200, json.dumps({
            "id": "/", "name": "PulseWise Go", "short_name": "PulseWise Go", "start_url": "/#" + given if has_key else "/", "scope": "/", "display": "standalone",
            "background_color": "#000000", "theme_color": "#000000",
            "icons": [{"src": "/icon-192.png", "sizes": "192x192", "type": "image/png"}, {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
                      {"src": "/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]}).encode("utf-8"), TYPES[".webmanifest"])

    def _state(self):
        """For the code page and PulseWise Live's menu. The code is for anywhere where that is set up; "?home" asks for the home
        network's, and "?name" puts this computer's name in that."""
        s, port = self.server.settings, self.server.server_address[1]
        asked = urllib.parse.parse_qs(self.path.partition("?")[2], keep_blank_values=True)
        is_anywhere = bool(s.public) and "home" not in asked and "name" not in asked
        link = link_of(s) if is_anywhere else "http://%s:%d/#%s" % (computer.local_name() if "name" in asked else computer.address(), port, s.key)
        self._answer(200, json.dumps({
            "version": VERSION, "name": s.name, "on": self.server.feed.is_on, "phones": self.server.feed.phones,
            "link": link, "qr": qr.rows(link), "canBeAnywhere": bool(s.public), "isAnywhere": is_anywhere,
            "away": self.server.away.state() if self.server.away else None,
            "words": "Scan it with your phone's camera.\n" + ("It works away from home too." if is_anywhere else "The phone has to be on this Wi-Fi.")}).encode("utf-8"))

    def _live(self):
        self.send_response(200)
        self._say_safe()
        self.send_header("Content-Type", "application/x-ndjson")
        self.send_header("Connection", "close")
        self.end_headers()
        self.close_connection = True
        left = threading.Event()
        threading.Thread(target=self._watch, args=(left,), daemon=True).start()
        news = self.server.feed.listen(self.headers["X-Key"], left.is_set)
        try:
            # (Some phones hold back the first kilobyte of a stream: spaces fill it.)
            for snapshot, fill in zip(news, itertools.chain([1024], itertools.repeat(0))):
                snapshot = snapshot if snapshot.get("cut") else dict(snapshot, **self._more())
                self.wfile.write(json.dumps(snapshot).encode("utf-8") + b" " * fill + b"\n")
        except OSError:
            pass   # the phone went away
        finally:
            left.set()
            news.close()

    def _watch(self, left):
        """A phone sends nothing more after its question: anything to read means it closed the page."""
        try:
            while not left.is_set():
                if select.select([self.connection], [], [], 2)[0]:
                    left.set()
        except (OSError, ValueError):
            left.set()   # closed on this side
        self.server.feed.look_again()


class Outside(Handler):
    """Asked for from anywhere, by this computer's name on the internet. Nothing here says what is only for this computer."""
    def _is_named_right(self):
        return self.client_address[0] == "127.0.0.1" and self.headers.get("Host", "").lower() == self.server.settings.public

    def _own_origin(self):
        return "https://" + self.server.settings.public

    def _is_here(self):
        return False

    def _live(self):
        if not self._friend():
            self.server.settings.note_phone(self.path.endswith("?follows"))
        super()._live()

    def _friends(self):
        # (Also from where they, and this one, were before: a phone keeps the page from there.)
        s = self.server.settings
        return [c["address"] for c in s.others] + ["https://" + w for w in itertools.chain(s.was, *(c.get("was", []) for c in s.others))]

    def _more(self):
        """Where a phone that may see this computer finds the person's others."""
        return {**_app(), "address": self._own_origin(), "others": [{k: c[k] for k in ("address", "name", "key")} for c in self.server.settings.others]}

    def _safe(self):
        # (The page also talks to those, all in the person's own part of Tailscale.)
        return dict(SAFE, **{"Content-Security-Policy": SAFE["Content-Security-Policy"].replace("connect-src 'self'", "connect-src 'self' https://*." + self.server.settings.public.partition(".")[2])})

    def _mine(self):
        """For the same person's other computers: Tailscale says who asks, and never of a request from the internet."""
        around, login = self.server.around, self.headers.get("Tailscale-User-Login")
        if not (around and login and login == around.login) or self.headers.get("Tailscale-Funnel-Request"):
            return self._answer(404)
        self._answer(200, json.dumps(around.mine()).encode("utf-8"))


class Server(http.server.ThreadingHTTPServer):
    daemon_threads = True
    # How many may wait at the door at once. An app that opens or updates asks for twenty things together, and over the usual 5 they were
    # refused: a press "didn't work", and a newer page never came in.
    request_queue_size = 128
    # (On Windows "reuse" would let a second copy take the same port.)
    allow_reuse_address = not computer.IS_WINDOWS

    def __init__(self, where, settings, feed, handler=Handler, most=None, around=None):
        self.around, self.away = around, None   # (away.py's, at the door at home)
        self.settings, self.feed, self._room = settings, feed, threading.BoundedSemaphore(most) if most else None
        super().__init__(where, handler)

    def process_request(self, request, client_address):
        # (A stranger can't fill this computer with open requests: over the limit they are hung up on.)
        if self._room and not self._room.acquire(blocking=False):
            return self.shutdown_request(request)
        super().process_request(request, client_address)

    def process_request_thread(self, request, client_address):
        try:
            super().process_request_thread(request, client_address)
        finally:
            if self._room:
                self._room.release()

    def server_bind(self):
        # (The standard one looks up the computer's full name here, which can take seconds.)
        http.server.socketserver.TCPServer.server_bind(self)
        self.server_name, self.server_port = self.server_address[:2]

    def handle_error(self, request, client_address):
        pass   # a phone that hung up half way

    def quit(self):
        threading.Thread(target=self.shutdown, daemon=True).start()


def _app():
    """The Android app that lies beside the page, by its version."""
    try:
        with open(os.path.join(PAGE, APP.replace(".apk", ".version")), encoding="ascii") as f:
            return {"app": f.read(20).strip()} if os.path.exists(os.path.join(PAGE, APP)) else {}
    except (OSError, ValueError):
        return {}


def _version():
    """Which page this is: another one after an update, so that open phones load it anew."""
    all_ = hashlib.sha256()
    for name in sorted(FOR_PHONES.values()):
        with open(os.path.join(PAGE, name), "rb") as f:
            all_.update(f.read())
    return all_.hexdigest()[:12]


def link_of(settings, chat="", page=""):
    """The page's address from anywhere, with a chat open; `page` is where a phone has it, which can be another of the person's computers."""
    return "%s%s%s" % (page or "https://%s/#%s" % (settings.public, settings.key), "&chat=" + chat if chat else "", "&on=" + settings.public if page else "")


def serve_outside(settings, feed, port=None, around=None):
    """The door for the address from anywhere: only Tailscale, on this computer, reaches it."""
    return Server(("127.0.0.1", settings.port + 1 if port is None else port), settings, feed, Outside, 80, around)


def serve(settings, feed, where=""):
    feed.page = _version()
    return Server((where, settings.port), settings, feed)
