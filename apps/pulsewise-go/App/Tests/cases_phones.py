# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Tests of the notifications: which phones asked, what each is told and when, and the sending.
Needs: setting.py."""
from setting import *   # noqa: F403


@case
def a_phone_asks_for_notifications(s):
    s.serve(); s.open_outside()
    def ask(path, what, key=None, tries=5):
        # (One that is refused is hung up on with its words unread, and Windows can cut the line before the answer is read: asked again.)
        c = http.client.HTTPConnection("127.0.0.1", s.port, timeout=8)
        try: c.request("POST", path, json.dumps(what), {"Host": "pc.test.ts.net", "X-Key": key or s.settings.key}); return c.getresponse().status
        except ConnectionError:
            if tries: return ask(path, what, key, tries - 1)
            raise
        finally: c.close()
    same(ask("/push/on", dict(PHONE, link=APPLE), "wrong"), 403)
    # Only push services: never another address, this computer's network least of all.
    for link in ("http://web.push.apple.com/x", "https://192.168.1.1/x", "https://push.apple.com.evil.example/x", "https://evilpush.apple.com.example", "https://x@fcm.googleapis.com/", "https://fcm.googleapis.com:8443/", "file:///c:/x", "", 5):
        same((link, ask("/push/on", dict(PHONE, link=link))), (link, 400))
    for odd in ({"key": "AAAA"}, {"secret": "x"}, {"wants": 5}, {"key": crypt.b64(b"\x04" + bytes(64))}):
        same(ask("/push/on", dict(PHONE, link=APPLE, **odd)), 400)
    same(ask("/push/on", ["x"]), 400); same(ask("/push/on", dict(PHONE, link=APPLE, more="x" * 5000)), 400)
    same(ask("/push/on", dict(PHONE, link=APPLE, hello=True)), 200); same(s.sent.words(APPLE)[0][0], "Notifications are on")
    same(ask("/push/on", dict(PHONE, link=APPLE)), 200); same((len(s.sent.all()), s.sent.words(APPLE)), (1, []))
    # The look of the beats, picked in the settings: one comes at once, as a real one would.
    same(ask("/push/on", dict(PHONE, link=APPLE, hello="preview", wants=dict(PHONE["wants"], beats="colour"))), 200); same([m for to, m, _ in s.sent.all_sent if "app_badge" in m], [])
    same(s.sent.words(APPLE), [("Preview \u00b7 2 of 5", "Finished: 3. Pictures\n\U0001F7E9\U0001F7E6\U0001F7E9\U0001F7E5\u2b1c  5 min left")]); same(ask("/push/on", dict(PHONE, link=APPLE, hello=["x"])), 200); same(s.sent.words(APPLE), [])
    same(len(Phones(os.path.dirname(s.settings.path), s.settings).all()), 1)   # kept over a restart
    same(ask("/push/off", {"link": APPLE}), 200); same(s.sent.all(), [])
    ask("/push/on", dict(PHONE, link=GOOGLE)); s.port = s.server.server_address[1]
    same(s.status("/code/new", "POST", here=s.settings.admin)[0], 200); same(s.sent.all(), [])   # a new code cuts them off


@case
def what_a_phone_is_told_and_when(s):
    s.serve(); s.open_outside(); s.sent.add(dict(PHONE, link=APPLE)); s.sent.add(dict(PHONE, link=GOOGLE)); s.sent.add(dict(PHONE, link=APPLE + "2", wants={"needs": True}))
    see, now = s.feed.notifier.see, 1_000_000
    chat = lambda **more: dict({"id": "c1", "title": "Coffee", "state": "working", "pct": 10, "point": "1. Plan", "ends": (now + 540) * 1000, "finished": None, "beats": [{"began": (now - 720) * 1000}]}, **more)
    see([chat(), chat(id="c2", title="Old", state="needs"), chat(id="c3", title="Older", state="done")], now)
    same((s.sent.words(APPLE), s.sent.words(GOOGLE)), ([], []))       # what is so at the start is no news
    see([chat(state="needs", pct=52)], now + 10); see([chat(pct=52)], now + 12); see([chat(pct=52)], now + 30)
    same(s.sent.words(APPLE), [("Coffee \u00b7 52%", "9 min left")])   # it went straight on: no "needs you"
    same(s.sent.words(APPLE + "2"), [])
    see([chat(pct=52)], now + 60); see([chat(pct=60)], now + 62); same(s.sent.words(APPLE), [])
    see([chat(state="needs", pct=60, point="2. Build")], now + 70); see([chat(state="needs", pct=60, point="2. Build")], now + 74); see([chat(state="needs", pct=60, point="2. Build")], now + 90)
    for link in (APPLE, APPLE + "2"): same(s.sent.words(link), [("\U0001F7E1 Coffee needs you", "60%")])
    done = chat(state="done", pct=100, finished=now * 1000)
    see([done], now + 100); see([done], now + 104); see([done], now + 120)
    same(s.sent.words(APPLE), [("\U0001F7E2 Coffee is done", "Took 12 min")]); same(s.sent.words(APPLE + "2"), [])
    see([chat(pct=3)], now + 130); see([chat(pct=26)], now + 140); same(s.sent.words(APPLE), [("Coffee \u00b7 26%", "7 min left")])
    see(None, now + 150); see([done], now + 160); see([done], now + 170); same(s.sent.words(APPLE), [])   # PulseWise Live started again


def told_of(s, link=APPLE, **wants):
    """That phone with these wants, and a chat to show it at some time."""
    s.serve(); s.open_outside(); s.sent.add(dict(PHONE, link=link, wants=dict(PHONE["wants"], **wants))); now = 1_000_000
    chat = lambda **more: dict({"id": "c1", "title": "Coffee", "state": "working", "pct": 10, "point": "1. Plan", "ends": (now + 3600) * 1000, "finished": None, "beats": [{"began": now * 1000}]}, **more)
    s.feed.notifier.see([chat()], now); return now, chat, s.feed.notifier.see


@case
def progress_comes_at_the_marks_picked(s):
    now, chat, see = told_of(s, at=[50, 90, 33, "x"]); heard = []
    for i, pct in enumerate((19, 21, 49, 50, 49, 51, 76, 89, 93, 99, 4, 60)):
        see([chat(pct=pct)], now + i); heard += [t for t, _ in s.sent.words(APPLE)]
    same(heard, ["Coffee \u00b7 50%", "Coffee \u00b7 93%", "Coffee \u00b7 60%"])
    same(s.sent.all()[0]["wants"], {"needs": True, "done": True, "pct": True, "marks": False, "by": "pct", "at": [50, 90], "notSmall": True, "beats": "plain", "plain": "\u25a0\u25a1\u25a1"})
    s.sent.add(dict(PHONE, link=APPLE, wants={"pct": True})); same((s.sent.all()[0]["wants"]["at"], s.sent.all()[0]["wants"]["notSmall"]), ([20, 50, 75, 90], True))
    same(s.sent.add(dict(PHONE, link=APPLE, wants={"at": 5})), False)


@case
def a_notification_shows_each_beat_in_its_place(s):
    now, chat, see = told_of(s, by="beats", at=[50]); names = ["Plan", "Build the page", "Look at it on a phone of every size there is", "Send"]
    def beats(done, runs=()):   # (`done`: which ones, in the order they were done)
        return [{"name": n, "began": now * 1000, "state": "done" if i in done else "running" if i in runs else "pending", "ended": now * 1000 + done.index(i) if i in done else None} for i, n in enumerate(names)]
    full, half, none = "\u25a0", "\u25a1", "\u25a1"   # (until the phone said which plain ones are one size there)
    see([chat(beats=beats([3], [1]))], now + 1); same(s.sent.words(APPLE), [("Coffee \u00b7 1 of 4", "Finished: 4. Send\n" + none + half + none + full + "  1h 0m left")])
    see([chat(beats=beats([3, 2], [0]))], now + 2); same(s.sent.words(APPLE)[0][1].split("\n")[0], "Finished: 3. Look at it on a phone of every si\u2026")
    see([chat(beats=beats([3, 2, 1, 0]))], now + 3); same(s.sent.words(APPLE)[0][1].split("\n")[0], "Finished: 2. Build the page, 1. Plan")   # two at once, as they were done
    # As the phone picked: the colours, or the plain ones it measured. Anything else is the plain ones that are always even.
    for n, (asked, kept) in enumerate(((dict(beats="colour"), "\u2b1c\U0001F7E6\U0001F7E9\u2b1c"), (dict(beats="plain", plain="\u25a0\u25a3\u25a1"), "\u25a1\u25a3\u25a0\u25a1"), (dict(beats="plain", plain="\u25a0\ufe0e\u25a3\ufe0e\u25a1\ufe0e"), "\u25a1\ufe0e\u25a3\ufe0e\u25a0\ufe0e\u25a1\ufe0e"), (dict(beats=5, plain="<b>"), none + half + full + none))):
        s.sent.add(dict(PHONE, link=APPLE, wants=dict(PHONE["wants"], by="beats", **asked))); see([chat(id="p%d" % n, beats=beats([]))], now + 4); see([chat(id="p%d" % n, beats=beats([2], [1]))], now + 5)
        same(s.sent.words(APPLE)[0][1].split("\n")[1], kept + "  1h 0m left")
    # One that stopped is crossed out, or red, however far it was; and Android's bar is told.
    stopped = beats([2]); stopped[1].update(state="failed", fill=.4)
    for n, (look, kept) in enumerate((("plain", "\u25a1\u22a0\ufe0e\u25a0\u25a1"), ("colour", "\u2b1c\U0001F7E5\U0001F7E9\u2b1c"))):
        s.sent.add(dict(PHONE, link=APPLE, wants=dict(PHONE["wants"], by="beats", beats=look))); see([chat(id="s%d" % n, beats=beats([]))], now + 6); see([chat(id="s%d" % n, beats=stopped)], now + 7)
        same(s.sent.words(APPLE)[0][1].split("\n")[1], kept + "  1h 0m left")
    same([len(b) == 3 and b[2] for b in s.feed.notifier._pulse(dict(chat(beats=stopped)))["bar"]], [False, 1, False, False])
    # With the percentages: how each beat stood then, and no name. On Android the one that stands there has them too, and says which was done when it is heard.
    s.sent.add(dict(PHONE, link=APPLE, wants=dict(PHONE["wants"], at=[50]))); s.sent.add(dict(PHONE, link=GOOGLE, wants=dict(PHONE["wants"], marks=True, by="beats")))
    see([chat(id="c2", beats=beats([]))], now + 40); s.sent.all_sent.clear()
    see([chat(id="c2", pct=55, beats=beats([2], [0, 1]))], now + 70)
    squares = half + half + full + none
    same([(m["notification"]["title"], m["notification"]["body"]) for to, m, _ in s.sent.all_sent if to == APPLE], [("Coffee \u00b7 55%", squares + "  59 min left")])
    going = [m["going"] for to, m, _ in s.sent.all_sent if to == GOOGLE][0]; same((going["body"], going["pulses"][0]["point"]), ("Finished: 3. Look at it on a phone of every si\u2026\n" + squares, "Finished: 3. Look at it on a phone of every si\u2026"))


@case
def one_that_waits_with_no_list_says_no_percentage(s):
    now, chat, see = told_of(s); see([chat(beats=[], pct=100, state="needs", ends=None)], now + 1); see([chat(beats=[], pct=100, state="needs", ends=None)], now + 9)
    same([(t, "%" in b) for t, b in s.sent.words(APPLE)], [("\U0001F7E1 Coffee needs you", False)])


@case
def one_that_asked_long_enough_leaves_without_a_word(s):
    # (PulseWise says of a chat left with points open that it needs the person, for 5 minutes; then its file says stopped.)
    now, _, see = told_of(s); s.sent.words(APPLE); shown = lambda: s.chats.read()
    s.made.chat("a", "Move the files", needs=True, left=None); see(shown(), now + 1); see(shown(), now + 9); same([t for t, _ in s.sent.words(APPLE)], ["\U0001F7E1 Move the files needs you"])
    s.made.chat("a", "Move the files", busy=False, stopped=True, left=None); same(shown(), []); see(shown(), now + 20); see(shown(), now + 40); same(s.sent.words(APPLE), [])
    s.made.chat("a", "Move the files", left=None); see(shown(), now + 50); s.made.chat("a", "Move the files", needs=True, left=None); see(shown(), now + 60); see(shown(), now + 70)
    same([t for t, _ in s.sent.words(APPLE)], ["\U0001F7E1 Move the files needs you"])   # Claude worked again, and stopped again


@case
def progress_can_come_with_each_beat(s):
    now, chat, see = told_of(s, by="beats"); beats = lambda n: [{"name": "B%d" % i, "began": now * 1000, "state": "done" if i < n else "pending"} for i in range(4)]
    see([chat(beats=beats(0), pct=5)], now + 1); see([chat(beats=beats(0), pct=60)], now + 2); same(s.sent.words(APPLE), [])   # the percentages say nothing then
    see([chat(beats=beats(1), pct=62, point="2. Build")], now + 3); see([chat(beats=beats(1), pct=80)], now + 4); same(s.sent.words(APPLE), [("Coffee \u00b7 1 of 4", "Finished: 1. B0\n\u25a0\u25a1\u25a1\u25a1  1h 0m left")])
    see([chat(beats=beats(3))], now + 5); same([t for t, _ in s.sent.words(APPLE)], ["Coffee \u00b7 3 of 4"]); see([chat(beats=beats(0))], now + 6); see([chat(beats=beats(1))], now + 7); same(len(s.sent.words(APPLE)), 1)   # a new list
    short = dict(ends=(now + 300) * 1000); see([chat(beats=beats(2), **short)], now + 8); same(len(s.sent.words(APPLE)), 1)   # (it was a long one)
    done = chat(state="done", pct=100, beats=beats(4), finished=(now + 300) * 1000, ends=None); see([done], now + 9); see([done], now + 14); same(s.sent.words(APPLE), [("\U0001F7E2 Coffee is done", "Took 5 min")])   # small or not, that is always told


@case
def small_pulses_are_left_out(s):
    now, chat, see = told_of(s); s.sent.add(dict(PHONE, link=APPLE + "2", wants=dict(PHONE["wants"], notSmall=False)))
    short = dict(ends=(now + 9 * 60) * 1000); chat = lambda known=chat, **more: known(**dict({"id": "c2"}, **more))
    see([chat(pct=10, **short)], now + 4); see([chat(pct=55, **short)], now + 5); same((s.sent.words(APPLE), len(s.sent.words(APPLE + "2"))), ([], 1))
    see([chat(pct=80, ends=(now + 11 * 60) * 1000)], now + 6); same(len(s.sent.words(APPLE)), 1)      # it turned out longer
    see([chat(pct=91, **short)], now + 60); same(len(s.sent.words(APPLE)), 1)                            # and it stays that
    see([chat(state="needs", **short)], now + 70); see([chat(state="needs", **short)], now + 75); same(len(s.sent.words(APPLE)), 1)   # those that wait are always told


@case
def no_mark_goes_missing_when_the_estimate_moves(s):
    now, chat, see = told_of(s); titles = lambda: [t.split()[-1] for t, _ in s.sent.words(APPLE)]
    def play(start, *steps):
        """Minutes gone, percentage, minutes still to go (or None)."""
        see([chat(state="done", pct=100)], start - 9); see([chat(state="done", pct=100)], start - 1); titles(); heard = []
        for gone, pct, left in steps:
            at = start + gone * 60; see([chat(pct=pct, ends=None if left is None else (at + left * 60) * 1000, beats=[{"began": start * 1000}])], at); heard += titles()
        return heard
    # It began as a long one and went faster than thought.
    same(play(now + 1000, (0, 2, 11.8), (2, 29, 8), (4, 52, 5), (5, 68, 4), (6, 77, 2), (7, 93, 1)), ["29%", "52%", "77%", "93%"])
    # No estimate: it shows after ten minutes that it is a long one, and says then where it is.
    same(play(now + 3000, (0, 2, None), (4, 25, None), (8, 55, None), (9, 56, None), (10, 57, None), (12, 58, None), (14, 80, None)), ["57%", "80%"])
    # Short from start to end: nothing.
    same(play(now + 5000, (0, 2, 6), (2, 40, 4), (5, 95, 1)), [])
    # A new list in the chat that is already on its way when it is first seen.
    same(play(now + 7000, (1, 14, 30), (3, 22, 28), (9, 51, 20)), ["22%", "51%"])


@case
def done_is_green_and_needs_you_amber(s):
    now, chat, see = told_of(s, GOOGLE); s.sent.add(dict(PHONE, link=APPLE)); told = lambda link: [(m["notification"]["title"], m["notification"].get("icon")) for to, m, _ in s.sent.all_sent if to == link and "notification" in m]
    see([chat(state="needs")], now + 5); see([chat(state="needs")], now + 10); see([chat(state="done", pct=100)], now + 15); see([chat(state="done", pct=100)], now + 20)
    same(told(GOOGLE), [("Coffee needs you", "/icon-needs.png"), ("Coffee is done", "/icon-done.png")])
    same(told(APPLE), [("\U0001F7E1 Coffee needs you", None), ("\U0001F7E2 Coffee is done", None)])


@case
def an_open_app_hears_only_what_is_done(s):
    now, chat, see = told_of(s); here = s.sent.here; see([chat(pct=15)], now)
    here(APPLE, True, now + 1); see([chat(pct=55)], now + 2); see([chat(state="needs")], now + 3); see([chat(state="needs")], now + 8); same(s.sent.words(APPLE), [])
    here(APPLE, False, now + 9); see([chat(state="needs")], now + 10); same(s.sent.words(APPLE), [])     # it was seen there, so not told late
    here(APPLE, True, now + 11); done = chat(state="done", pct=100, finished=(now + 720) * 1000); see([done], now + 12); see([done], now + 17); same(s.sent.words(APPLE), [("\U0001F7E2 Coffee is done", "Took 12 min")])
    # Closed without a word: what came after its last sign is told once that is clear.
    see([chat(pct=12)], now + 20); here(APPLE, True, now + 21); see([chat(state="needs")], now + 24); see([chat(state="needs")], now + 29); same(s.sent.words(APPLE), [])
    see([chat(state="needs")], now + 42); see([chat(state="needs")], now + 44); same([t for t, _ in s.sent.words(APPLE)], ["\U0001F7E1 Coffee needs you"])
    # The one that stands on Android waits too, and is back when the app is left.
    s.sent.add(dict(PHONE, link=GOOGLE)); here(GOOGLE, True, now + 45); s.sent.all_sent.clear(); see([chat(pct=30)], now + 46); see([chat(pct=70)], now + 60)
    same([m for to, m, _ in s.sent.all_sent if to == GOOGLE], []); here(GOOGLE, False, now + 61); see([chat(pct=70)], now + 62); same([m["going"]["title"][:3] for to, m, _ in s.sent.all_sent if to == GOOGLE], ["70%"])


@case
def a_phone_says_whether_the_app_is_open(s):
    s.serve(); s.open_outside(); s.sent.add(dict(PHONE, link=APPLE))
    def say(what, key=None):
        c = http.client.HTTPConnection("127.0.0.1", s.port, timeout=8); c.request("POST", "/push/here", json.dumps(what), {"Host": "pc.test.ts.net", "X-Key": key or s.settings.key}); a = c.getresponse().status; c.close(); return a, s.sent.open_state(APPLE, time.time())[0]
    same([say({"link": APPLE, "open": True}, "wrong"), say({"link": GOOGLE, "open": True}), say({"link": APPLE, "open": True}), say({"link": APPLE, "open": False}), say({"open": True})], [(403, False), (404, False), (200, True), (200, False), (400, False)])


@case
def the_one_that_stands_on_android(s):
    s.serve(); s.open_outside(); s.sent.add(dict(PHONE, link=GOOGLE)); s.sent.add(dict(PHONE, link=APPLE))
    see, now = s.feed.notifier.see, 1_000_000
    chat = lambda name="Coffee", **more: dict({"id": name, "title": name, "state": "working", "pct": 40, "point": "3. Render", "ends": (now + 540) * 1000, "finished": None, "beats": []}, **more)
    def told():
        mine = [(m.get("going"), quiet) for to, m, quiet in s.sent.all_sent if to == GOOGLE]; s.sent.all_sent.clear(); return mine
    see([chat()], now); (one, quiet), = told()
    same((one["title"], one["body"], quiet), ("40% Coffee \u00b7 9 min left", "3. Render", True)); assert one["navigate"].endswith("&chat=Coffee")
    see([chat(pct=47)], now + 5); see([chat(pct=48)], now + 10); same(told(), [])          # not more often than it rests
    see([chat(pct=48)], now + 21); same(len(told()), 1); see([chat(pct=49)], now + 60); same(told(), [])   # nor for a point or two
    see([chat(pct=49), chat("Garden", pct=5)], now + 61); (two, _), = told(); same((two["title"], two["body"].count("\n")), ("2 chats in progress", 1))
    # What it can draw and press: the beats as they are, and Nudge where that is of use. An iPhone's words stay as they were.
    beats = [dict(name="Plan", state="done", fill=1, weight=15, began=now * 1000), dict(name="Build", state="running", fill=.4, weight=57.04, began=None)]
    see([chat(pct=62, nudge=True, beats=beats)], now + 82); (three, _), = told(); link = "https://pc.test.ts.net/nudge/Coffee#" + s.settings.key
    same(three["pulses"], [{"id": "Coffee", "computer": "", "title": "Coffee", "state": "working", "pct": 62, "point": "3. Render", "ends": (now + 540) * 1000, "bar": [[15, 1], [57.0, .4]], "nudge": link}]); same(three["at"], (now + 82) * 1000)
    for i in range(2): see([chat(state="needs", pct=62, beats=beats * 20)], now + 84 + 5 * i)
    said = {to: m["notification"] for to, m, _ in s.sent.all_sent if "notification" in m}; s.sent.all_sent.clear()
    same(([said[GOOGLE]["pulse"][k] for k in ("state", "bar", "nudge")], "pulse" in said[APPLE]), (["needs", [[1, .62]], ""], False))
    s.settings._kept.update(name="\u0928" * 40, others=[{"address": "https://" + AT, "name": "MacBook", "key": "m" * 32, "push": MAC["push"]}])   # (the fullest there can be)
    see([chat("%012d" % i, title="\u0928" * 200, point="\u092e" * 200, beats=beats * 12, nudge=True) for i in range(8)], now + 120); big = [m for to, m, _ in s.sent.all_sent if to == GOOGLE][-1]; told()
    assert len(json.dumps(big, ensure_ascii=False).encode()) < 3900, len(json.dumps(big)); same([len(p["bar"]) for p in big["going"]["pulses"]][::3], [1, 1]); same(len(big["going"]["pulses"]), 4); s.settings._kept.update(others=[])
    # One for each pulse: a Needs you takes the standing one's place, which has it back when the pulse goes on.
    pair = lambda state: [chat(pct=62, state=state), chat("Garden")]
    see(pair("working"), now + 141); told(); see(pair("needs"), now + 142); same([p["state"] for p in told()[-1][0]["pulses"]], ["needs", "working"])   # (not told yet: it may go straight on)
    see(pair("needs"), now + 147); (last, _), = told(); same([p["id"] for p in last["pulses"]], ["Garden"]); assert last["at"] == (now + 147) * 1000
    see([chat(pct=62, state="needs"), chat("Garden", state="done")], now + 150); same(told()[-1][0], None)
    see(pair("working"), now + 156); same([p["id"] for p in told()[-1][0]["pulses"]], ["Coffee", "Garden"])
    # With more than one computer each says which one it is about.
    s.settings.set_name("Studio PC"); s.settings.set_others([{"address": "https://" + AT, "name": "MacBook", "key": "m" * 32, "push": MAC["push"]}])
    see([chat(pct=70)], now + 171); one = told()[-1][0]; same((one["body"], one["pulses"][0]["computer"]), ("3. Render \u00b7 Studio PC", "Studio PC"))
    see([chat(pct=70), chat("Garden")], now + 182); same(told()[-1][0]["title"], "2 chats in progress on Studio PC"); s.settings.set_others([])
    # A long name gives way to what happened.
    same([push.named("Invoice templates for the spring market stall", w) for w in (" needs you", " \u00b7 75%")], ["Invoice templates\u2026 needs you", "Invoice templates for\u2026 \u00b7 75%"])
    same((push.named("Coffee", " is done"), len(push.named("x" * 80, " needs you")), len(push.named("x" * 80, " needs you", "\U0001F7E1"))), ("Coffee is done", 30, 29))
    see([chat(state="done"), chat("Garden", state="done")], now + 190); see([chat(state="done"), chat("Garden", state="done")], now + 195)
    assert all(going is None for going, _ in told())   # it goes when none works


@case
def the_live_bar_and_progress_each_have_a_switch_on_android(s):
    now, chat, see = told_of(s); s.sent.clear()
    def told(**wants):
        s.sent.add(dict(PHONE, link=GOOGLE, wants=dict({"needs": True, "done": True, "at": [50, 90]}, **wants))); s.sent.all_sent.clear(); nonlocal now; now += 1000; heard = []
        for i, (pct, state) in enumerate(((40, "working"), (51, "working"), (52, "working"), (52, "needs"), (52, "needs"))):
            see([chat(pct=pct, state=state, ends=(now + 9000) * 1000)], now + 30 * i)
            heard += [("going" in m and bool(m["going"]), bool((m.get("going") or {}).get("news")), m.get("notification", {}).get("title"), quiet) for _, m, quiet in s.sent.all_sent]; s.sent.all_sent.clear()
        see([], now + 200); see([], now + 230); s.sent.all_sent.clear(); return heard
    needs = [h for h in told(pct=False, marks=False)]; same(needs, [(False, False, "Coffee needs you", False)])                              # neither: only what else is on
    same(told(pct=False, marks=True), [(False, False, "Coffee \u00b7 51%", False)] + needs)                                                  # progress without the bar
    bar = told(pct=True, marks=False); same([h for h in bar if h[1] or not h[3]], needs); assert any(h[0] and h[3] for h in bar), bar        # the bar, without a sound
    both = told(pct=True, marks=True); same([h for h in both if h[1]], [(True, True, None, False)]); same([h[2] for h in both if h[2]], ["Coffee needs you"])   # one for the pulse: the bar itself is heard


@case
def a_message_reaches_the_push_service(s):
    got = []
    class Service(http.server.BaseHTTPRequestHandler):
        def do_POST(self):
            got.append((dict(self.headers), self.rfile.read(int(self.headers["Content-Length"])))); self.send_response(410 if "gone" in self.path else 201); self.send_header("Content-Length", "0"); self.end_headers()
        def log_message(self, *_): pass
    service = http.server.HTTPServer(("127.0.0.1", 0), Service); threading.Thread(target=service.serve_forever, daemon=True).start()
    settings = Settings(os.path.join(s.root, "home")); phones = Phones(os.path.dirname(settings.path), settings, lambda link: True); at = "http://127.0.0.1:%d/" % service.server_address[1]
    for path in ("ok", "gone"): phones.add(dict(PHONE, link=at + path))
    same([phones.send_to(p, {"notification": {"title": "Secret title"}}, "t") for p in phones.all()], [True, False])
    same([p["link"] for p in phones.all()], [at + "ok"])   # one that no longer listens is forgotten
    head, body = got[0]
    same((head["Content-Encoding"], head["Ttl"] if "Ttl" in head else head["TTL"], head["Urgency"], len(head["Topic"])), ("aes128gcm", "14400", "high", 32))
    assert head["Authorization"].startswith("vapid t=") and b"Secret" not in body
    service.shutdown(); service.server_close()


@case
def the_android_app_comes_with_this_computer_in_it_and_only_for_a_phone_that_has_the_key(s):
    s.serve(); s.open_outside(); name = "pc.test.ts.net"; key = s.settings.key; word, apk = "0f" * 16, "/pulsewise-go.apk"
    say = lambda what, with_key=key: s.status("/app", "POST", key=with_key, Host=name, body=json.dumps(what))[0]
    get = lambda w="?w=" + word, host=name: s.status(apk + w, Host=host)
    same([get("")[0], get()[0], say({"word": word}, "wrong"), get()[0], say({"word": "../x"}), say({"word": 1})], [404, 404, 403, 404, 400, 400])   # nobody gets one with a link in it unasked
    same(say({"word": word}), 200); code, body = get()
    link = "https://%s/#%s&w=%s" % (name, key, word); same((code, app.link_in(body)), (200, link))
    with open(os.path.join(server_file.PAGE, apk[1:]), "rb") as f: plain = f.read()
    same((app.link_in(plain), key.encode() in plain, zipfile.ZipFile(io.BytesIO(body)).testzip()), ("", False, None))        # the one everybody gets holds none, and stays as it was
    same([n for n in os.listdir(os.path.dirname(s.settings.path)) if n.endswith(".apk")], [])
    same(get("?w=" + "1f" * 16)[0], 404)
    # A word holds for a day, and is kept over a restart; a new code ends all of them.
    apps = s.feed.apps; now = time.time(); same((apps.may_fetch(word, now + 86000), apps.may_fetch(word, now + 87000)), (True, False)); same(Apps(os.path.dirname(s.settings.path)).may_fetch(word), True)
    for i in range(30): apps.note("%032x" % i, False)
    same((apps.may_fetch(word), apps.may_fetch("%032x" % 29)), (False, True)); say({"word": word}); s.feed.cut(); same(get()[0], 404)


@case
def the_page_hears_that_the_app_is_there_and_each_pulse_comes_once(s):
    s.serve(); s.open_outside(); word = "0f" * 16; phones = s.feed.notifier.phones; s.feed.apps.note(word, False)
    told = lambda: s.feed._snapshot()["apps"]
    web, own = dict(PHONE, link=GOOGLE, word=word, isApp=False), dict(PHONE, link=GOOGLE + "app", word=word, isApp=True); other = dict(PHONE, link=APPLE)
    same((told(), phones.add(web), phones.add(other)), ({}, True, True))
    s.feed.apps.note(word, True); same((told(), len(phones.all())), ({word: 1}, 2))                       # the app was opened there; its notifications aren't on yet
    same(phones.add(own), True); same((told(), sorted(p["link"] for p in phones.all())), ({word: 2}, sorted([own["link"], APPLE])))   # now they are: the browser's go
    same((phones.add(web), phones.add(own)), (False, True))
    s.feed.apps.note(word, False); same(told(), {word: 2})                                               # the page opened again doesn't make it forget
    phones.remove(own["link"]); same((told(), phones.add(web)), ({word: 1}, True))                       # taken off the phone: the browser may again
