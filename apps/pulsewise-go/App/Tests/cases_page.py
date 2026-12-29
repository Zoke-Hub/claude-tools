# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Tests of what the page is told, and who may ask: the chats, the code page, the doors, the server itself.
Needs: setting.py."""
from setting import *   # noqa: F403


@case
def every_state_in_order(s):
    s.made.chat("d1", "Done first", busy=False, pct=100, done_ago=50, opened_ago=60)
    s.made.chat("d2", "Done last", busy=False, pct=100, done_ago=5, opened_ago=60)
    s.made.chat("w1", "Works, opened long ago", opened_ago=40)
    s.made.chat("w2", "Works, opened just now", opened_ago=1)
    s.made.chat("n", "Waits", needs=True, opened_ago=90)
    same(s.titles(), ["Waits", "Works, opened just now", "Works, opened long ago", "Done last", "Done first"])
    same([c["state"] for c in s.chats.read()], ["needs", "working", "working", "done", "done"])


@case
def figures_and_point(s):
    s.made.chat("a", pct=41.5, left=10, updated_ago=1)
    c = s.chats.read()[0]
    same((c["pct"], c["point"]), (42, "2. Second"))
    assert abs(c["ends"] - (time.time() * 1000 + 9 * 60_000)) < 3000, "counted from when the file was written"
    s.made.chat("a", needs=True)
    same(s.chats.read()[0]["ends"], None)
    s.made.chat("a", left=None, title="", segs=[])
    c = s.chats.read()[0]
    same((c["ends"], c["title"], c["point"], c["beats"]), (None, "Untitled chat", "", []))


@case
def quiet_for_two_minutes_is_gone(s):
    s.made.chat("a", "Quiet", updated_ago=1.9)
    s.made.chat("b", "Gone", updated_ago=2.1)
    same(s.titles(), ["Quiet"])


@case
def done_stays_until_a_phone_showed_it(s):
    s.made.chat("a", "This morning", busy=False, done_ago=60 * 11, opened_ago=60 * 12)
    s.made.chat("b", "Yesterday", busy=False, done_ago=60 * 13, opened_ago=60 * 14)
    s.made.chat("c", "Stopped by hand", busy=False, done_ago=1, stopped=True)
    s.made.chat("d", "Put away", busy=False, done_ago=10); s.made.opened("d", 20, archived=True)
    s.made.chat("e", "Opened on the computer", busy=False, done_ago=10, opened_ago=5)
    s.made.chat("f", "Works")
    now = time.time() * 1000; left = ["Works", "Opened on the computer", "This morning"]; same(s.titles(now=now), left)
    ids = {c["title"]: c["id"] for c in s.chats.read()}; s.chats.saw([ids["This morning"], ids["Works"], "odd"], now)
    same((s.titles(now=now + 29_000), s.titles(now=now + 31_000)), (left, left[:2]))
    s.chats.saw([ids["This morning"]], now + 20_000); same(s.titles(now=now + 31_000), left[:2])   # shown again: the first time counts
    again = Chats(s.made.chats, Opened(lambda: [s.made.records]), "salt", os.path.join(s.root, "seen.json")); same([c["title"] for c in again.read(now + 31_000)], left[:2])   # also after a restart
    s.made.chat("a", "This morning", busy=False, done_ago=1); same(s.titles(now=now + 31_000)[1], "This morning")   # it finished anew


@case
def a_phone_says_what_it_showed_and_names_the_computer(s):
    s.made.chat("a", "Done", busy=False, done_ago=1); s.serve(); at = s.port
    def ask(path, what, key=None):
        c = http.client.HTTPConnection("127.0.0.1", at, timeout=8); c.request("POST", path, json.dumps(what), {"X-Key": key or s.settings.key}); a = c.getresponse().status; c.close(); return a
    p = s.phone(); news = p.next(); same(ask("/seen", {"ids": [news["chats"][0]["id"]]}, "wrong"), 403); same(s.chats._saw, {})
    same([ask("/seen", w) for w in ({"ids": [news["chats"][0]["id"], 5]}, {"ids": 5}, [], {})], [200] * 4); same(len(s.chats._saw), 1)
    same(ask("/name", {"name": "x"}, "wrong"), 403); same([ask("/name", w) for w in ({"name": "  Studio \n PC " + "x" * 60}, {"name": 5}, [])], [200, 400, 400])
    same(p.until(lambda n: n["name"].startswith("Studio"))["name"], ("Studio PC " + "x" * 60)[:40]); ask("/name", {"name": " "}); same(p.until(lambda n: not n["name"].startswith("Studio"))["name"], computer.own_name()); p.close()


@case
def seen_to_finish_with_no_record(s):
    s.made.chat("a", "A")
    s.titles()
    s.made.chat("a", "A", busy=False)
    now = time.time() * 1000
    same(s.titles(now=now), ["A"])
    os.remove(os.path.join(s.made.records, "local_a.json"))
    same(s.titles(now=now + 7000), ["A"])
    same(s.titles(now=now + 9000), [])


@case
def half_written_keeps_the_last_good(s):
    s.made.chat("a", "Good", pct=10)
    s.titles()
    s.made.half("a")
    same(s.titles(), ["Good"])
    s.made.chat("a", "Better", pct=20)
    same(s.titles(), ["Better"])
    s.made.chat("b", "New"); s.made.half("b")
    same(s.titles(), ["Better"])


@case
def odd_files_do_no_harm(s):
    s.made.chat("a", "Good")
    for i, text in enumerate(["", "[]", "null", "{}", '{"session":1}', '{"session":"x","busy":true,"pct":"9","updated":1}', "\x00\x01"]):
        with open(os.path.join(s.made.chats, "odd%d.json" % i), "w") as f:
            f.write(text)
    s.made.chat("b", "Wild", pct=900, left=-5, segs=[None, 5, {"name": 7, "fill": 9, "state": "?", "weight": -4}])
    same(sorted(s.titles()), ["Good", "Wild"])
    wild = [c for c in s.chats.read() if c["title"] == "Wild"][0]
    same((wild["pct"], [(b["fill"], b["state"], b["weight"], b["parts"]) for b in wild["beats"]]), (100, [(1, "pending", 0, [])]))


@case
def no_key_wrong_key_old_key(s):
    s.made.chat("a", "Private title")
    s.serve()
    old = s.settings.key
    for key in (None, "", "wrong", old[:-1], old + "x", "\u00fcber".encode().decode("latin-1")):
        code, body = s.status("/live", key=key)
        same((code, body), (403, b""))
        same(s.status("/on", "POST", key=key)[0], 403)
    same(s.status("/live?key=" + old)[0], 403)
    s.settings.new_key()
    same(s.status("/live", key=old), (403, b""))
    p = s.phone(); same(p.next()["chats"][0]["title"], "Private title"); p.close()


@case
def new_code_cuts_off_an_open_phone(s):
    s.serve()
    p = s.phone(); p.next()
    began = time.monotonic()
    same(s.status("/code/new", "POST", here=s.settings.admin)[0], 200)
    same(p.next(), {"v": 1, "cut": True})
    same(p.next(), None)
    assert time.monotonic() - began < 1, "at once"


@case
def only_what_the_page_draws(s):
    s.made.chat("a", "Title")
    s.serve()
    p = s.phone(); news = p.next(); p.close()
    assert "secret" not in json.dumps(news).lower() and "local_" not in json.dumps(news)
    same(sorted(news), ["apps", "at", "chats", "kind", "name", "on", "page", "v", "version"])
    same(sorted(news["chats"][0]), ["ask", "beats", "ends", "finished", "id", "now", "nudge", "pct", "point", "state", "title"])


@case
def what_an_opened_beat_shows(s):
    part = {"name": "Header", "fill": .5, "state": "running", "count": "2 / 4 edits"}
    s.made.chat("a", segs=[{"name": "New", "fill": .5, "state": "running", "weight": 3, "began": 1000, "ended": None, "count": "2 / 4 edits", "parts": [part, "odd", {"state": "odd", "fill": 7}]},
                           {"name": "Old", "fill": 1, "state": "done", "weight": 1}, {"name": "Odd", "began": "x", "count": 5, "parts": 9}])
    new, old, odd = s.chats.read()[0]["beats"]
    same((new["began"], new["ended"], new["count"]), (1000, None, "2 / 4 edits"))
    same(new["parts"], [part, {"name": "", "fill": 1, "state": "pending", "count": ""}])
    same((old["began"], old["count"], old["parts"]), (None, "", []))
    same((odd["began"], odd["count"], odd["parts"]), (None, "", []))


@case
def an_answer_leaves_its_note_only_where_it_fits_the_question(s):
    opt = lambda *labels: [{"label": x, "note": ""} for x in labels]
    ask = lambda items, reply="", close=True, can=True: {"id": "q1", "items": items, "reply": reply, "canClose": close, "canAnswer": can}
    one, many = {"text": "Push  it?\n\n1. now", "isMulti": False, "options": opt("Push it", "Not yet")}, {"text": "Which?", "isMulti": True, "options": opt("A", "B", "C")}
    s.made.chat("a", "Asks", needs=True, question=ask([one, many])); s.made.chat("b", "Words", needs=True, question=ask([dict(one, options=[])], "yes, do", can=False))
    s.made.chat("c", "Card", needs=True, question=ask([one], close=False)); s.made.chat("d", "Works", question=ask([one])); s.made.chat("e", "Odd", needs=True, question={"id": 5, "items": "x"})
    s.serve(); chats = {c["title"]: c for c in s.chats.read()}
    same((chats["Works"]["ask"], chats["Odd"]["ask"], chats["Asks"]["ask"]["items"][0]["text"]), (None, None, "Push it?\n1. now"))
    notes = os.path.join(os.path.dirname(s.made.chats), "answers")
    def send(title, what, key=s.settings.key):
        c = http.client.HTTPConnection("127.0.0.1", s.port, timeout=8); c.request("POST", "/answer/" + chats[title]["id"], json.dumps(what), {"X-Key": key}); a = c.getresponse().status; c.close(); return a
    q = {"question": "q1"}
    for title, what in (("Asks", dict(q, picks=[[0]])), ("Asks", dict(q, picks=[[0, 1], [0]])), ("Asks", dict(q, picks=[[2], [0]])), ("Asks", dict(q, picks=[[True], [0]])), ("Asks", dict(q, picks=[[0], []])), ("Asks", dict(q, picks=[[0], [1, 1]])),
                        ("Asks", dict(q, isReply=True)), ("Asks", {"question": "q0", "picks": [[0], [0]]}), ("Asks", {}), ("Words", dict(q, picks=[[0]])), ("Card", dict(q, isClosed=True)), ("Works", dict(q, picks=[[0]])), ("Odd", dict(q, isClosed=True))):
        same((title, what, send(title, what)), (title, what, 409))
    same((send("Asks", dict(q, picks=[[0], [0]]), "wrong"), os.path.exists(notes)), (403, False))
    def note(name):
        with open(os.path.join(notes, "secret-session-%s.json" % name), encoding="utf-8") as f: n = json.load(f)
        same((n.pop("v"), n.pop("session"), abs(n.pop("at") - time.time() * 1000) < 5000), (1, "secret-session-" + name, True)); return n
    # (Only what was pressed is in it, none of the words that came along.)
    same((send("Asks", dict(q, picks=[[1], [0, 2]], text="rm -rf")), note("a")), (200, dict(q, picks=[[1], [0, 2]])))
    same((send("Words", dict(q, isReply=True)), note("b")), (200, dict(q, isReply=True))); same((send("Words", dict(q, isClosed=True)), note("b")), (200, dict(q, isClosed=True)))
    same((send("Card", dict(q, picks=[[0]])), note("c")), (200, dict(q, picks=[[0]])))


@case
def nudge_leaves_its_note_for_the_right_chat_only(s):
    s.made.chat("a", "Works"); s.made.chat("b", "Waits", needs=True); s.made.chat("c", "Old one", canNudge=False); s.made.chat("d", "Finished", busy=False, done_ago=1)
    s.serve(); p = s.phone(); chats = {c["title"]: c for c in p.next()["chats"]}
    same({t: c["nudge"] for t, c in chats.items()}, {"Works": True, "Waits": False, "Old one": False, "Finished": False})
    notes = os.path.join(os.path.dirname(s.made.chats), "nudges")
    press = lambda which, key=s.settings.key: s.status("/nudge/" + which, "POST", key=key)[0]
    same([press(chats[t]["id"]) for t in ("Waits", "Old one", "Finished")] + [press("../../x"), press("")], [409] * 5)
    same(press(chats["Works"]["id"], "wrong"), 403)
    assert not os.path.exists(notes)
    same(press(chats["Works"]["id"]), 200)
    same(os.listdir(notes), ["secret-session-a.json"])
    with open(os.path.join(notes, "secret-session-a.json")) as f: note = json.load(f)
    same((note["v"], note["session"], abs(note["at"] - time.time() * 1000) < 3000), (1, "secret-session-a", True))
    s.live_runs = False; s.feed._follow_live(); same(press(chats["Works"]["id"]), 409)
    p.close()


@case
def a_change_within_two_seconds_on_two_phones(s):
    s.made.chat("a", "One")
    s.serve()
    phones = [s.phone(), s.phone()]
    for p in phones: p.next()
    same(s.feed.phones, 2)
    began = time.monotonic()
    s.made.chat("a", "Two")
    for p in phones: p.until(lambda n: n["chats"][0]["title"] == "Two", 2)
    assert time.monotonic() - began < 2
    phones[0].close()
    s.made.chat("a", "Three")
    phones[1].until(lambda n: n["chats"][0]["title"] == "Three", 2)
    phones[1].close()


@case
def a_sign_of_life_when_nothing_changes(s):
    s.serve()
    p = s.phone(); first = p.next()
    began = time.monotonic(); second = p.next(); took = time.monotonic() - began
    assert 4 < took < 6.5 and second["at"] > first["at"], took
    p.close()


@case
def off_shows_nothing_until_live_is_started(s):
    s.made.chat("a", "Hidden")
    s.serve(is_on=False)
    p = s.phone(); news = p.next()
    same((news["on"], news["chats"]), (False, []))
    same(s.status("/on", "POST", key=s.settings.key)[0], 200)
    same(p.until(lambda n: n["on"])["chats"][0]["title"], "Hidden")
    s.live_runs = False
    same(p.until(lambda n: not n["on"])["chats"], [])
    p.close()
    s.has_live = False
    same((s.status("/on", "POST", key=s.settings.key)[0], s.status("/code/on", "POST", here=s.settings.admin)[0]), (503, 503))


@case
def on_only_while_pulsewise_live_runs(s):
    s.serve(is_on=False)
    for is_on in (True, False, True):
        s.live_runs = is_on; s.feed._follow_live(); same(s.feed.is_on, is_on)


@case
def the_code_says_what_was_asked_for(s):
    s.serve()
    ask = lambda more="": json.loads(s.status("/code/state" + more, here=s.settings.admin)[1])
    plain, other = ask(), ask("?name")
    assert plain["link"].endswith("/#" + s.settings.key) and other["link"].endswith(".local:%d/#%s" % (s.port, s.settings.key)), other["link"]
    same(plain["qr"], qr.rows(plain["link"]))
    # The same rows as the maker this one replaced, which phones have read for months.
    same(hashlib.sha256("".join(qr.rows("http://192.168.1.23:47610/#" + "aB3_" * 8)).encode()).hexdigest()[:16], "34bf80437f5801a8")


@case
def other_websites_get_nothing(s):
    s.serve()
    key, here = s.settings.key, s.settings.admin
    good = "127.0.0.1:%d" % s.port
    same(s.status("/live", key=key, Host="evil.example")[0], 403)
    same(s.status("/", Host="evil.example:%d" % s.port)[0], 403)
    same(s.status("/live", key=key, Host=good, Origin="http://evil.example")[0], 403)
    same(s.status("/live", key=key, Host=good, Sec_Fetch_Site="cross-site")[0], 403)
    same(s.status("/on", "POST", key=key, Host=good, Origin="null")[0], 403)
    same(s.status("/code/new", "POST", here=here, Host="evil.example")[0], 403)
    same(s.status("/live", key=key, Host=good, Origin="http://" + good)[0], 200)
    # The page itself holds nothing private, and may be opened from a link.
    same(s.status("/", Host=good, Sec_Fetch_Site="cross-site", Sec_Fetch_Mode="navigate")[0], 200)
    same(s.status("/main.js", Host=good, Sec_Fetch_Site="cross-site", Sec_Fetch_Mode="no-cors")[0], 403)
    assert s.ask("/")[0].getheader("Access-Control-Allow-Origin") is None


@case
def the_code_page_needs_this_computer(s):
    s.serve()
    same(s.status("/code/state")[0], 404)
    same(s.status("/code/state", here=s.settings.key)[0], 404)
    same(s.status("/code/new", "POST", key=s.settings.key)[0], 403)
    code, body = s.status("/code/state", here=s.settings.admin)
    same(code, 200)
    assert json.loads(body)["link"].endswith("/#" + s.settings.key)
    # Asked for by this computer's name on the network, as a phone would: not there.
    name = socket.gethostname().split(".")[0].lower() + ".local"
    same(s.status("/code/state", here=s.settings.admin, Host=name)[0], 404)
    same(s.status("/code", Host=name)[0], 404)
    same(s.status("/code")[0], 200)


@case
def only_its_own_files(s):
    s.serve()
    for path in ("/../go/settings.py", "/..%2fgo%2fsettings.py", "/settings.json", "/style.css/..", "/page/index.html"):
        same(s.status(path)[0], 404)
    for how in ("PUT", "DELETE", "OPTIONS"):
        same(s.status("/", how)[0], 403 if how == "OPTIONS" else 501)
    for path in ("/", "/style.css", "/link.js", "/draw.js", "/main.js", "/icon-180.png", "/icon-done.png", "/icon-needs.png", "/icon.svg"):
        code, body = s.status(path)
        assert code == 200 and body, path
        assert b"http://" not in body.replace(b"http://www.w3.org", b"") and b"https://" not in body, path + " asks the internet for something"


@case
def a_phone_that_leaves_is_let_go_at_once(s):
    s.serve()
    for _ in range(30):
        p = s.phone(); assert p.next(); p.close()
    time.sleep(0.5)
    same(s.feed.phones, 0)
    p = s.phone(); assert p.next(); same(s.feed.phones, 1); p.close()


@case
def the_program_itself_runs_once_and_quits(s):
    program, home = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "pulsewise_go.py"), os.path.join(s.root, "home")
    kept = Settings(home)
    with socket.socket() as free:
        free.bind(("127.0.0.1", 0)); kept._kept["port"] = free.getsockname()[1]
    kept._save()
    run = [sys.executable, program, "--home", home, "--chats", s.made.chats, "--only", "127.0.0.1", "run"]
    first = subprocess.Popen(run)
    try:
        for _ in range(50):
            if pulsewise_go.ask(kept, "GET", "/code/state"): break
            time.sleep(0.1)
        same(subprocess.run(run, timeout=8).returncode, 0)   # a second one sees the first and stops
        same(first.poll(), None)
        same(subprocess.run([sys.executable, program, "--home", home, "quit"], timeout=8).returncode, 0)
        same(first.wait(5), 0)
    finally:
        first.kill()


@case
def the_door_from_anywhere_needs_its_name_and_key(s):
    s.made.chat("a", "Private title"); s.serve(); home = s.port; s.open_outside(); name, key = "pc.test.ts.net", s.settings.key
    same(s.status("/", Host=name)[0], 200)
    same([s.status(p, Host=h)[0] for p, h in (("/", "127.0.0.1"), ("/", "evil.example"), ("/live", name))], [403, 403, 403])
    same([s.status("/live", key=k, Host=name)[0] for k in ("wrong", key)], [403, 200])
    same(s.status("/live", key=key, Host=name, Origin="https://evil.example")[0], 403)
    same(s.status("/live", key=key, Host=name, Origin="https://" + name)[0], 200)
    # Nothing of the code page, whatever it is asked for by.
    for path in ("/code", "/code.js", "/code/state"):
        for host in (name, "127.0.0.1", "localhost"):
            assert s.status(path, here=s.settings.admin, Host=host)[0] in (403, 404), (path, host)
    same([s.status("/code/" + what, "POST", here=s.settings.admin, Host=name)[0] for what in ("new", "quit", "on", "away", "home", "name")], [403] * 6)
    same(s.settings.key, key)
    s.port = home; same(s.status("/", Host=name)[0], 403)   # and that name doesn't open the home door


@case
def the_code_is_for_anywhere_once_set_up(s):
    s.serve(); home = s.port; s.open_outside(); s.port = home
    ask = lambda more="": json.loads(s.status("/code/state" + more, here=s.settings.admin)[1])
    same((ask()["link"], ask()["isAnywhere"]), ("https://pc.test.ts.net/#" + s.settings.key, True))
    assert ask("?home")["link"].startswith("http://") and ".local" in ask("?name")["link"] and not ask("?home")["isAnywhere"]
    assert "away from home" in ask()["words"] and "this Wi-Fi" in ask("?home")["words"]


@case
def the_app_starts_with_the_key_only_for_who_has_it(s):
    s.serve(); s.open_outside(); ask = lambda k: json.loads(s.status("/app.webmanifest?k=" + k, Host="pc.test.ts.net")[1])["start_url"]
    same((ask(s.settings.key), ask("wrong"), ask("")), ("/#" + s.settings.key, "/", "/"))


@case
def many_can_wait_at_the_door(s):
    """An app that opens or updates asks for all its files together: none is refused, also while the computer is slow to answer."""
    from go.server import Server
    s.serve(); door = Server(("127.0.0.1", 0), s.settings, None); waiting = []
    try:
        for _ in range(60):
            c = socket.socket(); c.settimeout(0.3); waiting.append(c); c.connect(door.server_address)
    finally:
        [c.close() for c in waiting]; door.server_close()


@case
def a_file_somebody_reads_is_saved_all_the_same(s):
    from go import computer
    path = os.path.join(s.root, "kept.json"); open(path, "w").close(); open(path + ".tmp", "w").close()
    reader = open(path); threading.Timer(0.3, reader.close).start(); computer.put(path + ".tmp", path); same(os.path.exists(path + ".tmp"), False)


@case
def the_server_comes_back(s):
    s.made.chat("a", "Still here")
    s.serve()
    port, key = s.port, s.settings.key
    p = s.phone(); p.next()
    s.stop()
    same(p.next(), None)
    s.serve(port=port)
    same(s.settings.key, key)
    p = s.phone(); same(p.next()["chats"][0]["title"], "Still here"); p.close()


@case
def nothing_in_the_chats_is_touched(s):
    s.made.chat("a"); s.made.chat("b", busy=False, done_ago=3, opened_ago=9)
    look = lambda: {f: (os.stat(os.path.join(s.made.chats, f)).st_mtime_ns, open(os.path.join(s.made.chats, f)).read()) for f in os.listdir(s.made.chats)}
    before = look()
    s.serve()
    p = s.phone(); p.next(); time.sleep(0.6); p.close()
    same(look(), before)
    same(sorted(os.listdir(s.root)), ["chats", "home", "records"])


@case
def no_reading_while_no_phone_looks(s):
    s.serve()
    reads = []
    real = s.chats.read
    s.chats.read = lambda *a, **k: reads.append(1) or real(*a, **k)
    time.sleep(1); same(len(reads), 0)
    p = s.phone(); p.next(); time.sleep(0.7)
    assert reads
    p.close()
