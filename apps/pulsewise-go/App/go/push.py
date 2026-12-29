# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Notifications on the phones: which phones asked for them, when there is something to say, and the sending, straight from this
computer to the push services of Apple, Google, Mozilla and Microsoft. What is said is sealed for that one phone (crypt.py).
Needs: crypt.py, settings.py, computer.py. Gives: Phones (add, remove, clear, stay_at, here, open_state, send_to), Notifier (see, wants)."""
import hashlib
import json
import math
import os
import queue
import re
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request

from . import computer, crypt
from .app import WORD

MOST = 20
SERVICES = ("push.apple.com", "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com")
# pct: on an iPhone to hear how far a chat is, elsewhere the live bar that stands there; marks: to hear how far it is there, too.
WANTS = ("needs", "done", "pct", "marks")
# Where a phone can ask to hear how far a chat is, and the shortest one (in minutes, from its first beat to its end) that is no small pulse.
MARKS = (20, 50, 75, 90)
SMALL = 10
# What a phone that draws the pulses is sent of them (a message holds 4 KB).
MOST_PULSES, MOST_BEATS, ROOM = 4, 24, 2600
LINE = 30           # the letters an iPhone shows of a title
# A beat in a notification's words: done, running, not begun and stopped, in colour or plain, as this phone picked. The coloured ones are one size
# everywhere. Of the plain squares that depends on the phone's fonts, so the page measures there which of these are (page/notify.js has the same
# list); until it has said so, one that runs looks like one that has not begun. The second half asks for each as text (U+FE0E): an iPhone
# then takes all three from one font.
COLOUR = "\U0001F7E9\U0001F7E6\u2b1c\U0001F7E5"
PLAIN = tuple("\u25a0%s%s%s\u25a1%s" % (end, runs, end, end) for end in ("", "\ufe0e") for runs in "\u25a3\u25a6\u25a9\u25a4\u25a7\u25e7\u25e9\u25eb") + ("\u25a0\u25a1\u25a1",)
# A stopped one is crossed out, as on the page. It is not measured: on an iPhone it is a pixel smaller than the others, and no other square says it as well.
STOPPED = "\u22a0\ufe0e"
MOST_SQUARES = 18   # the beats that fit on a line of it
COLOURS = {"done": ("\U0001F7E2", "/icon-done.png"), "needs": ("\U0001F7E1", "/icon-needs.png")}   # a green and an amber dot, and the logo in these colours
# An open app says so every 8 s, and says goodbye when it is left. One that was closed without a word counts as closed after this many seconds.
OPEN_FOR = 20
# A state counts once it has lasted this many seconds: a chat that goes straight on says nothing.
SETTLE = 4
# The standing notification with the % (Android) moves on in steps of this many points, and not more often than this many seconds.
STEP, REST = 5, 20


# The page a phone has PulseWise Go on, with its key: another of the person's computers than this one, perhaps.
PAGE = re.compile(r"https://[a-z0-9.-]+\.ts\.net/#[A-Za-z0-9_-]{32,64}")


def is_service(link):
    """One of the push services, and nothing else: this computer calls no other address a phone gives it."""
    try:
        to = urllib.parse.urlsplit(link)
        host = (to.hostname or "").lower()
        return to.scheme == "https" and to.port in (None, 443) and not to.username and any(host == s or host.endswith("." + s) for s in SERVICES)
    except ValueError:
        return False


class Phones:
    def __init__(self, folder, settings, is_allowed=is_service):
        self._path, self._settings, self._is_allowed, self._lock = os.path.join(folder, "phones.json"), settings, is_allowed, threading.Lock()
        try:
            with open(self._path, encoding="utf-8") as f:
                kept = json.load(f)
        except (OSError, ValueError):
            kept = []
        self._open = {}   # link -> (is it open, when it last said so)
        self._all = {p["link"]: p for p in kept if isinstance(p, dict) and isinstance(p.get("link"), str)} if isinstance(kept, list) else {}

    def all(self):
        with self._lock:
            return list(self._all.values())

    def add(self, asked):
        """A phone turned notifications on, or changed which. Says whether what it sent makes sense."""
        try:
            link, key, secret, wants = asked["link"], asked["key"], asked["secret"], asked["wants"]
            if not self._is_allowed(link) or len(link) > 1500 or len(crypt.unb64(secret)) != 16:
                return False
            crypt._point(crypt.unb64(key))
            signer, page = asked.get("signer"), asked.get("page", "")
            if signer is not None and signer not in self._settings.signers() or page and not PAGE.fullmatch(page):
                return False
            word, is_app = asked.get("word") if isinstance(asked.get("word"), str) and WORD.match(asked["word"]) else "", asked.get("isApp") is True
            marks = wants.get("at", MARKS)
            wants = dict({w: wants.get(w) is True for w in WANTS}, by="beats" if wants.get("by") == "beats" else "pct", at=[m for m in MARKS if m in marks], notSmall=wants.get("notSmall") is not False, beats="colour" if wants.get("beats") == "colour" else "plain", plain=wants.get("plain") if wants.get("plain") in PLAIN else PLAIN[-1])
        except (KeyError, TypeError, ValueError, AttributeError):
            return False
        with self._lock:
            if link not in self._all and len(self._all) >= MOST:
                return False
            # One phone gets each pulse once: from the app where that is, else from its browser.
            same_phone = [p for p in self._all.values() if word and p.get("word") == word and p.get("isApp") != is_app]
            if same_phone and not is_app:
                return False
            for p in same_phone:
                del self._all[p["link"]]
            # (Only Apple's phones can't change a notification quietly.)
            self._all[link] = {"link": link, "key": key, "secret": secret, "wants": wants, "signer": signer, "page": page, "word": word, "isApp": is_app, "isApple": (urllib.parse.urlsplit(link).hostname or "").endswith("push.apple.com")}
            self._save()
        return True

    def app_words(self):
        """The words of the phones whose app gets the notifications."""
        return {p["word"] for p in self.all() if p.get("isApp") and p.get("word")}

    def here(self, link, is_open, now=None):
        """The app on that phone was opened, is still open, or was left. Says whether the phone is known."""
        with self._lock:
            if link not in self._all:
                return False
            self._open[link] = (is_open, time.time() if now is None else now)
            return True

    def open_state(self, link, now):
        """(Is the app open there, when it was last heard from.)"""
        with self._lock:
            is_open, at = self._open.get(link, (False, 0))
            return is_open and now - at < OPEN_FOR, at

    def remove(self, link):
        with self._lock:
            self._open.pop(link, None)
            if self._all.pop(link, None):
                self._save()

    def stay_at(self, page):
        """This computer has a new address: the phones with the page from here still have it from the old one."""
        with self._lock:
            for phone in self._all.values():
                phone["page"] = phone.get("page") or page
            self._save()

    def clear(self):
        """A new code was made: the phones that used the old one hear nothing more."""
        with self._lock:
            self._all = {}
            self._save()

    def send_to(self, phone, message, topic, is_quiet=False):
        """Says whether the push service took it. A phone that no longer listens is forgotten."""
        to = urllib.parse.urlsplit(phone["link"])
        body = crypt.seal(json.dumps(message, ensure_ascii=False).encode("utf-8"), crypt.unb64(phone["key"]), crypt.unb64(phone["secret"]))
        request = urllib.request.Request(phone["link"], data=body, method="POST", headers={
            "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", "TTL": "300" if is_quiet else "14400",
            "Urgency": "normal" if is_quiet else "high", # (Apple takes only a topic that is whole base64: any other length than this one's 32 letters can be refused.)
            "Topic": crypt.b64(hashlib.sha256(topic.encode("utf-8")).digest()[:24]),
            # (A phone takes messages only from the key it asked with, which another of the person's computers may have.)
            "Authorization": crypt.vapid(self._settings.signers().get(phone.get("signer")) or self._settings.push_key, "%s://%s" % (to.scheme, to.netloc), "https://" + (self._settings.public or "example.com"))})
        try:
            try:
                return self._post(request)
            except urllib.error.URLError as e:
                if not isinstance(e.reason, ssl.SSLCertVerificationError) or not computer.learn_certificates(to.hostname):
                    raise
                return self._post(request)
        except urllib.error.HTTPError as e:
            if e.code in (404, 410):
                self.remove(phone["link"])
            return False
        except OSError:
            return False

    @staticmethod
    def _post(request):
        with urllib.request.urlopen(request, timeout=12, context=computer.trust()) as answer:
            return answer.status < 300

    @property
    def settings(self):
        return self._settings

    @property
    def computer(self):
        """This computer's name, where the person has more than one."""
        return self._settings.name if self.is_one_of_many else ""

    @property
    def is_one_of_many(self):
        """The phones hear from other computers too."""
        return bool(self._settings.others)

    def going_tag(self):
        """Each computer has its own standing notification, also when its address changes."""
        return "going-" + crypt.b64(crypt.public(self._settings.push_key))[:12] if self.is_one_of_many else "going"

    def _save(self):
        half = "%s.%d.tmp" % (self._path, os.getpid())
        with os.fdopen(os.open(half, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600), "w", encoding="utf-8") as f:
            json.dump(list(self._all.values()), f, indent=1)
        computer.put(half, self._path)


def left_text(ends, now):
    if ends is None:
        return ""
    m = math.floor(max(0, ends - now) / 60000 + .5)
    return "under 1 min left" if m < 1 else "%d min left" % m if m < 60 else "%dh %dm left" % divmod(m, 60)


def named(title, what, dot=""):
    """The pulse's name, then what happened: a long name gives way, so the rest is never cut off."""
    room = LINE - len(what) - 3 * len(dot)   # (a dot is as wide as two letters, and a space)
    if len(title) > room:
        cut = title[:room - 1]
        title = (cut[:cut.rfind(" ")] if cut.rfind(" ") > room // 2 else cut).rstrip(" ,.:;-\u2013\u2014\u00b7") + "\u2026"
    return " ".join(filter(None, (dot, title + what)))


def beats_text(chat, look):
    """The beats, each in its own place, as the bar has them (`look`: the four of them). More than fit on a line say nothing."""
    beats, (done, running, waiting, stopped) = chat["beats"], re.findall(".\ufe0e?", look)
    return "".join(done if b.get("state") == "done" else stopped if b.get("state") == "failed" else running if b.get("state") == "running" or b.get("fill") else waiting for b in beats) if 1 < len(beats) <= MOST_SQUARES else ""


def from_computer(words, computer):
    """Words, and the computer they come from after a dot."""
    return " \u00b7 ".join(filter(None, (words, computer)))


def look_of(phone):
    """How that phone wants the beats shown."""
    return COLOUR if phone["wants"].get("beats") == "colour" else (phone["wants"].get("plain") or PLAIN[-1]) + STOPPED


def finished_text(chat, count):
    """Which beats were done last, `count` of them, by their numbers and names: they don't always finish in their order."""
    done = [(b.get("ended") or 0, i, b.get("name") or "") for i, b in enumerate(chat["beats"], 1) if b.get("state") == "done"]
    last = sorted(done)[-count:] if count > 0 else []
    room = 34 if len(last) == 1 else 18
    names = ["%d. %s" % (i, name if len(name) <= room else name[:room - 1].rstrip() + "\u2026") for _, i, name in last]
    return "Finished: " + (", ".join(names) if len(names) < 4 else ", ".join(names[-2:]) + " and %d more" % (len(names) - 2)) if names else ""


def took_text(chat):
    began = [b["began"] for b in chat["beats"] if b["began"]]
    if not began or not chat["finished"]:
        return "All its beats are done"
    m = max(1, math.floor((chat["finished"] - min(began)) / 60000 + .5))
    return "Took %d min" % m if m < 60 else "Took %dh %dm" % divmod(m, 60)


def is_small(chat, now):
    """A chat that is over soon: by its estimate, or by how long it has gone on where it has none."""
    began = [b["began"] for b in chat["beats"] if b["began"]]
    end = now * 1000 if chat["ends"] is None else chat["ends"]
    return end - min(began, default=now * 1000) < SMALL * 60000


class Notifier:
    def __init__(self, phones, link, is_direct=False):
        """`link(chat id, the phone's page)` is the address with that chat open. (Tests send at once: is_direct.)"""
        self.phones, self._link, self._met, self._shown, self._shown_at = phones, link, None, None, 0
        self._held, self._were_open = {}, set()   # (what a phone wasn't told because its app was open; whose app was open)
        self._waits = {}                          # (which pulses a phone has a Needs you of: they don't stand there as well)
        self._out = None if is_direct else queue.Queue(200)
        if self._out:
            threading.Thread(target=self._send_all, daemon=True).start()

    def wants(self):
        return bool(self.phones.all())

    def see(self, chats, now=None):
        """Told of the chats every few seconds; None while PulseWise Live is off."""
        now = time.time() if now is None else now
        if chats is None:
            self._met, self._shown = None, None
            return
        is_first = self._met is None
        old, self._met, news = self._met or {}, {}, []
        for c in chats:
            m = old.get(c["id"])
            if m is None:
                # Met for the first time: what it is already is no news, unless it began to wait just now.
                m = {"state": c["state"], "since": now, "told": c["state"] if is_first or c["state"] == "done" else "working", **self._from_here(c)}
            # A new list in the same chat starts again. (One that only slips back a little doesn't.)
            if c["state"] == "working" and (m["state"] == "done" or c["pct"] < min(10, m["pct"])):
                m.update(self._from_here(c))
            if m["state"] != c["state"]:
                m.update(state=c["state"], since=now)
            if m["told"] != c["state"] and now - m["since"] >= SETTLE:
                if c["state"] != "working":
                    news.append((c["state"], c, 0))
                m["told"] = c["state"]
            if c["state"] == "working":
                # Once it was no small one it stays that: its estimate can shrink on the way.
                m["is_big"] = m["is_big"] or not is_small(c, now)
                for what, at in (("beat", self._done(c)), ("pct", c["pct"])):
                    # From where on it is news: to those who want every pulse, and to those who want no small ones. For these it
                    # waits while the pulse is small, so what was passed by then is told once it turns out to take long.
                    since, since_big = m[what], m["big_" + what] if m["is_big"] else at
                    if at > min(since, since_big):
                        news.append((what, c, (since, since_big)))
                    # (Fewer beats done is another list; a percentage only slips back.)
                    m[what] = at if what == "beat" else max(at, since)
                    if m["is_big"]:
                        m["big_" + what] = at if what == "beat" else max(at, since_big)
                    elif what == "beat":
                        m["big_beat"] = min(at, m["big_beat"])
            self._met[c["id"]] = m
        self._tell(chats, news, now)

    def _tell(self, chats, news, now):
        going = [c for c in chats if c["state"] != "done"]
        shape = {c["id"]: (c["state"], c["pct"] // STEP) for c in going}
        has_moved = shape != self._shown and (now - self._shown_at >= REST or {i: state for i, (state, _) in shape.items()} != {i: state for i, (state, _) in (self._shown or {}).items()} or any(what not in ("pct", "beat") for what, *_ in news))
        waiting = sum(c["state"] == "needs" for c in chats)
        for phone in self.phones.all():
            link, stands = phone["link"], phone["wants"]["pct"] and not phone["isApple"]
            hears = phone["wants"].get("pct" if phone["isApple"] else "marks", False)   # (how far a chat is)
            is_open, heard = self.phones.open_state(link, now)
            said, held, passed = [], self._held.setdefault(link, {}), {}
            for what, c, before in news:
                is_progress = what in ("pct", "beat")
                if not (hears and self._is_due(phone["wants"], what, c, before) if is_progress else phone["wants"][what]):
                    continue
                finished = finished_text(c, self._done(c) - before[phone["wants"].get("notSmall", True)]) if what == "beat" else ""
                if is_progress and stands:
                    # Its bar stands there already, and there is one notification for each pulse: the bar itself makes itself heard.
                    if not is_open:
                        passed[c["id"]] = finished
                    continue
                # Whoever looks at the app sees it there: only a finished chat is told all the same.
                if not is_open or what == "done":
                    said.append((what, c, finished))
                elif what == "needs":
                    held[c["id"]] = now
            if not is_open:
                # The app was closed without a word before this: nobody saw it there.
                said += [("needs", c, "") for c in chats if c["state"] == "needs" and held.get(c["id"], 0) > heard]
                held.clear()
            waits = self._waits[link] = {i for i in self._waits.get(link, ()) if shape.get(i, ("",))[0] == "needs"} | {c["id"] for what, c, _ in said if what == "needs"}
            stand = lambda heard={}: {"going": self._going([c for c in going if c["id"] not in waits], now, phone, heard), "going_tag": self.phones.going_tag()}
            standing = stand() if stands and not is_open else {}
            is_back = link in self._were_open and not is_open
            (self._were_open.add if is_open else self._were_open.discard)(link)
            if passed:
                self._send(phone, dict(stand(passed), **self._badge(waiting)), "going")
            for what, c, finished in said:
                self._send(phone, dict(standing, **self._words(what, c, waiting, now, phone, finished)), c["id"] + what)
            if stands and not is_open and (has_moved or is_back) and not said and not passed and (going or self._shown):
                self._send(phone, dict(standing, **self._badge(waiting)), "going", True)
        if has_moved:
            self._shown, self._shown_at = shape, now

    def _from_here(self, c):
        """What a chat's news is counted from: how far it is now."""
        at = {"pct": c["pct"], "beat": self._done(c)}
        return dict(at, is_big=False, **{"big_" + k: v for k, v in at.items()})

    def _is_due(self, wants, what, c, before):
        """A beat is done, or it passed one of the marks, whichever this phone asked for; and it is not too small to tell."""
        if (what == "beat") != (wants.get("by") == "beats"):
            return False
        since = before[wants.get("notSmall", True)]
        return self._done(c) > since if what == "beat" else any(since < m <= c["pct"] for m in wants.get("at", MARKS))

    @staticmethod
    def _done(c):
        return sum(b.get("state") == "done" for b in c["beats"])

    def _badge(self, waiting):
        """How many wait, on the icon. (With more computers none here says nothing about the others.)"""
        return {} if self.phones.is_one_of_many and not waiting else {"app_badge": waiting}

    def _words(self, what, c, waiting, now, phone, finished=""):
        # Read at a glance: which pulse it is, what happened, and few words. The iPhone adds a line of its own, "from PulseWise Go".
        beats, left, kind = beats_text(c, look_of(phone)), left_text(c["ends"], now * 1000), what
        if what == "needs":
            what, body = " needs you", (beats, "%d%%" % c["pct"] if c["beats"] else "")
        elif what == "done":
            what, body = " is done", (took_text(c),)
        elif what == "beat":
            what, body = " \u00b7 %d of %d" % (self._done(c), len(c["beats"])), (beats, left)
        else:
            what, body = " \u00b7 %d%%" % c["pct"], (beats, left)
        # Done and Needs you have a colour. An iPhone shows the app's own icon on every notification, so there a dot has it; elsewhere the logo.
        dot, icon = COLOURS.get(kind, ("", ""))
        title, body = named(c["title"], what, dot if phone["isApple"] else ""), from_computer("  ".join(filter(None, body)), self.phones.computer)
        # Each has a tag of its own that begins with its chat's: the page's worker takes the chat's older ones away. (An iPhone doesn't
        # do that for the same tag: it only forgets the old one, which then stays.) "mutable" asks newer iPhones to wake the worker for
        # it, and to show it by themselves, as it is here, when that doesn't answer.
        badge, tag = self._badge(waiting), "chat-%s-%d" % (c["id"], now * 1000)
        more = {} if phone["isApple"] else {"pulse": self._pulse(c)}
        return dict(badge, web_push=8030, mutable=True, notification=dict({"title": title, "body": "\n".join(filter(None, (finished, body))), "tag": tag, "navigate": self._link(c["id"], phone.get("page", ""))}, **dict({k: str(v) for k, v in badge.items()}, **({"icon": icon} if icon and not phone["isApple"] else {}), **more)))

    def _pulse(self, c):
        """The pulse itself, for a phone that can draw it and has buttons for it (Android): Nudge works by its own address and key."""
        beats, s = c["beats"], self.phones.settings
        return {"id": c["id"], "computer": self.phones.computer, "title": c["title"][:48], "state": c["state"], "pct": c["pct"], "point": c["point"][:48], "ends": c["ends"],
                "bar": [[round(b.get("weight") or 1, 1), round(b.get("fill") or 0, 2)] + [1] * (b.get("state") == "failed") for b in beats] if len(beats) <= MOST_BEATS else [[1, c["pct"] / 100]],
                "nudge": "https://%s/nudge/%s#%s" % (s.public, c["id"], s.key) if c.get("nudge") else ""}

    def _going(self, going, now, phone, heard={}):
        """The one that stands on the lock screen while chats work, or None when it can go. `heard`: those that just passed a mark, each with the
        beats it finished where that was the mark."""
        if not going:
            return None
        going = sorted(going, key=lambda c: c["id"] not in heard)   # (only the first ones are drawn)
        pulses = [self._pulse(c) for c in going[:MOST_PULSES]]
        for p in pulses:
            if p["id"] in heard:
                p.update(news=True, point=heard[p["id"]] or p["point"])
        for p in reversed(pulses):   # (too full a message is not sent at all: the last ones then have a plain bar)
            if len(json.dumps(pulses, ensure_ascii=False).encode("utf-8")) > ROOM:
                p["bar"] = [[1, p["pct"] / 100]]
        lines = ["%s %s" % ("Needs you:" if c["state"] == "needs" else "%d%%" % c["pct"], " \u00b7 ".join(filter(None, (c["title"][:48], left_text(c["ends"], now * 1000))))) for c in going]
        where, squares, now_on = self.phones.computer, beats_text(going[0], look_of(phone)), pulses[0]["point"] if heard else going[0]["point"]
        return {"title": lines[0] if len(going) == 1 else " on ".join(filter(None, ("%d chats in progress" % len(going), where))), "body": now_on + "\n" + from_computer(squares, where) if squares and now_on else from_computer(squares or now_on, where) if len(going) == 1 else "\n".join(lines[:6]),
                "navigate": self._link(going[0]["id"] if len(going) == 1 else "", phone.get("page", "")), "pulses": pulses, "at": int(now * 1000), **({"news": True} if heard else {})}

    def hello(self, phone):
        """The first one, so the person sees that it works."""
        return self.phones.send_to(phone, {"web_push": 8030, "notification": {"title": "Notifications are on", "body": "You\u2019ll hear when a chat needs you or is done.", "tag": "hello", "navigate": self._link("", phone.get("page", ""))}}, "hello")

    def preview(self, phone):
        """How a beat that finished looks on that phone, in the look it just picked: made up, in the very words of a real one."""
        now = time.time(); at = int(now * 1000)
        beats = [{"name": n, "state": state, "fill": fill, "weight": 1, "began": at, "ended": ended} for n, state, fill, ended in (("Plan", "done", 1, 1), ("Pages", "running", .5, None), ("Pictures", "done", 1, 2), ("Sound", "failed", .5, None), ("Go live", "pending", 0, None))]
        chat = {"id": "preview", "title": "Preview", "state": "working", "pct": 62, "point": "2. Pages", "ends": at + 300000, "finished": None, "beats": beats}
        said = self._words("beat", chat, 0, now, phone, finished_text(chat, 1))
        said.pop("app_badge", None); said["notification"].pop("app_badge", None)   # (it says nothing about who waits)
        said["notification"]["navigate"] = self._link("", phone.get("page", ""))
        return self.phones.send_to(phone, said, "preview")

    def _send(self, *what):
        if not self._out:
            return self.phones.send_to(*what)
        try:
            self._out.put_nowait(what)
        except queue.Full:
            pass   # the internet has been away for long: old news

    def _send_all(self):
        while True:
            what = self._out.get()
            try:
                if not self.phones.send_to(*what) and not (len(what) > 3 and what[3]) and any(p["link"] == what[0]["link"] for p in self.phones.all()):
                    time.sleep(5)   # once more, for a moment without internet
                    self.phones.send_to(*what)
            except Exception:       # one message that can't be made never stops the rest
                pass
