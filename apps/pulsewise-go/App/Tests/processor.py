# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""How much processor time the server takes with this computer's real chats and one phone looking: python Tests/processor.py [seconds]
It answers on this computer only, and shows no titles."""
import http.client
import os
import sys
import threading
import time

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from go import computer, server as server_file   # noqa: E402
from go.chats import Chats                       # noqa: E402
from go.feed import Feed                         # noqa: E402
from go.opened import Opened                     # noqa: E402
from go.settings import Settings                 # noqa: E402
import leftovers                                 # noqa: E402

seconds = float(sys.argv[1]) if len(sys.argv) > 1 else 40
progress = os.path.expanduser("~/.claude/progress")
settings = Settings(leftovers.folder("cpu"))
settings._kept["port"] = 0
feed = Feed(Chats(os.path.join(progress, "chats"), Opened(os.path.join(progress, "live-settings.json"))), settings, computer.live_is_running)
server = server_file.serve(settings, feed, "127.0.0.1")
threading.Thread(target=server.serve_forever, daemon=True).start()
feed.start()
print("PulseWise Live runs: %s, so Go is %s" % (computer.live_is_running(), "on" if feed.is_on else "off"))


def share(what):
    cpu, wall = time.process_time(), time.monotonic()
    time.sleep(seconds / 2)
    print("%s: %.2f%% of one processor core" % (what, 100 * (time.process_time() - cpu) / (time.monotonic() - wall)), flush=True)


share("no phone")
feed.is_on = True
link = http.client.HTTPConnection("127.0.0.1", server.server_address[1])
link.request("GET", "/live", headers={"X-Key": settings.key})
answer = link.getresponse()
got = []
threading.Thread(target=lambda: [got.append(line) for line in iter(answer.readline, b"")], daemon=True).start()
share("one phone")
print("%d snapshots, %d bytes each; states: %s" % (len(got), len(got[-1]), [c["state"] for c in feed._now]))
