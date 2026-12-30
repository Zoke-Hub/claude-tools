# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The app's own file with a computer's link in it (App/go/app.py): Android's own checker still takes it, the app reads the link, and the
file everybody gets has none:  python Tests/test_carried.py"""
import glob, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE); APK = os.path.join(os.path.dirname(ROOT), "App", "page", "pulsewise-go.apk")
sys.path[:0] = [os.path.join(os.path.dirname(ROOT), "App"), os.path.join(os.path.dirname(ROOT), "App", "Tests")]
import leftovers   # noqa: E402
from go import app   # noqa: E402
JAVA = os.path.join(os.environ["JAVA_HOME"], "bin")
CHECKER = sorted(glob.glob(os.path.join(os.environ["ANDROID_HOME"], "build-tools", "*", "lib", "apksigner.jar")))[-1]
good = bad = 0


def same(what, a, b):
    global good, bad
    good, bad = good + (a == b), bad + (a != b)
    print("ok  " if a == b else "BAD ", what, "" if a == b else "%r is not %r" % (a, b))


def signer(path):
    """Who signed it, by Android's own checker; None when it refuses the file."""
    done = subprocess.run([os.path.join(JAVA, "java"), "-jar", CHECKER, "verify", "--print-certs", "--min-sdk-version", "26", path], capture_output=True, text=True)
    return None if done.returncode else [line for line in done.stdout.splitlines() if "SHA-256" in line][0]


with tempfile.TemporaryDirectory(prefix=leftovers.name("android")) as out:
    with open(APK, "rb") as f: plain = f.read()
    link = "https://pc.test.ts.net/#" + "aB3_" * 8 + "&w=" + "0f" * 16
    files = {"mine": app.with_link(plain, link), "again": app.with_link(app.with_link(plain, "https://other.test.ts.net/#x"), link), "changed": app.with_link(plain, link), "cut": plain[:len(plain) // 2]}
    files["changed"] = files["changed"].replace(b"classes.dex", b"classes.dey", 1)
    for name, body in files.items():
        with open(os.path.join(out, name), "wb") as f: f.write(body)
    subprocess.run([os.path.join(JAVA, "javac"), "-encoding", "UTF-8", "-d", out, os.path.join(ROOT, "app/src/main/java/app/pulsewise/go/Carried.java"), os.path.join(HERE, "CarriedTest.java")], check=True)
    read = subprocess.run([os.path.join(JAVA, "java"), "-cp", out, "app.pulsewise.go.CarriedTest", APK] + [os.path.join(out, n) for n in ("mine", "again", "cut")], capture_output=True, text=True).stdout.split()
    same("the file everybody gets carries no link", (app.link_in(plain), read[0]), ("", "[]"))
    same("the app reads the link that was put in", read[1], "[%s]" % link)
    same("a file that had one gets the new one only", (read[2], files["again"] == files["mine"]), ("[%s]" % link, True))
    same("a broken file carries nothing", read[3], "[]")
    own = signer(APK)
    same("Android's checker takes it, with the same signer", (bool(own), signer(os.path.join(out, "mine"))), (True, own))
    same("and still refuses one that was changed", signer(os.path.join(out, "changed")), None)
print("%d pass, %d fail" % (good, bad)); sys.exit(bad != 0)
