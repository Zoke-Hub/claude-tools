# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""The sealing and signing of push messages, against the standard's own example and against Node's: python Tests/test_crypt.py
Needs: Node 22 or newer."""
import json
import os
import subprocess
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from go import crypt                           # noqa: E402

CHECK = """
const c = require('crypto'), un = t => Buffer.from(t, 'base64url'), d = JSON.parse(require('fs').readFileSync(0));
const hk = (salt, ikm, info, n) => Buffer.from(c.hkdfSync('sha256', ikm, salt, info, n));
const open = ({ body, priv, auth }) => {
  const b = un(body), me = c.createECDH('prime256v1'); me.setPrivateKey(un(priv));
  const salt = b.subarray(0, 16), theirs = b.subarray(21, 86), sealed = b.subarray(86);
  const ikm = hk(un(auth), me.computeSecret(theirs), Buffer.concat([Buffer.from('WebPush: info\\0'), me.getPublicKey(), theirs]), 32);
  const de = c.createDecipheriv('aes-128-gcm', hk(salt, ikm, 'Content-Encoding: aes128gcm\\0', 16), hk(salt, ikm, 'Content-Encoding: nonce\\0', 12));
  de.setAuthTag(sealed.subarray(-16)); const all = Buffer.concat([de.update(sealed.subarray(0, -16)), de.final()]);
  return all.at(-1) === 2 ? all.subarray(0, -1).toString('latin1') : 'no end mark';
};
const [, t, k] = d.pass.match(/^vapid t=(.*), k=(.*)$/), [h, p, s] = t.split('.'), pub = un(k);
const key = c.createPublicKey({ format: 'jwk', key: { kty: 'EC', crv: 'P-256', x: pub.subarray(1, 33).toString('base64url'), y: pub.subarray(33).toString('base64url') } });
console.log(JSON.stringify({ opened: d.sealed.map(open), pass: c.verify('sha256', Buffer.from(h + '.' + p), { key, dsaEncoding: 'ieee-p1363' }, un(s)), claims: JSON.parse(un(p)) }));
"""

# RFC 8291, appendix A.
words = b"When I grow up, I want to be a watermelon"
phone = crypt.unb64("BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4")
own = int.from_bytes(crypt.unb64("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw"), "big")
sealed = crypt.b64(crypt.seal(words, phone, crypt.unb64("BTBZMqHH6r4Tts7J_aSIgg"), own, crypt.unb64("DGv6ra1nlYgDCS1FRnbzlw")))
right = "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN"
results = [("the standard's own example", sealed == right)]

# Messages of many lengths, opened again by Node with keys made here.
many = []
for n in (0, 1, 15, 16, 17, 400, 3000):
    key, secret = crypt.new_key(), os.urandom(16)
    many.append({"body": crypt.b64(crypt.seal(bytes(i * 7 % 256 for i in range(n)), crypt.public(key), secret)), "priv": crypt.b64(key.to_bytes(32, "big")), "auth": crypt.b64(secret)})
done = subprocess.run(["node", "-e", CHECK], input=json.dumps({"sealed": many, "pass": crypt.vapid(crypt.new_key(), "https://push.example", "https://pc.example")}), capture_output=True, text=True)
said = json.loads(done.stdout) if done.returncode == 0 else {"opened": [], "pass": done.stderr, "claims": {}}
results.append(("Node opens every length", said["opened"] == ["".join(chr(i * 7 % 256) for i in range(n)) for n in (0, 1, 15, 16, 17, 400, 3000)]))
results.append(("Node takes the signed pass", said["pass"] is True and said["claims"].get("aud") == "https://push.example"))
try:
    crypt.seal(b"x", b"\x04" + bytes(63) + b"\1", bytes(16))
    results.append(("a point off the curve is refused", False))
except ValueError:
    results.append(("a point off the curve is refused", True))

for i, (name, is_right) in enumerate(results):
    print("%d/%d %s  %s" % (i + 1, len(results), "pass" if is_right else "FAIL", name))
if not all(is_right for _, is_right in results):
    print(said["pass"])
    sys.exit(1)
