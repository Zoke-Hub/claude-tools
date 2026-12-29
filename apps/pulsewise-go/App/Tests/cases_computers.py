# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Tests of the computer itself and the person's others: certificates, updates, finding each other, Tailscale, names.
Needs: setting.py."""
from setting import *   # noqa: F403
import plistlib

from go import beside   # (after setting.py, which says where go is)


@case
def a_certificate_this_computer_lacks_is_fetched_once(s):
    phones, tried, learned = Phones(os.path.join(s.root), Settings(os.path.join(s.root, "home"))), [], []
    phones.add(dict(PHONE, link=APPLE)); real = computer.learn_certificates
    def post(request):
        tried.append(request.full_url)
        if not learned: raise urllib.error.URLError(ssl.SSLCertVerificationError(1, "unable to get local issuer certificate"))
        return True
    phones._post = post
    try:
        computer.learn_certificates = lambda host: bool(learned.append(host)) or True
        same((phones.send_to(phones.all()[0], {}, "hello"), len(tried), learned), (True, 2, ["web.push.apple.com"]))
        learned.clear(); tried.clear(); computer.learn_certificates = lambda host: False   # it can't be had: nothing is sent, and it is still checked
        same((phones.send_to(phones.all()[0], {}, "hello"), len(tried)), (False, 1))
    finally: computer.learn_certificates = real
    same(computer.trust().verify_mode, ssl.CERT_REQUIRED)


@case
def an_update_takes_the_old_ones_place_whole_or_not_at_all(s):
    app, fresh = os.path.join(s.root, "app"), os.path.join(s.root, "app.new")
    for folder, words in ((app, "old"), (fresh, "new")):
        os.makedirs(folder)
        with open(os.path.join(folder, "a.txt"), "w") as f: f.write(words)
    def now():
        with open(os.path.join(app, "a.txt")) as f: return f.read()
    if os.name == "nt":   # (one that runs in the folder holds it, on Windows)
        holds = subprocess.Popen([sys.executable, "-c", "print(1, flush=True); input()"], cwd=app, stdin=subprocess.PIPE, stdout=subprocess.PIPE); holds.stdout.readline()
        same((pulsewise_go.swap(fresh, app, .6), now()), (False, "old"))
        threading.Timer(.6, holds.communicate, (b"\n",)).start()
    same((pulsewise_go.swap(fresh, app, 5), now(), sorted(n for n in os.listdir(s.root) if n.startswith("app"))), (True, "new", ["app"]))


@case
def a_slow_helper_is_asked_until_it_stops(s):
    s.serve(); heard = []; real = pulsewise_go.ask; settings = type("S", (), {"port": s.server.server_address[1], "admin": s.settings.admin})()
    def ask(*what):   # (too busy to hear it the first two times)
        heard.append(what[1:])
        if len(heard) > 2: real(*what); s.stop()   # (the program itself lets go of its door once it has stopped)
    pulsewise_go.ask = ask
    try: pulsewise_go.stop(settings, 10)
    finally: pulsewise_go.ask = real
    same((heard[:3], pulsewise_go.is_at_the_door(settings)), ([("POST", "/code/quit")] * 3, False))


@case
def the_persons_computers_find_each_other(s):
    s.serve(); s.open_outside(); s.net["others"] = [(AT, "100.1.1.1", True), ("phone.test.ts.net", "100.1.1.2", True), ("off.test.ts.net", "100.1.1.3", False)]
    s.answers.update({AT: MAC, "phone.test.ts.net": None}); s.around.look(); same([c["address"] for c in s.settings.others], ["https://" + AT])
    a, c = s.ask("/live", key=s.settings.key, Host="pc.test.ts.net"); news = json.loads(a.readline()); c.close(); same((news["address"], news["others"]), ("https://pc.test.ts.net", [{"address": "https://" + AT, "name": "MacBook", "key": "m" * 32}]))
    s.answers[AT] = None; s.around.look(); same(len(s.settings.others), 1)                      # asleep: still known, also after a restart
    same(len(Settings(os.path.dirname(s.settings.path)).others), 1)
    s.answers[AT] = False; s.around.look(); same(s.settings.others, [])                          # no PulseWise Go there any more
    s.answers[AT] = dict(MAC, was=["laptop.test.ts.net", "evil.example", 5]); s.around.look(); same(s.settings.others[0]["was"], ["laptop.test.ts.net"])
    moved = []; s.around.on_move = lambda: moved.append(1); [s.around.look() for s.net["name"] in ("pc.test.ts.net", "", "pc.other.ts.net", "den.test.ts.net")]; same(moved, [1])
    s.answers[AT] = MAC; s.around.look(); s.net["others"] = []; s.around.look(); same(s.settings.others, [])   # it left the account
    s.port = s.server.server_address[1]; p = s.phone(); same("others" in p.next(), False); p.close()       # nothing of them over the home network's open http


@case
def only_the_same_person_is_told(s):
    s.serve(); s.open_outside(); ask = lambda **h: s.status("/mine", Host="pc.test.ts.net", **h)
    same(ask(Tailscale_User_Login="me@example.com")[0], 404)   # (not known yet who this is)
    s.around.look(); same([ask(**h)[0] for h in ({}, {"Tailscale_User_Login": "you@example.com"}, {"Tailscale_User_Login": ""}, {"Tailscale_User_Login": "me@example.com", "Tailscale_Funnel_Request": "?1"})], [404] * 4)
    code, body = ask(Tailscale_User_Login="me@example.com"); same((code, json.loads(body)["key"]), (200, s.settings.key))
    s.port = s.server.server_address[1]; same(s.status("/mine", Tailscale_User_Login="me@example.com")[0], 404)


@case
def a_new_code_counts_on_every_computer(s):
    s.serve(); s.open_outside(); s.net["others"], s.answers[AT] = [(AT, "100.1.1.1", True)], dict(MAC); s.sent.add(dict(PHONE, link=APPLE)); old = s.settings.key
    s.around.look(); same((s.settings.key, len(s.sent.all())), (old, 1))
    s.answers[AT] = dict(MAC, since=int(time.time() * 1000) + 60_000); s.around.look(); fresh = s.settings.key; assert fresh != old; same(s.sent.all(), [])
    s.around.look(); same(s.settings.key, fresh)   # once, also when that computer's clock is ahead
    same(s.settings.since, s.answers[AT]["since"]); s.settings.new_key(); assert s.settings.since < s.answers[AT]["since"] or s.settings.made > s.settings.since - 1


@case
def a_page_from_the_other_computer_may_ask(s):
    s.serve(); s.open_outside(); name = "pc.test.ts.net"; s.settings.set_others([dict(address="https://" + AT, **{k: MAC[k] for k in ("name", "key", "push")})])
    def ask(origin, how="GET", path="/live", key=s.settings.key):
        a, c = s.ask(path, how, key=key, Host=name, Origin=origin, Sec_Fetch_Site="cross-site"); got = a.status, a.headers.get("Access-Control-Allow-Origin"); c.close(); return got
    same([ask("https://" + AT), ask("https://" + AT, "OPTIONS", key=None), ask("https://" + AT, key="wrong")], [(200, "https://" + AT), (204, "https://" + AT), (403, "https://" + AT)])
    same([ask(o, how) for o in ("https://evil.test.ts.net", "http://" + AT, "null") for how in ("GET", "OPTIONS")], [(403, None)] * 6)
    a, c = s.ask("/", Host=name); policy = a.headers["Content-Security-Policy"]; c.close(); assert "connect-src 'self' https://*.test.ts.net;" in policy, policy


@case
def notifications_for_a_page_from_the_other_computer(s):
    s.serve(); s.open_outside(); theirs = crypt.b64(crypt.public(int(MAC["push"], 16))); page = "https://%s/#%s" % (AT, "m" * 32); ask = dict(PHONE, link=APPLE, signer=theirs, page=page)
    same(s.sent.add(ask), False)                                                               # a key nobody here knows
    s.settings.set_others([dict(address="https://" + AT, **{k: MAC[k] for k in ("name", "key", "push")})]); same(s.sent.add(ask), True)
    same([s.sent.add(dict(ask, page=p)) for p in ("https://evil.example/#" + "m" * 32, "http" + page[5:], page + "&x", 5)], [False] * 4)
    chat = {"id": "c1", "title": "Coffee", "state": "working", "pct": 10, "point": "", "ends": None, "finished": None, "beats": []}; see = s.feed.notifier.see
    see([chat], 1); see([dict(chat, state="done")], 2); see([dict(chat, state="done")], 7); said = s.sent.all_sent[-1][1]; same((said["notification"]["navigate"], "app_badge" in said), (page + "&chat=c1&on=pc.test.ts.net", False))
    same(sorted(s.settings.signers().values()), sorted([s.settings.push_key, int(MAC["push"], 16)]))


class Steps(away.Away):
    """The set-up with nothing really installed, opened or switched."""
    def __init__(self, settings, door, state="NeedsLogin", has_it=False, refuses=""):
        super().__init__(settings, door); self.did, self.shown, self.tail, self.has_it, self.refuses, self.taken = [], [], state, has_it, refuses, "{}"
    def _show(self, link): self._link = link; self.shown.append(link)
    def _open_it(self): self.did.append(["open"])
    def _wait(self, is_so, sorry, seconds=away.PATIENCE): self.waits = getattr(self, "waits", {}); self.waits.setdefault(self._step, seconds); return super()._wait(is_so, sorry, seconds)
    def _call(self, command):
        self.did.append(command[1:3])
        if "install" in command: self.has_it = self.refuses != "install"
        return subprocess.CompletedProcess(command, 1 if self.refuses in command else 0, self.taken, "")
    def _talk(self, command, sorry):
        self.did.append(command[1:3]); self._show("https://login.tailscale.com/" + command[1])
        if self.refuses in command: raise away.Failed(sorry)
        self.tail = "Running"


@case
def tailscale_is_asked_as_a_command(s):
    # The Mac's app answers a helper only when it is told so. This one behaves the same, on every system.
    said = '{"BackendState":"Running","Self":{"DNSName":"mac.test.ts.net.","UserID":1}}'; tool = os.path.join(s.made.root, "tailscale.cmd" if os.name == "nt" else "tailscale")
    with open(tool, "w") as f:
        f.write('@if "%TAILSCALE_BE_CLI%"=="1" (echo ' + said + ') else (echo The GUI failed to start)\n' if os.name == "nt" else "#!/bin/sh\n[ \"$TAILSCALE_BE_CLI\" = 1 ] && echo '" + said + "' || echo The GUI failed to start\n")
    os.chmod(tool, 0o755); kept = os.environ.pop("TAILSCALE_BE_CLI", None)
    try:
        same((computer.tailnet_state(tool), computer.public_name(tool)), ("Running", "mac.test.ts.net")); same("GUI" in computer.call([tool, "funnel"]).stdout, False)
        a, real, seen = away.Away(None, None), subprocess.Popen, []
        same("GUI" in a._call([tool, "serve"]).stdout, False)
        away.subprocess.Popen = lambda *x, **how: seen.append(how["env"].get("TAILSCALE_BE_CLI")) or real(*x, **how)
        try: a._talk([tool, "up"], "")
        finally: away.subprocess.Popen = real
        same(seen, ["1"]); same("TAILSCALE_BE_CLI" in os.environ, False)   # nothing else is told so: opening the app would fail
    finally:
        if kept: os.environ["TAILSCALE_BE_CLI"] = kept


@case
def set_up_for_away_step_by_step(s):
    s.serve(port=pair()); door = Door(s.settings, s.feed); real = {n: getattr(computer, n) for n in ("tailscale", "tailnet_state", "public_name", "tailnet")}; opened = away.urllib.request.urlopen
    def go(**how):
        a = Steps(s.settings, door, **how); computer.tailscale = lambda: "tailscale" if a.has_it else None; computer.tailnet_state = lambda tool: a.tail; computer.public_name = lambda tool: "pc.test.ts.net"; computer.tailnet = lambda: None
        away.urllib.request.urlopen = lambda *x, **y: contextlib.nullcontext(type("A", (), {"status": 200})()); s.server.away = a
        same(json.loads(s.status("/code/state", here=s.settings.admin)[1])["away"]["step"], "off"); s.status("/code/away", "POST", here=s.settings.admin); within(5, lambda: not a._is_busy); return a, a.state()
    try:
        if os.name == "nt":
            a, now = go(refuses="install"); same((now["step"], "press Yes" in now["words"], s.settings.public), ("failed", True, ""))
            a, now = go(); same((now["step"], [d[0] for d in a.did], a.shown), ("on", ["install", "up", "serve", "funnel"], ["https://login.tailscale.com/up", "https://login.tailscale.com/funnel"]))
            state = json.loads(s.status("/code/state", here=s.settings.admin)[1]); same((state["isAnywhere"], state["link"].split("#")[0], s.feed.notifier is not None), (True, "https://pc.test.ts.net/", True))
            s.port = s.settings.port + 1; same(s.status("/", Host="pc.test.ts.net")[0], 200); s.port -= 1                 # the door is open at once
            s.status("/code/home", "POST", here=s.settings.admin); same((a.state()["step"], s.settings.public, s.feed.notifier, a.did[-1]), ("off", "", None, ["funnel", "--https=443"]))
        a, now = go(has_it=True, state="Running", refuses="funnel"); same((now["step"], "Enable Funnel" in now["words"], [d[0] for d in a.did]), ("failed", True, ["serve", "funnel"]))   # signed in already: its name is left alone
        # A new one that has to be opened, allowed and signed in first: it waits for the person, and says what to do.
        a = Steps(s.settings, door, "", True); s.settings.on_name = lambda: None; computer.tailscale = lambda: "tailscale"; computer.tailnet_state = lambda tool: a.tail; a.start(); time.sleep(1.3)
        same((a.state()["step"], a.did, a.waits), ("permit", [["open"]], {"permit": away.PATIENCE})); a.tail = "Running"; within(5, lambda: not a._is_busy); same(a.state()["step"], "on"); a.home()
        a = Steps(s.settings, door, "Running", True); a.taken = json.dumps({"Web": {"pc.test.ts.net:443": {"Handlers": {"/": {"Proxy": "http://127.0.0.1:3000"}}}}}); a.start(); within(5, lambda: not a._is_busy)
        same((a.state()["step"], "left it alone" in a.state()["words"], s.settings.public), ("failed", True, ""))
    finally:
        door.close(); away.urllib.request.urlopen = opened
        for n, f in real.items(): setattr(computer, n, f)


@case
def the_code_page_is_asked_of_live_where_that_can_show_it(s):
    if not computer.IS_WINDOWS: return
    import ctypes
    real = computer.live_is_running, computer.start_live, computer.LIVE_BELL; kernel = ctypes.WinDLL("kernel32"); kernel.CreateEventW.restype = ctypes.c_void_p
    kernel.WaitForSingleObject.argtypes, kernel.CloseHandle.argtypes = [ctypes.c_void_p, ctypes.c_ulong], [ctypes.c_void_p]
    computer.LIVE_BELL = "Local\\PulseWise Go test %d" % os.getpid(); computer.live_is_running = lambda: True; began = time.monotonic()
    try:
        same((computer.show_in_live(), time.monotonic() - began < 1), (False, True))                    # an older Live has no bell: the browser, at once
        bell = kernel.CreateEventW(None, False, False, computer.LIVE_BELL)
        same((computer.show_in_live(), kernel.WaitForSingleObject(bell, 0)), (True, 0))                 # it rang
        computer.live_is_running = lambda: False; computer.start_live = lambda: False; same(computer.show_in_live(), False)   # no Live on this computer
        kernel.CloseHandle(bell)
    finally: computer.live_is_running, computer.start_live, computer.LIVE_BELL = real


@case
def the_steps_words_are_whole_on_both_systems(s):
    with open(os.path.join(server_file.PAGE, "away-steps.json"), encoding="utf-8") as f: words = json.load(f)
    for system, first in (("mac", 5), ("windows", 3)):
        lines = words[system]; order = [w for line in lines for w in line["when"]]
        same((len(lines), sorted(set(order), key=order.index)), (first, ["install", "permit", "signin", "allow", "open"]))   # every step of away.py is told, in its order
        assert all(line["name"] and line["do"] for line in lines) and not [k for line in lines for k in line if k not in ("name", "when", "do", "linked", "wait")]
    assert "only the menu bar" in [line for line in words["mac"] if line["name"] == "Menu bar only"][0]["do"]
    same(away.lines(), words["windows" if computer.IS_WINDOWS else "mac"])


@case
def its_name_in_tailscale_is_the_one_given_here(s):
    same([computer.plain(n) for n in ("myDesktop", "Sam\u2019s Mac mini", "  Bj\u00f6rn's  PC! ", "\u0928\u092e")], ["mydesktop", "sams-mac-mini", "bjorns-pc", ""])
    s.serve(port=pair()); door = Door(s.settings, s.feed); real = {n: getattr(computer, n) for n in ("tailscale", "tailnet_state", "public_name", "tailnet")}; opened = away.urllib.request.urlopen
    net = {"name": "old.test.ts.net"}; computer.tailscale, computer.tailnet_state, computer.public_name, computer.tailnet = lambda: "tailscale", lambda tool: "Running", lambda tool: net["name"], lambda: None
    away.urllib.request.urlopen = lambda *x, **y: contextlib.nullcontext(type("A", (), {"status": 200})())
    class Named(Steps):
        def _call(self, command):
            if command[1] == "set": net["name"] = command[2].partition("=")[2] + ".test.ts.net"
            return super()._call(command)
    try:
        a = s.server.away = Named(s.settings, door, "Running", True); door.open("old.test.ts.net"); same(a.state()["wish"], computer.plain(s.settings.name)); s.settings._kept["name"] = "Old"; same(a.state()["wish"], "")
        s.settings.set_name("Studio PC"); within(5, lambda: s.settings.public == "studio-pc.test.ts.net" and not a._is_busy)   # by itself, as no phone has the page from here
        same([c[0] for c in a.did], ["funnel", "set", "serve", "funnel"]); same((a.state()["step"], a.state()["wish"], s.feed.notifier is not None), ("on", "", True))
        net["name"] = "studio-pc-1.test.ts.net"; s.settings._kept["public"] = net["name"]; same(a.state()["wish"], "")                                                       # another one had it already
        # A phone that has the page from here: only when the person says so.
        port, s.port = s.port, s.port + 1; line, link = s.ask("/live", key=s.settings.key, Host=net["name"]); line.readline(); link.close(); assert a.state()["waits"].startswith("Open PulseWise Go"), a.state()   # (an older page can't follow)
        line, link = s.ask("/live?follows", key=s.settings.key, Host=net["name"]); line.readline(); link.close(); s.port = port; same(s.settings.has_phone, True)
        a.did.clear(); s.settings.set_name("Den"); time.sleep(.3); same((a.did, a.state()["wish"], a.state()["hasPhone"]), ([], "den", True))
        s.status("/code/address", "POST", here=s.settings.admin); within(5, lambda: s.settings.public == "den.test.ts.net" and not a._is_busy); same((s.settings.was[0], a.state()["wish"]), ("studio-pc-1.test.ts.net", ""))
        # The page a phone has from the old address may still ask, and its notifications open there.
        s.port += 1; got = []
        for o in ("studio-pc-1", "old", "evil"): line, link = s.ask("/live?follows", key=s.settings.key, Host="den.test.ts.net", Origin="https://%s.test.ts.net" % o, Sec_Fetch_Site="cross-site"); got.append((line.status, line.status == 200 and json.loads(line.readline())["address"])); link.close()
        s.port = port; same(got, [(200, "https://den.test.ts.net")] * 2 + [(403, False)])
        # Another computer that would turn such a page away goes first.
        s.settings.note_phone(True); s.settings.set_others([{"address": "https://" + AT, "name": "MacBook", "key": "m" * 32, "push": MAC["push"]}]); s.settings.set_name("Loft"); assert "MacBook first" in a.state()["waits"]
        a.did.clear(); a.follow_name(is_sure=True); time.sleep(.2); same(a.did, []); s.settings.set_others([dict(s.settings.others[0], v=2)]); same(a.state()["waits"], "")
        # Renamed in Tailscale itself: the address goes along.
        net["name"] = "attic.test.ts.net"; a.follow_tailscale(); within(5, lambda: s.settings.public == "attic.test.ts.net" and not a._is_busy); same(s.settings.was[0], "den.test.ts.net")
        s.settings.note_phone(); s.settings.new_key(); same(s.settings.has_phone, False)
    finally:
        door.close(); away.urllib.request.urlopen = opened
        for n, f in real.items(): setattr(computer, n, f)


@case
def an_update_on_a_mac_waits_for_the_old_one(s):
    # (A made-up launchctl: the old helper is there for two more looks, and the first start is refused all the same.)
    did, looks, starts = [], [0, 0, 5], [5, 0]; home, uid = {n: os.environ.get(n) for n in ("HOME", "USERPROFILE")}, getattr(os, "getuid", None)
    def run(command, **_):
        did.append(command[1]); code = {"print": looks, "bootstrap": starts}.get(command[1], [0]); code = code.pop(0) if len(code) > 1 else code[0]
        return subprocess.CompletedProcess(command, code, "", "Bootstrap failed: 5: Input/output error" if code else "")
    os.environ.update(HOME=s.root, USERPROFILE=s.root); os.getuid = lambda: 501
    try:
        computer._set_agent("/x/pulsewise_go.py", True, True, run, lambda _: None); same(did, ["bootout", "print", "print", "print", "bootstrap", "bootstrap"])
        path = os.path.join(s.root, "Library", "LaunchAgents", computer.AGENT + ".plist"); assert os.path.exists(path)
        starts[:] = [5]
        try: computer._set_agent("/x/pulsewise_go.py", True, True, run, lambda _: None); raise AssertionError("it says nothing")
        except OSError as e: assert "Bootstrap failed" in str(e), e
        same(did.count("bootstrap"), 7); computer._set_agent("/x/pulsewise_go.py", False, False, run, lambda _: None); same(os.path.exists(path), False)
        starts[:] = [0]; asks = lambda: [k for k in ("RunAtLoad", "KeepAlive") if k in plistlib.load(open(path, "rb"))]
        computer._set_agent("/x/pulsewise_go.py", True, True, run, lambda _: None); same((did[-1], asks()), ("bootstrap", ["RunAtLoad", "KeepAlive"]))
        computer._set_agent("/x/pulsewise_go.py", True, False, run, lambda _: None); same((did[-1], asks()), ("kickstart", []))     # started now, and not at the next sign-in
    finally:
        for n, v in home.items(): os.environ.pop(n, None) if v is None else os.environ.__setitem__(n, v)
        if uid: os.getuid = uid
        else: del os.getuid


@case
def what_kind_of_computer_it_is(s):
    says = lambda model: computer.kind_of("Hardware:\n\n    Hardware Overview:\n\n      Model Name: %s\n      Model Identifier: Mac14,3\n" % model)
    same([says("Mac mini"), says("MacBook Pro"), says("iMac"), computer.kind_of("")], ["mini", "laptop", "pc", "pc"])
    assert computer.kind() in ("pc", "laptop", "mini")


class Beside(beside.Beside):
    """Tailscale coming and going with PulseWise Live, on a made-up computer: `app` is the process of its window, `state` what its service says."""
    def __init__(self, settings, app=0, state="", by_itself=False):
        self.app, self.state, self.did, self.outlives = app, state, [], False
        self.real = {n: getattr(computer, n) for n in ("tailscale", "tailnet_state", "tailscale_app", "open_tailscale", "close_tailscale", "opened_by_itself", "call", "live_version", "leave_sign_in", "keep_from_sign_in", "open_at_sign_in")}
        self.sign_in = []; computer.open_at_sign_in = lambda folder, is_on: self.sign_in.append(is_on) or is_on
        self.live, self.asides = (0, 9, 9), []; computer.live_version = lambda: self.live
        computer.leave_sign_in, computer.keep_from_sign_in = lambda script: self.did.append(script), lambda folder, seen: self.asides.append(seen) or 41
        computer.tailscale, computer.tailnet_state, computer.tailscale_app = lambda: "tailscale", lambda tool: self.state, lambda: self.app
        computer.opened_by_itself, computer.open_tailscale, computer.close_tailscale, computer.call = lambda pid: by_itself, self.opens, self.closes, self.calls
        super().__init__(settings, last_words=0.3, patience=3)

    def opens(self): self.did.append("open"); self.app, self.state = 77, "Stopped" if self._settings.tailscale.get("isDown") else "Running"
    def closes(self, pid): self.did.append("close"); self.app, self.state = 0, "Running" if self.outlives else ""
    def calls(self, command): self.did.append(command[1]); self.state = {"up": "Running", "down": "Stopped"}[command[1]]

    def after(self, is_live, seconds=1.2):
        """What it did once PulseWise Live had started or closed."""
        self.did = []; self.follow(is_live); time.sleep(seconds); return self.did

    def __enter__(self): return self
    def __exit__(self, *_):
        for n, f in self.real.items(): setattr(computer, n, f)


def kept_settings(s, **tailscale):
    s.settings = Settings(os.path.join(s.root, "home")); s.settings.set_public("pc.test.ts.net"); s.settings.note_tailscale(**tailscale); return s.settings


@case
def tailscale_opens_and_closes_with_live(s):
    with Beside(kept_settings(s)) as b:
        same((b.after(False), b.after(True), b.after(True)), ([], ["open"], []))                      # once, when Live starts
        same(b.after(False), ["close"]); same(b.after(True), ["open"])
        b.did = []; b.follow(False); time.sleep(0.1); b.follow(True); time.sleep(0.8); same(b.did, [])   # Live was back at once (an update of Claude)
        s.settings.set_public(""); same(b.after(False), ["close"]); same(b.after(True), [])            # only at home: closed as it was opened, not opened again


@case
def a_tailscale_of_the_persons_own_is_left_alone(s):
    with Beside(kept_settings(s), app=5, state="Running") as b: same((b.after(True), b.after(False)), ([], []))         # opened by hand
    with Beside(kept_settings(s), app=5, state="Stopped") as b: same((b.after(True), b.after(False)), ([], []))         # switched off by hand: it stays off
    with Beside(kept_settings(s), app=5, state="Running", by_itself=True) as b: same((b.after(True), b.after(False)), ([], []))   # there before PulseWise Go was


@case
def one_installed_for_the_phones_closes_though_windows_opened_it(s):
    with Beside(kept_settings(s, isOurs=True), app=5, state="Running", by_itself=True) as b:
        same(b.after(False), [])                                                                  # the sign-in: Live is still to come
        same((b.after(True), b.after(False)), ([], ["close"]))
    with Beside(kept_settings(s, isOurs=True), app=5, state="Running") as b: same((b.after(True), b.after(False)), ([], []))      # the person opened it


@case
def one_that_goes_on_without_its_window_is_switched_off_and_on(s):
    with Beside(kept_settings(s)) as b:
        b.outlives = True
        same((b.after(True), b.after(False, 7)), (["open"], ["close", "down"])); same(s.settings.tailscale["isDown"], True)
        same(b.after(True), ["open", "up"]); same(Settings(os.path.join(s.root, "home")).tailscale, {"pid": 77, "isDown": False})   # kept over a restart


@case
def a_helper_that_was_away_as_live_closed_still_closes_tailscale(s):
    with Beside(kept_settings(s, pid=5), app=5, state="Running") as b: same(b.after(False), ["close"])


@case
def beside_is_told_as_live_starts_and_closes(s):
    s.serve(is_on=False); told = []; s.feed.stop(); feed = Feed(s.chats, s.settings, lambda: s.live_runs, s.start_live, every=0.2); feed.on_live = told.append
    try:
        feed.start(); s.live_runs = True; within(6, lambda: len(told) > 1); s.live_runs = False; within(6, lambda: len(told) > 2); same(told, [False, True, False])
    finally: feed.stop()


@case
def the_helper_leaves_the_sign_in_once_live_starts_it(s):
    kept_settings(s).note_sign_in(True); script = os.path.join(s.root, "home", "app", "pulsewise_go.py")
    with Beside(s.settings, app=5, state="Running") as b:
        b.live = (0, 9, 8); same((b.after(True), s.settings.is_at_sign_in), ([], True))              # too old to start it
        b.live = (0, 9, 9); same((b.after(True), s.settings.is_at_sign_in), ([script], False)); same(b.after(True), [])
        same(b.asides, [])                                                                        # a Tailscale of the person's own opens as they have it
    def refused(script): raise OSError("Access is denied.")
    s.settings.note_sign_in(True)
    with Beside(s.settings) as b: computer.leave_sign_in = refused; same((b.after(True), s.settings.is_at_sign_in), (["open"], True))   # Tailscale opens all the same
    with Beside(kept_settings(s, isOurs=True)) as b:
        b.after(True); b.after(True); same((b.asides, s.settings.tailscale["aside"]), ([None, 41], 41))


@case
def tailscales_shortcut_is_put_aside_and_back(s):
    if not computer.IS_WINDOWS: return
    link, tool, kept = os.path.join(s.root, "StartUp.lnk"), os.path.join(s.root, "tailscale.exe"), os.path.join(s.root, "Tailscale.lnk")
    app, real = os.path.join(s.root, "tailscale-ipn.exe"), {n: getattr(computer, n) for n in ("_at_sign_in", "_this_persons", "tailscale")}
    def write(path, words="link"):
        with open(path, "w") as f: f.write(words)
    try:
        mine = os.path.join(s.root, "mine.lnk"); computer._at_sign_in, computer._this_persons, computer.tailscale = lambda: link, lambda: mine, lambda: tool
        write(app); os.utime(app, (1000, 1000)); same(computer.keep_from_sign_in(s.root, None), None)              # none there
        write(link); same(computer.keep_from_sign_in(s.root, None), 1000); same((os.path.exists(link), os.path.exists(kept)), (False, True))
        write(link); same(computer.keep_from_sign_in(s.root, 1000), 1000); same(os.path.exists(link), True)        # the person put it back
        os.utime(app, (2000, 2000)); same(computer.keep_from_sign_in(s.root, 1000), 2000); same(os.path.exists(link), False)   # a new version did
        computer.back_at_sign_in(s.root); same(open(link).read(), "link")
        write(link, "newer"); computer.back_at_sign_in(s.root); same((open(link).read(), os.path.exists(mine)), ("newer", False))
        computer._at_sign_in = lambda: os.path.join(s.root, "none", "StartUp.lnk")                                  # taken from there, and nothing may be put there
        computer.back_at_sign_in(s.root); same(open(mine).read(), "link"); same((computer.keep_from_sign_in(s.root, 0), os.path.exists(mine)), (2000, False))
        computer._at_sign_in = lambda: link
        remove, os.remove = os.remove, lambda path: (_ for _ in ()).throw(PermissionError(path))                    # not this person's to change
        try: same(computer.keep_from_sign_in(s.root, None), None); same(os.path.exists(link), True)
        finally: os.remove = remove
    finally:
        for n, f in real.items(): setattr(computer, n, f)


@case
def lives_version_is_read_from_the_app_itself(s):
    real = computer.LIVE
    try:
        if computer.IS_WINDOWS:
            computer.LIVE = os.path.expandvars(r"%SystemRoot%\System32\notepad.exe"); assert computer.live_version() >= (10, 0), computer.live_version()
            computer.LIVE = os.path.join(s.root, "none.exe"); same((computer.live_version(), computer.live_starts_us()), ((), False))
    finally: computer.LIVE = real


@case
def a_tailscale_that_is_kept_stays_open_as_live_closes(s):
    with Beside(kept_settings(s)) as b:
        s.settings.keep_tailscale(True); same((b.after(True), b.after(False), b.state), (["open"], [], "Running"))
        same((b.after(True), b.after(False)), ([], []))                                              # again and again
        s.settings.keep_tailscale(False); same((b.after(True), b.after(False)), ([], ["close"]))     # switched off again: it closes as before
    with Beside(kept_settings(s, pid=5), app=5, state="Running") as b: s.settings.keep_tailscale(True); same(b.after(False), [])   # the helper was restarted meanwhile
    with Beside(s.settings, app=5, state="Stopped") as b: same((b.after(True), b.after(False)), ([], []))   # switched off by hand: it stays off
    same(Settings(s.settings.path.rpartition(os.sep)[0]).keeps_tailscale, True)


def _keeps(home, *words):
    out = io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
        code = pulsewise_go.keep_tailscale(type("Args", (), {"home": home, "how": words[0] if words else None, "unless_set": "--unless-set" in words}))
    return code, len(out.getvalue().strip().splitlines()), Settings(home).keeps_tailscale


@case
def keeping_tailscale_is_said_to_the_helper_or_written_down(s):
    s.serve(); home = os.path.join(s.root, "home"); s.settings._kept["port"] = s.port; s.settings._save(); app = os.path.join(home, "app"); same(_keeps(home, "on"), (1, 1, False))   # not installed
    os.makedirs(app); open(os.path.join(app, "pulsewise_go.py"), "w").close()
    same(_keeps(home), (1, 1, False)); same((_keeps(home, "on"), _keeps(home, "on"), s.settings.keeps_tailscale), ((0, 1, True), (0, 1, True), True))
    s.settings.set_name("Attic"); same(Settings(home).keeps_tailscale, True)                       # what the helper saves next keeps it
    told = []; s.feed.on_live = told.append; _keeps(home, "on"); same(told, [True])                # and beside.py hears of it at once
    same((_keeps(home, "off"), s.settings.keeps_tailscale), ((0, 1, False), False))
    s.server.shutdown(); s.server.server_close(); same((_keeps(home, "on"), s.settings.keeps_tailscale), ((0, 1, True), False))   # no helper: written down


@case
def one_that_was_starting_finds_what_was_written_down(s):
    home = os.path.join(s.root, "home"); starting = Settings(home); Settings(home).keep_tailscale(True); same(starting.keeps_tailscale, False)
    starting.reread_keep(); starting.set_name("Attic"); same(Settings(home).keeps_tailscale, True)


@case
def a_no_on_this_computer_outlasts_the_setup(s):
    s.serve(); home = os.path.join(s.root, "home"); s.settings._kept["port"] = s.port; s.settings._save(); os.makedirs(os.path.join(home, "app"))
    open(os.path.join(home, "app", "pulsewise_go.py"), "w").close(); same(s.settings.has_said_keep, False)
    same(_keeps(home, "on", "--unless-set"), (0, 1, True)); same(_keeps(home, "off"), (0, 1, False))    # the setup's first run; then the person's no
    same(_keeps(home, "on", "--unless-set"), (0, 1, False)); s.settings.reread_keep(); same(s.settings.keeps_tailscale, False)
    same(_keeps(home, "on"), (0, 1, True))


@case
def a_kept_tailscale_opens_at_the_sign_in_too(s):
    with Beside(kept_settings(s, isOurs=True, aside=41)) as b:
        s.settings.keep_tailscale(True); b.after(True); same((b.sign_in, b.asides, s.settings.tailscale["aside"]), ([True], [], 0))
        b.after(False); same(b.sign_in, [True, True]); s.settings.keep_tailscale(False); b.after(True); same((b.sign_in, b.asides), ([True, True, False], [0]))
        b.after(True); same(len(b.sign_in), 3)                                                        # none of its own there: nothing to take away
    s.settings.keep_tailscale(True); s.settings.set_public("")
    with Beside(s.settings) as b: same(b.after(True), ["open"])                                        # also where the phones reach it at home only


@case
def the_entry_that_opens_tailscale_at_the_sign_in(s):
    if computer.IS_WINDOWS: assert os.path.isdir(os.path.dirname(computer._own_at_sign_in())) and computer._own_at_sign_in().endswith("\\Tailscale (PulseWise Go).lnk")
    link, own, real = os.path.join(s.root, "StartUp.lnk"), os.path.join(s.root, "agents", "own"), {n: getattr(computer, n) for n in ("_at_sign_in", "_own_at_sign_in", "_this_persons", "tailscale", "IS_WINDOWS", "_powershell")}
    did = []
    def made(*lines): did.append(lines); os.makedirs(os.path.dirname(own), exist_ok=True); open(own, "w").close()
    try:
        computer._at_sign_in, computer._own_at_sign_in, computer.tailscale, computer._powershell, computer._this_persons = lambda: link, lambda: own, lambda: os.path.join(s.root, "tailscale.exe"), made, lambda: os.path.join(s.root, "mine.lnk")
        computer.IS_WINDOWS = True
        open(os.path.join(s.root, "Tailscale.lnk"), "w").close()
        computer.open_at_sign_in(s.root, True); same((os.path.exists(link), did), (True, []))           # its own goes back to its place
        os.remove(link); os.remove(os.path.join(s.root, "Tailscale.lnk"))
        computer.open_at_sign_in(s.root, True); computer.open_at_sign_in(s.root, True); same((len(did), os.path.exists(own)), (1, True)); assert "--autostart" in did[0][2]
        open(link, "w").close(); computer.open_at_sign_in(s.root, True); same(os.path.exists(own), False)   # never both
        os.remove(link); open(computer._this_persons(), "w").close(); same((computer.open_at_sign_in(s.root, True), len(did)), (False, 1))   # one of the person's own does it
        computer.IS_WINDOWS = False
        computer.open_at_sign_in(s.root, True)
        with open(own, "rb") as f: same(plistlib.load(f)["ProgramArguments"], ["/usr/bin/open", "-g", "-a", "Tailscale"])
        computer.open_at_sign_in(s.root, False); computer.open_at_sign_in(s.root, False); same(os.path.exists(own), False)
        computer.tailscale = lambda: None; computer.open_at_sign_in(s.root, True); same(os.path.exists(own), False)   # no Tailscale here
    finally:
        for n, f in real.items(): setattr(computer, n, f)
