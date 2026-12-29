#!/usr/bin/env python3
# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
# Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features or redesigns.
"""PulseWise Go, by Zoke: this computer's PulseWise pulses on a phone, over the home Wi-Fi.

  pulsewise_go.py code        shows the code to scan (and starts PulseWise Go when it isn't running)
  pulsewise_go.py install     copies it to ~/.claude/pulsewise-go, and starts it; from then on PulseWise Live does
  pulsewise_go.py uninstall   stops it and takes it away again
  pulsewise_go.py away        sets it up for away from home, with notifications (also on the code page, and in PulseWise Live's menu)
  pulsewise_go.py home        back to the home Wi-Fi only
  pulsewise_go.py keep-tailscale on|off   whether Tailscale opens at the sign-in and stays open, or opens and closes with PulseWise Live
  pulsewise_go.py run         the waiting helper itself (what PulseWise Live has the system start)
  pulsewise_go.py quit        stops the helper until PulseWise Live starts again

Needs: Python 3.9 or newer, nothing else."""
import argparse
import os
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
import webbrowser

from go import computer
from go.away import Away
from go.beside import Beside
from go.chats import Chats
from go.door import Door
from go.feed import Feed
from go.opened import Opened
from go.server import serve
from go.settings import HOME, Settings

PROGRESS = os.path.expanduser("~/.claude/progress")
HERE = os.path.dirname(os.path.abspath(__file__))


def run(args):
    settings = Settings(args.home)
    chats = args.chats or os.path.join(PROGRESS, "chats")
    feed = Feed(Chats(chats, Opened(), settings.key, os.path.join(args.home, "seen.json")), settings, computer.live_is_running, computer.start_live)
    for _ in range(12):   # the one that just stopped may hold the port a moment longer
        try:
            server = serve(settings, feed, args.only or "")
            break
        except OSError:
            if ask(settings, "GET", "/code/state"):
                return 0   # one is running already
            time.sleep(0.5)
    else:
        print("Port %d is in use by another program." % settings.port, file=sys.stderr)
        return 1
    settings.reread_keep()   # (after the door is open: from here on the command asks this helper)
    door = Door(settings, feed)
    server.away = Away(settings, door)
    if settings.public:
        door.open(settings.public)
        if settings.is_named:
            server.away.follow_name()
    feed.kind = computer.kind()
    feed.on_live = Beside(settings).follow
    feed.start()
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    feed.stop()
    server.server_close()
    door.close(is_for_good=False)
    return 0


def ask(settings, how, path):
    """Asks the running helper something; None when none runs."""
    request = urllib.request.Request("http://127.0.0.1:%d%s" % (settings.port, path), method=how, headers={"X-Here": settings.admin})
    try:
        with urllib.request.build_opener(urllib.request.ProxyHandler({})).open(request, timeout=3) as answer:
            return answer.read()
    except (OSError, urllib.error.URLError):
        return None


def code(args):
    settings = Settings(args.home)
    if not ask(settings, "GET", "/code/state"):
        quiet = {"creationflags": 0x00000008 | 0x00000200} if computer.IS_WINDOWS else {"start_new_session": True}
        subprocess.Popen([computer.quiet_python(), os.path.join(HERE, "pulsewise_go.py"), "--home", args.home, "run"], cwd=HERE, close_fds=True,
                         stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, **quiet)
        for _ in range(40):
            time.sleep(0.25)
            if ask(settings, "GET", "/code/state"):
                break
        else:
            print("PulseWise Go didn't start. Run it by hand to see why: pulsewise_go.py run", file=sys.stderr)
            return 1
    # (Live knows the usual place only; the setup names that one too, in its own way of writing it.)
    if os.path.realpath(args.home) != os.path.realpath(HOME) or not computer.show_in_live():
        webbrowser.open("http://127.0.0.1:%d/code#%s" % (settings.port, settings.admin))
    return 0


def is_at_the_door(settings):
    try:
        socket.create_connection(("127.0.0.1", settings.port), 1).close()
        return True
    except OSError:
        return False


def stop(settings, within=30):
    """Asked until nobody is at the door: beside a program that takes the whole processor the helper can be slow to hear it."""
    end = time.monotonic() + within
    while is_at_the_door(settings) and time.monotonic() < end:
        ask(settings, "POST", "/code/quit")
        time.sleep(0.25)


def swap(fresh, app, within=60):
    """The new copy takes the old one's place, or nothing changes. (The one that just stopped can hold its folder some seconds more.)"""
    old = app + ".old"
    shutil.rmtree(old, ignore_errors=True)
    for end in [time.monotonic() + within]:
        while os.path.exists(app):
            try:
                os.replace(app, old)
            except OSError:
                if time.monotonic() > end:
                    return False
                time.sleep(0.25)
    os.replace(fresh, app)
    shutil.rmtree(old, ignore_errors=True)
    return True


def start(home):
    """Has the system start the copy that is in its place. (Noted first: the helper reads its settings once, as it starts.)"""
    Settings(home).note_sign_in(not computer.live_starts_us())
    computer.set_startup(os.path.join(home, "app", "pulsewise_go.py"), True)


def install(args):
    settings, app = Settings(args.home), os.path.join(args.home, "app")
    stop(settings)
    if os.path.abspath(HERE) != os.path.abspath(app):
        fresh = app + ".new"
        shutil.rmtree(fresh, ignore_errors=True)
        shutil.copytree(HERE, fresh, ignore=shutil.ignore_patterns("Tests", "__pycache__"))
        if not swap(fresh, app):
            start(args.home)
            print("Something still uses the old copy, so it stays as it was. Try again in a minute.", file=sys.stderr)
            return 1
    computer.set_entry(os.path.join(app, "pulsewise_go.py"), True)
    try:
        start(args.home)
    except OSError as e:
        print("PulseWise Go is in its place, but it didn't start: %s\nRun the same install once more." % e, file=sys.stderr)
        return 1
    print("PulseWise Go is installed. Open it from the %s to see the code." % ("Start menu" if computer.IS_WINDOWS else "Applications folder in your home folder"))
    return 0


def away(args):
    """The code page shows how it goes, as it opens pages the person has to see."""
    if code(args) or ask(Settings(args.home), "POST", "/code/away") is None:
        return 1
    print("Go on in the window that opened: PulseWise Go shows each step there.")
    return 0


def home_only(args):
    if ask(Settings(args.home), "POST", "/code/home") is None:
        print("PulseWise Go isn't running. Open it first.", file=sys.stderr)
        return 1
    print("PulseWise Go works on the home Wi-Fi only.")
    return 0


def keep_tailscale(args):
    """Tailscale opens at the sign-in and stays open when PulseWise Live closes, or comes and goes with it again. The helper is told; where none
    runs, it finds it written down. With --unless-set, what was said on this computer before stays: for a setup that runs this each time."""
    if args.how is None or not os.path.exists(os.path.join(args.home, "app", "pulsewise_go.py")):
        print("Say on or off: pulsewise_go.py keep-tailscale on" if args.how is None else "PulseWise Go isn't installed here.", file=sys.stderr)
        return 1
    if args.unless_set and Settings(args.home).has_said_keep:
        args.how = "on" if Settings(args.home).keeps_tailscale else "off"
    end = time.monotonic() + 20
    while ask(Settings(args.home), "POST", "/code/keep-tailscale/" + args.how) is None:
        if not is_at_the_door(Settings(args.home)):
            Settings(args.home).keep_tailscale(args.how == "on")
            if not is_at_the_door(Settings(args.home)):   # (one that opens its door now reads it after that)
                break
        elif time.monotonic() > end:
            print("PulseWise Go didn't answer. Run the same once more.", file=sys.stderr)
            return 1
        time.sleep(0.25)
    print("Tailscale opens at the sign-in, and stays open when PulseWise Live closes." if args.how == "on" else "Tailscale opens and closes with PulseWise Live.")
    return 0


def uninstall(args):
    if Settings(args.home).public and ask(Settings(args.home), "POST", "/code/home") is None and computer.tailscale():
        computer.call([computer.tailscale(), "funnel", "--https=443", "off"])
    computer.set_startup(os.path.join(args.home, "app", "pulsewise_go.py"), False)
    computer.set_entry(os.path.join(args.home, "app", "pulsewise_go.py"), False)
    stop(Settings(args.home))
    if Settings(args.home).tailscale.get("entry"):
        computer.open_at_sign_in(args.home, False)
    computer.back_at_sign_in(args.home)
    shutil.rmtree(args.home, ignore_errors=True)
    print("PulseWise Go is gone from this computer.")
    return 0


def main():
    words = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    words.add_argument("do", choices=["code", "install", "uninstall", "away", "home", "keep-tailscale", "run", "quit"])
    words.add_argument("how", nargs="?", choices=["on", "off"], help="for keep-tailscale")
    words.add_argument("--unless-set", action="store_true", help="for keep-tailscale: what was said on this computer before stays")
    words.add_argument("--home", default=HOME, help=argparse.SUPPRESS)
    words.add_argument("--chats", help=argparse.SUPPRESS)     # (tests: a folder of made-up chats)
    words.add_argument("--only", help=argparse.SUPPRESS)      # (tests: this address only)
    args = words.parse_args()
    if args.do == "quit":
        return stop(Settings(args.home)) or 0
    return {"code": code, "install": install, "uninstall": uninstall, "away": away, "home": home_only, "keep-tailscale": keep_tailscale, "run": run}[args.do](args)


if __name__ == "__main__":
    sys.exit(main())
