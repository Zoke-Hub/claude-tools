# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The server's tests, with made-up chats on this computer's own address only: python Tests/test_server.py
Needs: cases_page.py, cases_phones.py, cases_computers.py (each notes its tests in setting.py's CASES)."""
import sys

import cases_page        # noqa: F401
import cases_phones      # noqa: F401
import cases_computers   # noqa: F401
from setting import CASES, Setting


def main():
    # python Tests/test_server.py 1/4: a quarter of them. (Each has a folder and a port of its own, so the quarters can run side by side.)
    part, parts = map(int, (sys.argv[1] if len(sys.argv) > 1 else "1/1").split("/"))
    failed, ran = 0, 0
    for i, f in enumerate(CASES, 1):
        if i % parts != part % parts:
            continue
        ran += 1
        try:
            with Setting() as s:
                f(s)
            print("%d/%d pass  %s" % (i, len(CASES), f.__name__.replace("_", " ")), flush=True)
        except Exception as e:   # noqa: BLE001
            failed += 1
            print("%d/%d FAIL  %s: %s: %s" % (i, len(CASES), f.__name__.replace("_", " "), type(e).__name__, e), flush=True)
    print("%d pass, %d fail" % (ran - failed, failed))
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
