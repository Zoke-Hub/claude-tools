# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""A made-up computer to look at: python Tests/play.py <port> [scene]. It answers on this computer only, prints the key and its folder, and does
what it reads on its input: a scene's name, "new" (a new code), "off", "on", "stop", "start", "mac" (another computer of theirs, at port + 2), "macidle" (it has no chats), "alone", "names",
"answers" (what the phone answered last), "soon" and "late" (how long a finished chat stays once seen), "wants" and "isopen" (what a phone told it), "newer" (starts
with a newer page), "browser <its process>" (one opened to look, with its profile in the folder: it closes when this ends, and all of it goes).
Scenes: usual, askbox, askcard, askcards, askwords, askalone (what the first chat asks), many, needs2, further, empty, long, html."""
import json
import os
import sys
import threading
import time
import types

sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__))), os.path.dirname(os.path.abspath(__file__))]
from go import chats as chats_file             # noqa: E402
from go import server as server_file            # noqa: E402
from go.chats import Chats                     # noqa: E402
from go.feed import Feed                       # noqa: E402
from go.push import Notifier, Phones           # noqa: E402
from go.opened import Opened                   # noqa: E402
from go.settings import Settings               # noqa: E402
import leftovers                               # noqa: E402
from madeup import Folder, delete              # noqa: E402


def state(f):
    return "done" if f == 1 else "running" if f else "pending"


def beats(*all_):
    """Each (name, fill, weight) and, for what an opened beat shows, (count, minutes, parts); a part is (name, fill, count)."""
    out, now = [], time.time() * 1000
    for n, f, w, *more in all_:
        count, took, parts = more or ("", None, ())
        out.append({"name": n, "fill": f, "state": state(f), "weight": w, "count": count, "began": took and now - took * 60000, "ended": now if took and f == 1 else None,
                    "parts": [{"name": pn, "fill": pf, "state": state(pf), "count": pc} for pn, pf, pc in parts]})
    return out


def coffee(fill, **more):
    return dict(line="3. Render the draft: Scene 7 of 12 \u00b7 45%", segs=beats(
        ("Script", 1, 11, "", 6, [("Outline", 1, "4 / 4 beats"), ("First draft", 1, "1 / 1 pages")]), ("Voice", 1, 30, "12 / 12 lines", 14, ()),
        ("Render the draft", fill, 40, "", 4, [("Scenes", fill, "5 / 12 scenes"), ("Titles in both languages, with the long words broken by hand", .5, "3 / 6 titles"), ("Music", 0, "0 / 2 tracks")]),
        ("Check", 0, 20, "0 / 8 checks", None, ())), **more)


def usual(m):
    m.chat("photo", "Travel photo sorter", pct=52, left=None, needs=True, segs=beats(("Read the folders", 1, 40), ("Name the albums", .6, 40), ("Sort", 0, 20)))
    m.chat("coffee", "Coffee explainer video", pct=58, left=9, opened_ago=1, **coffee(.45))
    m.chat("garden", "Garden website", pct=34, left=14, opened_ago=2, segs=beats(("Plan", 1, 15), ("Build the pages", .4, 57), ("Test", 0, 29)))
    m.chat("invoice", "Invoice templates for the spring market stall", pct=7, left=80, opened_ago=3, segs=beats(("Collect the old invoices", .3, 20), ("Pick a layout", 0, 20), ("Colours", 0, 12), ("Build", 0, 18), ("Print test", 0, 30)))
    m.chat("recipe", "Recipe cards", busy=False, pct=100, left=None, done_ago=4, opened_ago=9, segs=beats(("Write", 1, 66), ("Lay out", 1, 34)))


def opt(*all_):
    return [{"label": label, "note": note} for label, note in all_]


def question(items, reply="", can_close=True):
    return {"id": "q%d" % (len(json.dumps(items)) + len(reply)), "items": items, "reply": reply, "canClose": can_close, "canAnswer": all(i["options"] for i in items)}


PUSH = question([{"text": "Push it?", "isMulti": False, "options": opt(("Push it", ""), ("Not yet", ""))}])
CARD = question([{"text": "Which layout should the album pages use?", "isMulti": False, "options": opt(("One big photo (Recommended)", "Each page opens with its best one, the others small under it."), ("A grid", "All the same size."), ("A story", "Photos and words in turn, as in a magazine."))}], can_close=False)
CARDS = question([CARD["items"][0], {"text": "Which years?", "isMulti": True, "options": opt(("2024", ""), ("2025", "Only up to June."), ("2026", ""))}], can_close=False)
WORDS = question([{"text": "The folders are read. Shall I move the photos into the new albums now, or look at them first?", "isMulti": False, "options": []}], "yes, move them")
ALONE = question([{"text": "Claude made a plan and waits for your yes.", "isMulti": False, "options": []}], can_close=False)


def asks(which):
    """The usual chats, the first of which asks this."""
    def scene(m):
        usual(m)
        m.chat("photo", "Travel photo sorter", pct=52, left=None, needs=True, question=which, segs=beats(("Read the folders", 1, 40), ("Name the albums", .6, 40, "", 4, [("Albums", .6, "6 / 10 albums")]), ("Sort", 0, 20)))
    return scene


askbox, askcard, askcards, askwords, askalone = (asks(q) for q in (PUSH, CARD, CARDS, WORDS, ALONE))


def many(m):
    for i in range(12):
        m.chat("m%d" % i, "Chat number %d" % (i + 1), pct=i * 8, left=3 + i * 7, opened_ago=i)


def needs2(m):
    usual(m)
    m.chat("coffee", "Coffee explainer video", pct=58, left=9, needs=True, opened_ago=1, **coffee(.45))


def further(m):
    usual(m)
    m.chat("coffee", "Coffee explainer video", pct=71, left=6, opened_ago=1, **coffee(.8))


def long(m):
    m.chat("a", "Rebuild the whole archive of interviews from 1998 to 2026 with subtitles, chapter marks and a printed index for the library", pct=99, left=60 * 25 + 59, needs=False,
           segs=beats(*[("A point with a rather long name that goes on, number %d" % i, 1 if i < 14 else .5 if i == 14 else 0, 1 + i % 5) for i in range(24)]))
    m.chat("b", "Donaudampfschifffahrtsgesellschaftskapitaenskajuetenschluesselanhaenger", pct=0, left=.4, needs=True)
    m.chat("c", "\u0645\u0634\u0631\u0648\u0639 \u0627\u0644\u062d\u062f\u064a\u0642\u0629", pct=50, left=5)
    m.chat("d", "", pct=3, left=None, segs=[])


def html(m):
    m.chat("x", '<img src=x onerror="document.title=\'broken\'"><b>Bold</b> & <script>1</script>', needs=True, segs=beats(("<i>Point</i>", .5, 1)))


SCENES = {"usual": usual, "many": many, "needs2": needs2, "further": further, "empty": lambda m: None, "long": long, "html": html,
          "askbox": askbox, "askcard": askcard, "askcards": askcards, "askwords": askwords, "askalone": askalone}


class Door(server_file.Handler):
    """The door at home, but it knows the person's other computers as the one for away does."""
    def _friends(self):
        return [a for c in self.server.friends for a in [c.address, *c.was]] + self.server.was

    def _more(self):
        return {"app": "0.2", "address": self.server.at[0] or "http://" + self.headers["Host"], "others": [{"address": c.address, "name": c.settings.name, "key": c.settings.key} for c in self.server.friends]}

    def _safe(self):
        return dict(server_file.SAFE, **{"Content-Security-Policy": server_file.SAFE["Content-Security-Policy"].replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:*")})


def serve_as(settings, feed, friends, at=None, was=()):
    server = server_file.serve(settings, feed, "127.0.0.1")
    server.RequestHandlerClass, server.friends, server.at, server.was = Door, friends, at or [""], list(was)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    return server


class Mac:
    """Another computer of theirs."""
    def __init__(self, root, port, first):
        self.made, self.settings, self.server, self.first = Folder(os.path.join(root, "mac")), Settings(os.path.join(root, "machome")), None, first
        self.settings._kept.update(port=port, name="MacBook")
        self.address, self.was = "http://127.0.0.1:%d" % port, []

    def start(self):
        self.made.chat("p", "Podcast notes", pct=20, left=30, segs=beats(("Listen", .4, 1), ("Write", 0, 1)))
        if not self.server:
            self.feed = Feed(Chats(self.made.chats, Opened(lambda: [self.made.records]), "mac"), self.settings, lambda: True, every=0.3)
            self.server = serve_as(self.settings, self.feed, [self.first]); self.feed.kind = "mini"
            self.feed.start()

    def stop(self):
        if self.server:
            self.feed.stop(); self.server.shutdown(); self.server.server_close(); self.server = None


class Kept(Phones):
    """Phones that nothing is really sent to."""
    def send_to(self, *_):
        return True


def main():
    root, browsers = leftovers.folder("play"), []
    made = Folder(root)
    settings = Settings(os.path.join(root, "home"))
    settings._kept.update(port=int(sys.argv[1]), name="Studio PC")
    chats = Chats(made.chats, Opened(lambda: [made.records]))
    running, live, friends = {}, {"runs": True}, []
    chats_file.SEEN_FOR = 10 ** 12
    mac = Mac(root, int(sys.argv[1]) + 2, types.SimpleNamespace(settings=settings, address="http://127.0.0.1:" + sys.argv[1], was=[]))

    def start_live():
        live["runs"] = True
        return True

    def start():
        feed = Feed(chats, settings, lambda: live["runs"], start_live, every=0.3)
        server = serve_as(settings, feed, friends)
        feed.notifier = Notifier(Kept(os.path.dirname(settings.path), settings, lambda link: True), lambda chat, page: "/", is_direct=True)
        feed.start()
        running.update(feed=feed, server=server)

    def scene(name):
        # (Written first and the rest taken away after, so the page never sees a moment with none.)
        made.written.clear()
        SCENES[name](made)
        for f in os.listdir(made.chats):
            if f not in made.written:
                delete(os.path.join(made.chats, f))

    scene(sys.argv[2] if len(sys.argv) > 2 else "usual")
    start()
    print(settings.key, settings.admin, root, flush=True)
    try:
        for word in map(str.strip, sys.stdin):
            if word in SCENES: scene(word)
            elif word.startswith("browser "): browsers.append(int(word.split()[1]))
            elif word == "mac": mac.start(); running["server"].friends[:] = [mac]
            elif word == "macidle": mac.start(); mac.made.remove("p"); running["server"].friends[:] = [mac]
            elif word == "alone": mac.stop(); running["server"].friends.clear()
            elif word in ("soon", "late"): chats_file.SEEN_FOR = 500 if word == "soon" else 10 ** 12
            elif word == "names": print("ok", settings.name.replace(" ", "_"), mac.settings.name.replace(" ", "_"), "-", flush=True); continue
            elif word == "answers":
                # What came back from the phone, as the chat's PulseWise would find it.
                found = os.path.join(root, "answers", "secret-session-photo.json")
                kept = json.load(open(found, encoding="utf-8")) if os.path.exists(found) else {}
                print("ok", json.dumps({k: kept[k] for k in ("picks", "isReply", "isClosed") if k in kept}).replace(" ", ""), "-", "-", flush=True)
                if kept: delete(found)
                continue
            elif word == "new": settings.new_key(); running["feed"].look_again()
            elif word in ("on", "off"): live["runs"] = word == "on"; running["feed"]._follow_live()
            elif word == "stop": running["feed"].stop(); running["server"].shutdown(); running["server"].server_close()
            elif word == "start": start()
            elif word in ("move", "back"):
                # Another address, as after another name in Tailscale: lines that are open last, and say where it is now.
                old, first, port = running["server"], mac.first, int(sys.argv[1]) + (4 if word == "move" else 0)
                first.was, first.address, settings._kept["port"] = [first.address], "http://127.0.0.1:%d" % port, port
                old.shutdown(); old.server_close(); old.at[0] = first.address
                running["server"] = serve_as(settings, running["feed"], old.friends, was=first.was)
            elif word == "newer": start(); running["feed"].page = "newer"
            elif word in ("wants", "isopen"):
                phones = running["feed"].notifier.phones; phone = (phones.all() or [{"link": "", "wants": {}}])[-1]
                print("ok", *((json.dumps(phone["wants"].get("at")).replace(" ", ""), json.dumps(phone["wants"].get("notSmall")), json.dumps(phone["wants"].get("by"))) if word == "wants" else (json.dumps(phones.open_state(phone["link"], time.time())[0]), "-")), flush=True)
                continue
            print("ok", settings.key, flush=True)
    finally:
        for pid in browsers:
            leftovers.stop(pid)
        running["feed"].stop(); mac.stop()
        leftovers.remove(root)


if __name__ == "__main__":
    main()
