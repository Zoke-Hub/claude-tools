# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""What a push message needs, in plain Python so that nothing has to be installed: the curve P-256, AES-128-GCM, the message sealed
for one phone (RFC 8291) and the sender's signed pass (RFC 8292).
Gives: new_key, public, seal, vapid, b64, unb64."""
import base64
import hashlib
import hmac
import json
import os
import secrets
import struct
import time

P = 0xFFFFFFFF00000001000000000000000000000000FFFFFFFFFFFFFFFFFFFFFFFF
N = 0xFFFFFFFF00000000FFFFFFFFFFFFFFFFBCE6FAADA7179E84F3B9CAC2FC632551
B = 0x5AC635D8AA3A93E7B3EBBD55769886BC651D06B0CC53B0F63BCE3C3E27D2604B
G = (0x6B17D1F2E12C4247F8BCE6E563A440F277037D812DEB33A0F4A13945D898C296, 0x4FE342E2FE1A7F9B8EE7EB4A7C0F9E162BCE33576B315ECECBB6406837BF51F5)


def b64(raw):
    return base64.urlsafe_b64encode(raw).rstrip(b"=").decode("ascii")


def unb64(text):
    return base64.urlsafe_b64decode(text + "=" * (-len(text) % 4))


# ---- the curve ----

def _add(a, b):
    if a is None or b is None:
        return a or b
    (x1, y1), (x2, y2) = a, b
    if x1 == x2 and (y1 + y2) % P == 0:
        return None
    slope = ((3 * x1 * x1 - 3) * pow(2 * y1, -1, P) if a == b else (y2 - y1) * pow(x2 - x1, -1, P)) % P
    x = (slope * slope - x1 - x2) % P
    return x, (slope * (x1 - x) - y1) % P


def _times(k, point):
    out = None
    while k:
        if k & 1:
            out = _add(out, point)
        point, k = _add(point, point), k >> 1
    return out


def new_key():
    return secrets.randbelow(N - 1) + 1


def public(key):
    """The key's public half, 65 bytes."""
    x, y = _times(key, G)
    return b"\x04" + x.to_bytes(32, "big") + y.to_bytes(32, "big")


def _point(raw):
    """A phone's public half; a point that isn't on the curve is refused."""
    if len(raw) != 65 or raw[0] != 4:
        raise ValueError("not a public key")
    x, y = int.from_bytes(raw[1:33], "big"), int.from_bytes(raw[33:], "big")
    if x >= P or y >= P or (y * y - (x * x * x - 3 * x + B)) % P:
        raise ValueError("not on the curve")
    return x, y


# ---- AES-128-GCM ----

def _box():
    box, p, q = [0x63] * 256, 1, 1
    while True:
        p = (p ^ (p << 1) ^ (0x1B if p & 0x80 else 0)) & 0xFF
        for shift in (1, 2, 4):
            q = (q ^ (q << shift)) & 0xFF
        if q & 0x80:
            q ^= 0x09
        x = q
        for turn in (1, 2, 3, 4):
            x ^= ((q << turn) | (q >> (8 - turn))) & 0xFF
        box[p] = x ^ 0x63
        if p == 1:
            return box


BOX = _box()


def _twice(b):
    return ((b << 1) ^ (0x1B if b & 0x80 else 0)) & 0xFF


def _round_keys(key):
    words, turn = [list(key[i:i + 4]) for i in range(0, 16, 4)], 1
    for i in range(4, 44):
        w = list(words[-1])
        if i % 4 == 0:
            w = [BOX[b] for b in w[1:] + w[:1]]
            w[0] ^= turn
            turn = _twice(turn)
        words.append([a ^ b for a, b in zip(words[i - 4], w)])
    return [sum(words[i:i + 4], []) for i in range(0, 44, 4)]


def _block(keys, block):
    s = [a ^ b for a, b in zip(block, keys[0])]
    for n in range(1, 11):
        s = [BOX[s[(i + 4 * (i % 4)) % 16]] for i in range(16)]
        if n < 10:
            mixed = []
            for c in range(0, 16, 4):
                a = s[c:c + 4]
                every = a[0] ^ a[1] ^ a[2] ^ a[3]
                mixed += [a[i] ^ every ^ _twice(a[i] ^ a[(i + 1) % 4]) for i in range(4)]
            s = mixed
        s = [a ^ b for a, b in zip(s, keys[n])]
    return bytes(s)


def _gcm(key, nonce, data):
    keys = _round_keys(key)
    h = int.from_bytes(_block(keys, bytes(16)), "big")

    def by_h(x):
        z, v = 0, h
        for i in range(127, -1, -1):
            if x >> i & 1:
                z ^= v
            v = v >> 1 ^ (0xE1 << 120 if v & 1 else 0)
        return z
    stream = b"".join(_block(keys, nonce + struct.pack(">I", i + 2)) for i in range((len(data) + 15) // 16))
    out, tag = bytes(a ^ b for a, b in zip(data, stream)), 0
    for i in range(0, len(out), 16):
        tag = by_h(tag ^ int.from_bytes(out[i:i + 16].ljust(16, b"\0"), "big"))
    tag = by_h(tag ^ len(out) * 8)
    return out + (tag ^ int.from_bytes(_block(keys, nonce + b"\0\0\0\1"), "big")).to_bytes(16, "big")


# ---- the message, and the pass ----

def _hmac(key, data):
    return hmac.new(key, data, hashlib.sha256).digest()


def seal(words, phone_key, phone_secret, own=None, salt=None):
    """The message as only that phone can read it: neither Apple nor Google can."""
    own, salt = own or new_key(), salt or os.urandom(16)
    shared = _times(own, _point(phone_key))[0].to_bytes(32, "big")
    mine = public(own)
    first = _hmac(_hmac(phone_secret, shared), b"WebPush: info\0" + phone_key + mine + b"\1")
    seed = _hmac(salt, first)
    key, nonce = _hmac(seed, b"Content-Encoding: aes128gcm\0\1")[:16], _hmac(seed, b"Content-Encoding: nonce\0\1")[:12]
    return salt + struct.pack(">IB", 4096, 65) + mine + _gcm(key, nonce, words + b"\2")


def vapid(key, to, who):
    """The pass that says these messages come from this PulseWise Go, for one push service, half a day long."""
    said = ".".join(b64(json.dumps(part, separators=(",", ":")).encode()) for part in ({"typ": "JWT", "alg": "ES256"}, {"aud": to, "exp": int(time.time()) + 43200, "sub": who}))
    digest = int.from_bytes(hashlib.sha256(said.encode()).digest(), "big")
    while True:
        k = new_key()
        r = _times(k, G)[0] % N
        s = pow(k, -1, N) * (digest + r * key) % N
        if r and s:
            break
    return "vapid t=%s.%s, k=%s" % (said, b64(r.to_bytes(32, "big") + s.to_bytes(32, "big")), b64(public(key)))
