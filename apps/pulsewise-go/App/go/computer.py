# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What differs between Windows and the Mac, and what the computer knows about itself: its addresses, whether PulseWise Live runs,
starting that, and what the system starts by itself or when asked: PulseWise Go's helper, and Tailscale.
Gives: put, trust, learn_certificates, own_name, plain, address, local_name, own_hosts, is_home, live_is_running, start_live, show_in_live, tailscale, tailscale_app, open_tailscale, close_tailscale, opened_by_itself, keep_from_sign_in, back_at_sign_in, open_at_sign_in, as_command, call, tailnet, tailnet_state, public_name, quiet_python, live_starts_us, set_startup, leave_sign_in, set_entry."""
import csv
import ctypes
import functools
import ipaddress
import json
import os
import plistlib
import re
import shlex
import shutil
import signal
import socket
import ssl
import struct
import subprocess
import sys
import time
import unicodedata

TASK = "PulseWise Go"
AGENT = "com.zoke.pulsewisego"
IS_WINDOWS = os.name == "nt"
QUIET = 0x08000000 if IS_WINDOWS else 0   # (no console window)
APPLE_CERTIFICATES = "/etc/ssl/cert.pem"
LIVE = os.path.expanduser("~/.claude/apps/PulseWise Live/PulseWise Live.exe")
LIVE_MAC = ("~/Applications/PulseWise Live.app", "/Applications/PulseWise Live.app")
STARTS_US = (0, 9, 9)   # the first PulseWise Live that starts this helper itself
LIVE_BELL = "Local\\PulseWise Live code"   # (rung, Live for Windows opens the code page in its own window)


def trust():
    """Whom to believe on the internet: the certificates this computer has now."""
    known = ssl.create_default_context()
    # (Python from python.org knows none on a Mac until a script of its own is run: the Mac's own do.)
    if sys.platform == "darwin" and not known.get_ca_certs() and os.path.exists(APPLE_CERTIFICATES):
        known.load_verify_locations(APPLE_CERTIFICATES)
    return known


def learn_certificates(host):
    """Windows gets a certificate it trusts only when one of its own programs first needs it, and Python doesn't ask it to: its curl
    does, by visiting. Says whether that went well."""
    if not IS_WINDOWS:
        return False
    try:
        return subprocess.run([os.path.expandvars(r"%SystemRoot%\System32\curl.exe"), "-s", "-o", "NUL", "-m", "8", "https://%s/" % host],
                              creationflags=0x08000000, stdin=subprocess.DEVNULL, capture_output=True).returncode == 0
    except OSError:
        return False


@functools.lru_cache(maxsize=None)
def own_name():
    """The computer's name as the person knows it."""
    if sys.platform == "darwin":
        name = subprocess.run(["/usr/sbin/scutil", "--get", "ComputerName"], capture_output=True, text=True).stdout.strip()
        if name:
            return name
    return socket.gethostname().split(".")[0]


def plain(name):
    """A name as Tailscale can use it: small letters, digits and lines between them."""
    letters = unicodedata.normalize("NFKD", re.sub("['\u2019]", "", name)).encode("ascii", "ignore").decode().lower()
    return re.sub("[^a-z0-9]+", "-", letters).strip("-")[:60].strip("-")


def address():
    """This computer's address on the home network: the one it would reach the rest of the world from. Nothing is sent."""
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        try:
            s.connect(("192.0.2.1", 9))   # an address kept for examples
            return s.getsockname()[0]
        except OSError:
            return "127.0.0.1"


def local_name():
    """The name that stays the same when the address changes (not every phone finds it)."""
    return socket.gethostname().split(".")[0].lower() + ".local"


def own_hosts():
    """What a request may call this computer: anything else is another website's name pointed here."""
    plain = socket.gethostname().split(".")[0].lower()
    return {"127.0.0.1", "localhost", address(), plain, plain + ".local"}


def is_home(ip):
    """On this computer or its own network, never from the internet."""
    try:
        a = ipaddress.ip_address(ip)
    except ValueError:
        return False
    return a.is_loopback or a.is_link_local or (a.is_private and not a.is_unspecified)


def live_is_running():
    if IS_WINDOWS:
        kernel = ctypes.WinDLL("kernel32", use_last_error=True)
        kernel.OpenMutexW.restype, kernel.CloseHandle.argtypes = ctypes.c_void_p, [ctypes.c_void_p]
        handle = kernel.OpenMutexW(0x00100000, False, "Local\\PulseWise Live")
        if handle:
            kernel.CloseHandle(handle)
        return bool(handle)
    return subprocess.run(["/usr/bin/pgrep", "-x", "PulseWiseLive"], stdout=subprocess.DEVNULL).returncode == 0


def start_live():
    """Says whether PulseWise Live is here to start; it takes a moment to come up."""
    if not IS_WINDOWS:
        return subprocess.run(["/usr/bin/open", "-g", "-b", "com.zoke.pulsewiselive"], stderr=subprocess.DEVNULL).returncode == 0
    if not os.path.exists(LIVE):
        return False
    # (Through Explorer, so it is a program of its own and stays when PulseWise Go stops.)
    subprocess.Popen(["explorer.exe", os.path.normpath(LIVE)])
    return True


def live_version():
    """The numbers of the PulseWise Live on this computer; () where there is none."""
    if not IS_WINDOWS:
        for app in map(os.path.expanduser, LIVE_MAC):
            try:
                with open(app + "/Contents/Info.plist", "rb") as f:
                    return tuple(int(n) for n in re.findall(r"\d+", plistlib.load(f).get("CFBundleShortVersionString", "")))
            except (OSError, ValueError, plistlib.InvalidFileException):
                pass
        return ()
    about, size = ctypes.WinDLL("version"), 0
    about.VerQueryValueW.argtypes = [ctypes.c_void_p, ctypes.c_wchar_p, ctypes.POINTER(ctypes.c_void_p), ctypes.POINTER(ctypes.c_uint)]
    size = about.GetFileVersionInfoSizeW(LIVE, None)
    if not size:
        return ()
    block, found, length = ctypes.create_string_buffer(size), ctypes.c_void_p(), ctypes.c_uint()
    if not about.GetFileVersionInfoW(LIVE, 0, size, block) or not about.VerQueryValueW(block, "\\", ctypes.byref(found), ctypes.byref(length)):
        return ()
    high, low = struct.unpack_from("<8xII", ctypes.string_at(found, length.value))
    return high >> 16, high & 0xFFFF, low >> 16


def live_starts_us():
    """Whether PulseWise Live starts this helper, so nothing has to open at the sign-in."""
    return live_version() >= STARTS_US


def show_in_live():
    """The code page in PulseWise Live's own window, which Live fetches by itself. False where there is no Live, or one from before 0.9.7."""
    if not IS_WINDOWS:
        return subprocess.run(["/usr/bin/open", "pulsewiselive://code"], stderr=subprocess.DEVNULL).returncode == 0
    kernel, tries = ctypes.WinDLL("kernel32", use_last_error=True), 1
    kernel.OpenEventW.restype, kernel.SetEvent.argtypes, kernel.CloseHandle.argtypes = ctypes.c_void_p, [ctypes.c_void_p], [ctypes.c_void_p]
    if not live_is_running():
        if not start_live():
            return False
        tries = 40
    for _ in range(tries):
        bell = kernel.OpenEventW(0x0002, False, LIVE_BELL)
        if bell:
            # (The press was here, so this has to let Live's window come to the front.)
            ctypes.windll.user32.AllowSetForegroundWindow(-1)
            kernel.SetEvent(bell)
            kernel.CloseHandle(bell)
            return True
        time.sleep(0.2)
    return False


def tailscale():
    """Tailscale's own program, or None."""
    for path in (shutil.which("tailscale"), os.path.expandvars(r"%ProgramFiles%\Tailscale\tailscale.exe"), "/Applications/Tailscale.app/Contents/MacOS/Tailscale"):
        if path and os.path.exists(path):
            return path
    return None


def tailscale_app():
    """Tailscale's window by the clock (or in the menu bar): its process, or 0 while it isn't open. On Windows its service always runs, but
    connects nothing until this is open."""
    if not IS_WINDOWS:
        ids = subprocess.run(["/usr/bin/pgrep", "-x", "-U", str(os.getuid()), "Tailscale"], capture_output=True, text=True).stdout.split()
        return int(ids[0]) if ids else 0
    session = ctypes.c_ulong()
    ctypes.windll.kernel32.ProcessIdToSessionId(os.getpid(), ctypes.byref(session))
    rows = csv.reader(call(["tasklist", "/FI", "IMAGENAME eq tailscale-ipn.exe", "/FI", "SESSION eq %d" % session.value, "/FO", "CSV", "/NH"]).stdout.splitlines())
    return next((int(row[1]) for row in rows if len(row) > 1 and row[1].isdigit()), 0)


def open_tailscale():
    """Opens it without its window, as Windows itself does when the person signs in."""
    if not IS_WINDOWS:
        subprocess.run(["/usr/bin/open", "-g", "-a", "Tailscale"], capture_output=True)
        return
    app = os.path.join(os.path.dirname(tailscale() or ""), "tailscale-ipn.exe")
    if os.path.exists(app):
        subprocess.Popen([app, "--autostart"], cwd=os.path.dirname(app), close_fds=True, stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def close_tailscale(pid):
    """Asks it to close, and makes it when it doesn't."""
    if not IS_WINDOWS:
        os.kill(pid, signal.SIGTERM)
        return
    call(["taskkill", "/PID", str(pid)])
    for _ in range(6):
        if tailscale_app() != pid:
            return
        time.sleep(0.5)
    call(["taskkill", "/F", "/PID", str(pid)])


def opened_by_itself(pid):
    """Whether Windows opened it at the sign-in, not the person. (A Mac doesn't say.)"""
    return IS_WINDOWS and "--autostart" in call(["powershell", "-NoProfile", "-NonInteractive", "-Command",
                                                 "(Get-CimInstance Win32_Process -Filter 'ProcessId=%d').CommandLine" % pid]).stdout


def _at_sign_in():
    return os.path.expandvars(r"%ProgramData%\Microsoft\Windows\Start Menu\Programs\StartUp\Tailscale.lnk")


def keep_from_sign_in(folder, seen):
    """Tailscale opens with PulseWise Live, so not at the sign-in as well: its own shortcut for that is put aside in `folder`. A new version of
    Tailscale brings it back, and it is put aside again; one that the person put back stays. `seen` is what this said the last time; says what to
    keep for the next. (A Mac has a switch for it in Tailscale's settings, which only the person turns.)"""
    link, app = next(filter(os.path.exists, (_at_sign_in(), _this_persons())), ""), os.path.join(os.path.dirname(tailscale() or ""), "tailscale-ipn.exe")
    if not IS_WINDOWS or not link or not os.path.exists(app):
        return seen
    version = int(os.path.getmtime(app))
    if version == seen:
        return seen
    try:
        shutil.copyfile(link, os.path.join(folder, "Tailscale.lnk"))
        os.remove(link)
    except OSError:
        return seen   # (not this person's to change here: it opens at the sign-in, and still closes with PulseWise Live)
    return version


def _put_back(folder):
    """The shortcut put aside, in its place for everyone on this computer. Says whether one is there now."""
    kept = os.path.join(folder, "Tailscale.lnk")
    if os.path.exists(kept) and not os.path.exists(_at_sign_in()):
        try:
            shutil.copyfile(kept, _at_sign_in())
        except OSError:
            pass   # (Windows can let a person take it away and still not put one there)
    return os.path.exists(_at_sign_in())


def back_at_sign_in(folder):
    """The shortcut put aside goes back: to its place, or else to where this person's own ones are."""
    kept = os.path.join(folder, "Tailscale.lnk")
    if IS_WINDOWS and os.path.exists(kept) and not _put_back(folder):
        try:
            shutil.copyfile(kept, _this_persons())
        except OSError:
            pass


def _this_persons(name="Tailscale"):
    return os.path.join(os.path.expandvars(r"%AppData%\Microsoft\Windows\Start Menu\Programs\Startup"), name + ".lnk")


def _own_at_sign_in():
    return _this_persons("Tailscale (PulseWise Go)") if IS_WINDOWS else _agent_file(AGENT + ".tailscale")


def open_at_sign_in(folder, is_on):
    """Whether Tailscale opens by itself at the sign-in, for a computer that keeps it open. On Windows its own shortcut does that, put back where it
    was put aside, and one of PulseWise Go's own only where that can't be. A Mac doesn't say what Tailscale's own switch for it is on, so an
    entry of PulseWise Go's own opens it there: open already, it just stays. Says whether that own entry is there now."""
    own = _own_at_sign_in()
    if is_on and IS_WINDOWS:
        is_on = not _put_back(folder) and not os.path.exists(_this_persons())   # (one is enough)
    if not is_on:
        if os.path.exists(own):
            os.remove(own)
    elif tailscale() and not os.path.exists(own):
        if IS_WINDOWS:
            app = os.path.join(os.path.dirname(tailscale()), "tailscale-ipn.exe")
            _powershell("$s=(New-Object -ComObject WScript.Shell).CreateShortcut(%s)" % _quote(own), "$s.TargetPath=%s" % _quote(app), "$s.Arguments='--autostart'", "$s.Save()")
        else:
            _save_agent(own, {"Label": AGENT + ".tailscale", "ProgramArguments": ["/usr/bin/open", "-g", "-a", "Tailscale"], "RunAtLoad": True})
    return os.path.exists(own)


def as_command():
    """The surroundings for every call to Tailscale. On a Mac its command is the app itself: started by a helper, without a
    terminal, it would try to open its window and answer nothing, unless this says that it is meant as a command."""
    return dict(os.environ, TAILSCALE_BE_CLI="1")


def call(command):
    """Runs a command to its end, without a window: what it said, and how it ended."""
    return subprocess.run(command, stdin=subprocess.DEVNULL, capture_output=True, encoding="utf-8", errors="replace", creationflags=QUIET, env=as_command())


def _status(tool):
    done = call([tool, "status", "--json"])
    try:
        said = json.loads(done.stdout)
        return said if isinstance(said, dict) else {}
    except ValueError:
        return {}


def tailnet_state(tool):
    """What Tailscale says it is doing (Running, NeedsLogin, Stopped); "" while it doesn't answer."""
    state = _status(tool).get("BackendState", "")
    return "" if state in ("NoState", "Starting") else state


def public_name(tool):
    """This computer's name on the internet, by Tailscale; "" while it isn't signed in."""
    said = _status(tool)
    return ((said.get("Self") or {}).get("DNSName") or "").rstrip(".").lower() if said.get("BackendState") == "Running" else ""


def tailnet():
    """Who is signed in to Tailscale here, and this computer's name there, and that person's other computers: (name, address in their own network, is it online)."""
    tool = tailscale()
    said = _status(tool) if tool else {}
    if said.get("BackendState") != "Running":
        return None
    me = said["Self"]["UserID"]
    return {"login": (said.get("User") or {}).get(str(me), {}).get("LoginName", ""), "name": (said["Self"].get("DNSName") or "").rstrip(".").lower(),
            "others": sorted((p["DNSName"].rstrip(".").lower(), p["TailscaleIPs"][0], p.get("Online") is True)
                             for p in (said.get("Peer") or {}).values() if p.get("UserID") == me and p.get("DNSName") and p.get("TailscaleIPs"))}


def kind():
    """What it is, for its picture on the phone: "pc", "laptop" or "mini"."""
    try:
        if IS_WINDOWS:   # (What its maker says it is. A battery says less: a desktop with a UPS has one as well.)
            return "laptop" if ctypes.windll.powrprof.PowerDeterminePlatformRoleEx(2) in (2, 8) else "pc"
        return kind_of(subprocess.run(["/usr/sbin/system_profiler", "SPHardwareDataType"], capture_output=True, text=True, timeout=15).stdout)
    except (OSError, AttributeError, subprocess.SubprocessError):
        return "pc"


def kind_of(words):
    """The same from what a Mac says about itself."""
    model = re.search(r"Model Name: *(.*)", words)
    return "pc" if not model else "laptop" if "MacBook" in model[1] else "mini" if "mini" in model[1] else "pc"


def put(half, path, within=2):
    """A file just written takes the old one's place. (Windows refuses that while another program reads the old one: a moment later it goes.)"""
    end = time.monotonic() + within
    while True:
        try:
            return os.replace(half, path)
        except PermissionError:
            if time.monotonic() > end:
                raise
            time.sleep(0.02)


def quiet_python():
    """Python without a console window."""
    beside = os.path.join(os.path.dirname(sys.executable), "pythonw.exe")
    return beside if IS_WINDOWS and os.path.exists(beside) else sys.executable


def _powershell(*lines):
    done = subprocess.run(["powershell", "-NoProfile", "-NonInteractive", "-Command", "; ".join(("$ErrorActionPreference='Stop'",) + lines)], capture_output=True, text=True, creationflags=0x08000000)
    if done.returncode:
        raise OSError(done.stderr.strip())


def _quote(s):
    return "'" + s.replace("'", "''") + "'"


def set_entry(script, is_on):
    """PulseWise Go in the Start menu, or in the person's Applications on a Mac: it opens the code page. Or no longer."""
    if IS_WINDOWS:
        link = "$link=Join-Path ([Environment]::GetFolderPath('Programs')) %s" % _quote(TASK + ".lnk")
        if not is_on:
            return _powershell(link, "if(Test-Path $link){Remove-Item $link}")
        return _powershell(link, "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($link)", "$s.TargetPath=%s" % _quote(quiet_python()),
                           "$s.Arguments=%s" % _quote('"%s" code' % script), "$s.WorkingDirectory=%s" % _quote(os.path.dirname(script)),
                           "$s.IconLocation=%s" % _quote(os.path.join(os.path.dirname(script), "page", "icon.ico")), "$s.Save()")
    app = os.path.expanduser("~/Applications/%s.app" % TASK)
    shutil.rmtree(app, ignore_errors=True)
    if is_on:
        os.makedirs(app + "/Contents/MacOS")
        with open(app + "/Contents/Info.plist", "wb") as f:
            plistlib.dump({"CFBundleIdentifier": AGENT + ".open", "CFBundleName": TASK, "CFBundleExecutable": "open", "CFBundlePackageType": "APPL", "LSUIElement": True}, f)
        with open(app + "/Contents/MacOS/open", "w") as f:
            f.write("#!/bin/sh\nexec %s %s code\n" % (shlex.quote(sys.executable), shlex.quote(script)))
        os.chmod(app + "/Contents/MacOS/open", 0o755)


def set_startup(script, is_on):
    """Has the system start the waiting helper, now and each time PulseWise Live asks for it; or no longer. At every sign-in as well only where
    PulseWise Live is too old to ask. Raises OSError with the system's words when it can't."""
    is_at_sign_in = is_on and not live_starts_us()
    if IS_WINDOWS:
        _set_task(script, is_on, is_at_sign_in)
    else:
        _set_agent(script, is_on, is_at_sign_in)


def leave_sign_in(script):
    """From now on only PulseWise Live starts it. The one that runs goes on."""
    if IS_WINDOWS:
        _set_task(script, True, False, is_started=False)
    else:
        _write_agent(script, False)


def _set_task(script, is_on, is_at_sign_in, is_started=True):
    # (A task, not the Run key: on one computer Windows skipped that on every sign-in. Its priority is an ordinary program's:
    # a task has less by itself, and beside a game that takes the whole processor the phones then waited until they gave up.)
    if not is_on:
        return _powershell("Get-ScheduledTask -TaskName %s -ErrorAction SilentlyContinue | Unregister-ScheduledTask -Confirm:$false" % _quote(TASK))
    lines = ["$me=[Security.Principal.WindowsIdentity]::GetCurrent().Name",
             "$a=New-ScheduledTaskAction -Execute %s -Argument %s -WorkingDirectory %s" % (_quote(quiet_python()), _quote('"%s" run' % script), _quote(os.path.dirname(script))),
             "$s=New-ScheduledTaskSettingsSet -Priority 4 -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -RestartCount 3 -RestartInterval (New-TimeSpan -Minutes 1)",
             "$p=New-ScheduledTaskPrincipal -UserId $me -LogonType Interactive -RunLevel Limited",
             "Register-ScheduledTask -TaskName %s -Action $a%s -Settings $s -Principal $p -Force | Out-Null" % (_quote(TASK), " -Trigger (New-ScheduledTaskTrigger -AtLogOn -User $me)" if is_at_sign_in else "")]
    if is_started:
        lines.append("Start-ScheduledTask -TaskName %s" % _quote(TASK))
    _powershell(*lines)


def _agent_file(name=AGENT):
    return os.path.expanduser("~/Library/LaunchAgents/%s.plist" % name)


def _save_agent(path, words):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    with open(path, "wb") as f:
        plistlib.dump(words, f)


def _write_agent(script, is_at_sign_in):
    """(To be started again after an end that wasn't asked for means to macOS that it also starts at every sign-in: so that goes with it.)"""
    more = {"RunAtLoad": True, "KeepAlive": {"SuccessfulExit": False}} if is_at_sign_in else {}
    _save_agent(_agent_file(), dict({"Label": AGENT, "ProgramArguments": [sys.executable, script, "run"], "ProcessType": "Standard"}, **more))


def _set_agent(script, is_on, is_at_sign_in, run=subprocess.run, rest=time.sleep):
    """The same on a Mac. launchctl says it took the old helper away a moment before it has, and refuses the new one until then."""
    path, me = _agent_file(), "gui/%d" % os.getuid()
    run(["/bin/launchctl", "bootout", "%s/%s" % (me, AGENT)], capture_output=True)
    for _ in range(40):
        if run(["/bin/launchctl", "print", "%s/%s" % (me, AGENT)], capture_output=True).returncode:
            break
        rest(0.25)
    if not is_on:
        if os.path.exists(path):
            os.remove(path)
        return
    _write_agent(script, is_at_sign_in)
    for wait in (1, 2, 3, 4, 0):
        done = run(["/bin/launchctl", "bootstrap", me, path], capture_output=True, text=True)
        if not done.returncode:
            if not is_at_sign_in:
                run(["/bin/launchctl", "kickstart", "%s/%s" % (me, AGENT)], capture_output=True)
            return
        rest(wait)
    raise OSError(done.stderr.strip())
