# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What a computer seals (App/go/crypt.py), the Android app can open, and nothing that was changed on the way:  python Tests/test_sealed.py"""
import base64, os, subprocess, sys, tempfile
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.dirname(HERE)
sys.path[:0] = [os.path.join(os.path.dirname(ROOT), "App"), os.path.join(os.path.dirname(ROOT), "App", "Tests")]
import leftovers   # noqa: E402
from go import crypt   # noqa: E402
JAVA = os.path.join(os.environ["JAVA_HOME"], "bin")
with tempfile.TemporaryDirectory(prefix=leftovers.name("android")) as out:
    subprocess.run([os.path.join(JAVA, "javac"), "-encoding", "UTF-8", "-d", out, os.path.join(ROOT, "app/src/main/java/app/pulsewise/go/Sealed.java"), os.path.join(HERE, "SealedTest.java")], check=True)
    run = subprocess.Popen([os.path.join(JAVA, "java"), "-cp", out, "app.pulsewise.go.SealedTest"], stdin=subprocess.PIPE, stdout=subprocess.PIPE, encoding="utf-8")
    good = 0
    for i in range(40):
        key, secret = run.stdout.readline().split()
        words = '{"n": %d, "t": "Björn\u2019s \U0001F7E2 %s"}' % (i, "x" * (i * 90))
        run.stdin.write(crypt.b64(crypt.seal(words.encode("utf-8"), crypt.unb64(key), crypt.unb64(secret))) + "\n"); run.stdin.flush()
        back, refused = run.stdout.readline().split()
        good += crypt.unb64(back).decode("utf-8") == words and refused == "true"
    run.stdin.close(); run.wait()
print("%d pass, %d fail" % (good, 40 - good)); sys.exit(good != 40)
