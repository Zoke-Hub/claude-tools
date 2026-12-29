# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Reads PulseWise's own per-chat files (~/.claude/progress/chats/<session>.json) and says which chats to show, in order, by the
same rules as PulseWise Live, but for the finished ones: they stay until a phone showed them. It only reads the files: a Nudge and an answer are notes of their own, in the folders beside them.
Needs: opened.py (when a chat was last opened on this computer).
Gives: Chats (read: the chats to show now, as plain dicts that hold only what the page draws; nudge; answer; saw)."""
import hashlib
import json
import math
import os
import re
import threading
import time

# A busy chat that stopped writing this long ago has gone (PulseWise writes a sign of life every 30 s).
GONE_AFTER = 120_000
# How long a finished chat stays whose file doesn't say when it finished.
DONE_FOR = 8_000
# How long one stays that no phone has shown, and after one has.
KEEP_FOR, SEEN_FOR = 12 * 3_600_000, 30_000
# PulseWise takes in a Nudge or an answer within a second or two: after this many seconds its note is taken away.
NOTE_FOR = 15

STATES = ("done", "running", "pending", "failed")


def now_ms():
    return time.time() * 1000


def _number(d, key):
    v = d.get(key)
    return v if isinstance(v, (int, float)) and not isinstance(v, bool) and math.isfinite(v) else None


def _words(d, key, most):
    v = d.get(key)
    return re.sub(r"\s+", " ", v).strip()[:most] if isinstance(v, str) else ""


def _share(d):
    return round(min(1, max(0, _number(d, "fill") or 0)), 3)


def _lines(d, key, most):
    """Words that keep their lines: a question with its options under it."""
    v = d.get(key)
    return "\n".join(re.sub(r"[^\S\n]+", " ", line).strip() for line in v.split("\n") if line.strip())[:most] if isinstance(v, str) else ""


def _question(q):
    """What Claude asks the person there, as PulseWise wrote it (its hooks/question.ts), or None."""
    if not isinstance(q, dict) or not isinstance(q.get("id"), str) or not isinstance(q.get("items"), list) or not q["items"]:
        return None
    items = [{"text": _lines(i, "text", 1000), "isMulti": i.get("isMulti") is True,
              "options": [{"label": _words(o, "label", 200), "note": _words(o, "note", 400)} for o in i["options"][:12] if isinstance(o, dict)] if isinstance(i.get("options"), list) else []}
             for i in q["items"][:8] if isinstance(i, dict)]
    return {"id": q["id"][:40], "items": items, "reply": _words(q, "reply", 200), "canClose": q.get("canClose") is True, "canAnswer": q.get("canAnswer") is True}


def parse(text):
    """A chat file's words, or None when it is half written or something else."""
    try:
        d = json.loads(text)
    except ValueError:
        return None
    if not isinstance(d, dict) or not isinstance(d.get("session"), str) or not isinstance(d.get("busy"), bool):
        return None
    if _number(d, "pct") is None or _number(d, "updated") is None:
        return None
    segs = []
    for s in d["segs"] if isinstance(d.get("segs"), list) else []:
        if isinstance(s, dict):
            state = s.get("state")
            segs.append({"name": _words(s, "name", 200), "state": state if state in STATES else "pending",
                         "fill": _share(s), "weight": max(0, _number(s, "weight") or 0),
                         # What an opened beat shows (a chat whose PulseWise is older says none of it).
                         "began": _number(s, "began"), "ended": _number(s, "ended"), "count": _words(s, "count", 60),
                         "parts": [{"name": _words(p, "name", 200), "state": p.get("state") if p.get("state") in STATES else "pending", "fill": _share(p), "count": _words(p, "count", 60)}
                                   for p in (s["parts"][:60] if isinstance(s.get("parts"), list) else []) if isinstance(p, dict)]})
    return {"session": d["session"], "host": d.get("host") if isinstance(d.get("host"), str) else None,
            "title": _words(d, "title", 300), "busy": d["busy"], "needs": d.get("needsInput") is True,
            "stopped": d.get("isStopped") is True, "pct": min(100, max(0, _number(d, "pct"))), "left": _number(d, "left"),
            "finished": _number(d, "finishedAt"), "focused": _number(d, "focusedAt") or 0, "updated": _number(d, "updated"),
            "line": _words(d, "line", 300), "can_nudge": d.get("canNudge") is True, "segs": segs, "ask": _question(d.get("question"))}


def point(chat):
    """The point being worked on, with its number in the list."""
    for wanted in ("running", "pending"):
        for i, s in enumerate(chat["segs"]):
            if s["state"] == wanted:
                return "%d. %s" % (i + 1, s["name"])
    return ""


def _remove(path):
    try:
        os.remove(path)
    except OSError:
        pass


class Chats:
    def __init__(self, folder, opened, salt="", keep=None):
        self.folder, self.opened, self.salt, self._keep = folder, opened, salt, keep
        self._read = {}      # file name -> (its time and size, the chat)
        self._done_at = {}   # session -> when it was seen to finish, by our own clock
        self._finished = {}  # the scrambled id of each finished chat shown -> (its session, when it finished)
        self._saw = self._kept()  # session -> [the finish a phone showed, when it did]
        self._sessions = {}  # the scrambled id of each chat shown -> its session, where Nudge can be pressed
        self._asks = {}      # the same of each that asks something -> (its session, the question)

    def read(self, now=None):
        """The chats to show now; None when the folder can't be read just now (keep what is shown)."""
        now = now_ms() if now is None else now
        try:
            with os.scandir(self.folder) as found:
                files = [(f.name, f.path, f.stat()) for f in found if f.name.endswith(".json")]
        except FileNotFoundError:
            files = []
        except OSError:
            return None
        kept = {}
        for name, path, stat in files:
            stamp, old = (stat.st_mtime_ns, stat.st_size), self._read.get(name)
            if old and old[0] == stamp:
                kept[name] = old
                continue
            try:
                with open(path, encoding="utf-8") as f:
                    chat = parse(f.read())
            except (OSError, ValueError):
                chat = None
            if chat is None:
                # Caught half written: keep the last good copy and read it again next time.
                if old:
                    kept[name] = old
                continue
            if old and old[1]["busy"] and not chat["busy"] and not chat["stopped"]:
                self._done_at[chat["session"]] = now
            if chat["busy"]:
                self._done_at.pop(chat["session"], None)
            kept[name] = (stamp, chat)
        self._read = kept
        self._done_at = {s: at for s, at in self._done_at.items() if now - at < DONE_FOR}
        shown = [c for _, c in kept.values() if self._is_shown(c, now)]
        self._finished = {self._id(c): (c["session"], c["finished"]) for c in shown if not c["busy"]}
        self._sessions = {self._id(c): c["session"] for c in shown if self._is_nudgeable(c)}
        self._asks = {self._id(c): (c["session"], c["ask"]) for c in shown if c["needs"] and c["ask"]}
        return [self._plain(c) for c in sorted(shown, key=self._place)]

    def saw(self, ids, now=None):
        """A phone showed these finished chats: from now on they are on their way out."""
        fresh = [self._finished[i] for i in ids if i in self._finished and self._saw.get(self._finished[i][0], [None])[0] != self._finished[i][1]]
        if not fresh:
            return
        here = {c["session"] for _, c in self._read.values()}
        self._saw = {s: at for s, at in self._saw.items() if s in here}
        self._saw.update((session, [finished, now_ms() if now is None else now]) for session, finished in fresh)
        if self._keep:
            try:
                with open(self._keep + ".tmp", "w", encoding="utf-8") as f:
                    json.dump(self._saw, f)
                os.replace(self._keep + ".tmp", self._keep)
            except OSError:
                pass   # they are only shown once more after a restart

    def _kept(self):
        try:
            with open(self._keep or "", encoding="utf-8") as f:
                kept = json.load(f)
            return {s: at for s, at in kept.items() if isinstance(at, list) and len(at) == 2 and isinstance(at[1], (int, float))}
        except (OSError, ValueError, AttributeError):
            return {}

    def nudge(self, which):
        """Presses Nudge in that chat, as PulseWise Live does. Says whether it could."""
        return self._leave("nudges", self._sessions.get(which, ""), {})

    def answer(self, which, asked):
        """Hands the person's answer to that chat: which options they pressed, the reply suggested there, or that they want the question
        closed. Only what the chat itself offers can be sent, and only for the question it asks now. Says whether it could."""
        session, ask = self._asks.get(which, ("", None))
        if not ask or asked.get("question") != ask["id"]:
            return False
        if asked.get("isClosed") is True:
            what = {"isClosed": True} if ask["canClose"] else None
        elif asked.get("isReply") is True:
            what = {"isReply": True} if ask["reply"] else None
        else:
            what = {"picks": asked["picks"]} if ask["canAnswer"] and self._fits(ask["items"], asked.get("picks")) else None
        return what is not None and self._leave("answers", session, dict(what, question=ask["id"]))

    @staticmethod
    def _fits(items, picks):
        def fits(item, mine):
            return (isinstance(mine, list) and mine and all(type(n) is int and 0 <= n < len(item["options"]) for n in mine)
                    and len(set(mine)) == len(mine) and (item["isMulti"] or len(mine) == 1))
        return isinstance(picks, list) and len(picks) == len(items) and all(fits(i, p) for i, p in zip(items, picks))

    def _leave(self, folder, session, what):
        """A note for that chat, which PulseWise there takes in within a second or two."""
        if not re.fullmatch(r"[A-Za-z0-9-]{1,64}", session):
            return False
        path = os.path.join(os.path.dirname(os.path.abspath(self.folder)), folder, session + ".json")
        half = "%s.%d.tmp" % (path, os.getpid())
        try:
            os.makedirs(os.path.dirname(path), exist_ok=True)
            with open(half, "w", encoding="utf-8") as f:
                json.dump(dict(what, v=1, session=session, at=int(now_ms())), f)
            os.replace(half, path)
        except OSError:
            return False
        gone = threading.Timer(NOTE_FOR, _remove, (path,))
        gone.daemon = True
        gone.start()
        return True

    @staticmethod
    def _is_nudgeable(c):
        return c["busy"] and not c["needs"] and c["can_nudge"] and bool(point(c))

    def _id(self, c):
        return hashlib.sha256((self.salt + c["session"]).encode("utf-8")).hexdigest()[:12]

    def _is_shown(self, c, now):
        if c["busy"]:
            return now - c["updated"] < GONE_AFTER
        if c["stopped"]:
            return False
        at, seen = c["finished"], self._saw.get(c["session"])
        if seen and seen[0] == at:
            return now - seen[1] < SEEN_FOR
        if c["session"] in self._done_at:
            return True
        return at is not None and now - at < KEEP_FOR and not self.opened.of(c["host"])[1]

    def _place(self, c):
        """Those that wait for the person, then those that work (the one opened last first), then the finished, newest first."""
        if c["busy"]:
            opened = self.opened.of(c["host"])[0]
            return (0 if c["needs"] else 1, -(opened or c["focused"]), c["session"])
        return (2, -(c["finished"] or c["updated"]), c["session"])

    def _plain(self, c):
        """Only what the page draws: no session, folder or file names. The id is a scrambled one, to tell the chats apart."""
        state = "done" if not c["busy"] else "needs" if c["needs"] else "working"
        shows_left = state == "working" and c["left"] is not None and c["left"] > 0
        return {"id": self._id(c),
                "title": c["title"] or "Untitled chat", "state": state,
                "pct": 100 if state == "done" else int(c["pct"] + 0.5), "point": point(c) if c["busy"] else "",
                # When it should be ready, counted from when the file was written, on this computer's clock.
                "ends": int(c["updated"] + c["left"]) if shows_left else None,
                "finished": int(c["finished"]) if state == "done" and c["finished"] else None,
                "now": c["line"] if c["busy"] else "", "nudge": self._is_nudgeable(c),
                "ask": c["ask"] if state == "needs" else None,
                "beats": [dict(s, fill=1 if s["state"] == "done" else s["fill"]) for s in c["segs"]]}
