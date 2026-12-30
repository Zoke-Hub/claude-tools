# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The tests' folders in the computer's temp folder: each is gone when its run ends, passed, failed or stopped, and what a killed run
left goes at the start of the next one.
Gives: folder, name (a beginning for tempfile's own), remove, stop."""
import atexit
import os
import re
import shutil
import signal
import subprocess
import sys
import tempfile
import time

# Every beginning the tests have used. Only folders with one of these are ever swept.
OURS = re.compile(r"go-(?:play|test|cpu|crowd|page|android)-(?:(\d+)-)?")
QUIET = 10 * 60     # seconds nothing in a folder may have changed before it is swept: another chat may be testing
_is_swept = False


def name(kind):
    """`go-<kind>-<this process>-`: who made a folder shows in its name. The first call sweeps."""
    global _is_swept
    if not _is_swept:
        _is_swept = True
        sweep()
    return "go-%s-%d-" % (kind, os.getpid())


def folder(kind):
    path = tempfile.mkdtemp(prefix=name(kind))
    atexit.register(remove, path)
    return path


def remove(path, within=90):
    """(Windows refuses while a program that was just closed still has a file open: a browser took 25 seconds on a busy computer.)"""
    end = time.monotonic() + within
    while os.path.isdir(path):
        shutil.rmtree(path, ignore_errors=True)
        if not os.path.isdir(path):
            return
        if time.monotonic() > end:
            return print("left behind: " + path, file=sys.stderr)
        time.sleep(0.2)


def stop(pid):
    """Ends a program the tests started, with everything it started itself."""
    if sys.platform == "win32":
        subprocess.run(["taskkill", "/T", "/F", "/PID", str(pid)], capture_output=True)
    else:
        try:
            os.kill(pid, signal.SIGTERM)
        except ProcessLookupError:
            pass


def sweep():
    for entry in list(os.scandir(tempfile.gettempdir())):
        made = OURS.match(entry.name)
        try:
            if made and _is_folder(entry) and not (made[1] and _runs(int(made[1]))) and _newest(entry.path) < time.time() - QUIET:
                # (Windows renames no folder a program still has a file open in: that one stays. Of two runs that sweep at once, one gets it.)
                os.rename(entry.path, entry.path + "-old")
                remove(entry.path + "-old")
        except OSError:
            pass


def _is_folder(entry):
    """A real one: no link, nor a junction on Windows."""
    return entry.is_dir(follow_symlinks=False) and not getattr(entry.stat(follow_symlinks=False), "st_file_attributes", 0) & 0x400


def _newest(path):
    newest = os.stat(path).st_mtime
    for at, _, names in os.walk(path):
        for one in [at] + [os.path.join(at, n) for n in names]:
            try:
                newest = max(newest, os.lstat(one).st_mtime)
            except OSError:
                pass
    return newest


def _runs(pid):
    if sys.platform != "win32":
        try:
            os.kill(pid, 0)
        except ProcessLookupError:
            return False
        except PermissionError:
            pass
        return True
    # (os.kill would end it here.)
    import ctypes
    windows, code = ctypes.WinDLL("kernel32"), ctypes.c_ulong()
    windows.OpenProcess.restype = ctypes.c_void_p
    handle = ctypes.c_void_p(windows.OpenProcess(0x1000, False, pid))
    if not handle:
        return False
    windows.GetExitCodeProcess(handle, ctypes.byref(code)); windows.CloseHandle(handle)
    return code.value == 259
