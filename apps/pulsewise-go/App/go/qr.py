# PulseWise Go, by Zoke. Copyright 2026 Zoke. See LICENSE.
"""Makes the QR code, with no internet and no libraries: bytes as they are, error level M, the best of the eight masks. (The
error-correction arithmetic follows Project Nayuki's QR Code generator, MIT: THIRD-PARTY.md.) The tray menu of PulseWise Live and the code page both draw these rows.
Gives: rows(text) -> a line of "0" and "1" (1 = dark) for each row, without the quiet edge of 4 around it."""
import functools

# Level M, versions 1 to 10 (up to 213 letters; a link has about 70): error-correction bytes in each block, and the blocks.
ECC = [0, 10, 16, 26, 18, 24, 16, 18, 22, 22, 26]
BLOCKS = [0, 1, 1, 1, 2, 2, 4, 4, 4, 5, 5]
MASKS = [
    lambda x, y: (x + y) % 2 == 0, lambda x, y: y % 2 == 0, lambda x, y: x % 3 == 0, lambda x, y: (x + y) % 3 == 0,
    lambda x, y: (x // 3 + y // 2) % 2 == 0, lambda x, y: x * y % 2 + x * y % 3 == 0,
    lambda x, y: (x * y % 2 + x * y % 3) % 2 == 0, lambda x, y: ((x + y) % 2 + x * y % 3) % 2 == 0]


def _times(x, y):
    """Multiplied in GF(256), by the QR polynomial."""
    z = 0
    for i in range(7, -1, -1):
        z = (z << 1) ^ ((z >> 7) * 0x11D) ^ ((y >> i & 1) * x)
    return z


def _divisor(degree):
    r, root = [0] * (degree - 1) + [1], 1
    for _ in range(degree):
        r = [_times(a, root) ^ b for a, b in zip(r, r[1:] + [0])]
        root = _times(root, 2)
    return r


def _remainder(data, divisor):
    r = [0] * len(divisor)
    for b in data:
        f = b ^ r[0]
        r = [a ^ _times(d, f) for a, d in zip(r[1:] + [0], divisor)]
    return r


def _raw(ver):
    """Bytes a version holds, error correction included."""
    n = (16 * ver + 128) * ver + 64
    if ver >= 2:
        a = ver // 7 + 2
        n -= (25 * a - 10) * a - 55 + (36 if ver >= 7 else 0)
    return n // 8


def _room(ver):
    return _raw(ver) - ECC[ver] * BLOCKS[ver]


def _words(data, ver):
    """The bytes in blocks, each with its error correction, woven together."""
    bits = "0100" + format(len(data), "08b" if ver < 10 else "016b") + "".join(format(b, "08b") for b in data)
    bits += "0" * min(4, _room(ver) * 8 - len(bits))
    bits += "0" * (-len(bits) % 8)
    full = [int(bits[i:i + 8], 2) for i in range(0, len(bits), 8)]
    full += [(0xEC, 0x11)[i % 2] for i in range(_room(ver) - len(full))]
    count, size, divisor, blocks, at = BLOCKS[ver], _raw(ver) // BLOCKS[ver] - ECC[ver], _divisor(ECC[ver]), [], 0
    short = count - _raw(ver) % count
    for i in range(count):
        part = full[at:at + size + (i >= short)]
        at += len(part)
        blocks.append((part, _remainder(part, divisor)))
    out = [part[i] for i in range(size + 1) for part, _ in blocks if i < len(part)]
    return out + [ecc[i] for i in range(ECC[ver]) for _, ecc in blocks]


def _penalty(m):
    """How hard it is to scan, by the standard's four rules."""
    n, score = len(m), 0
    for line in m + [list(column) for column in zip(*m)]:
        run = 1
        for k in range(1, n + 1):
            if k < n and line[k] == line[k - 1]:
                run += 1
            else:
                score += run - 2 if run >= 5 else 0
                run = 1
        words = "0000" + "".join("1" if dark else "0" for dark in line) + "0000"
        score += 40 * sum(words[k:k + 7] == "1011101" and (words[k - 4:k] == "0000" or words[k + 7:k + 11] == "0000") for k in range(4, n - 2))
    score += 3 * sum(a[x] == a[x + 1] == b[x] == b[x + 1] for a, b in zip(m, m[1:]) for x in range(n - 1))
    return score + abs(2 * sum(map(sum, m)) - n * n) * 10 // (n * n) * 10


@functools.lru_cache(maxsize=16)
def rows(text):
    data = text.encode("ascii")
    ver = next(v for v in range(1, 11) if 12 + (v >= 10) * 8 + len(data) * 8 <= _room(v) * 8)
    size, words = ver * 4 + 17, _words(data, ver)
    m, fixed = [[False] * size for _ in range(size)], [[False] * size for _ in range(size)]

    def put(x, y, dark):
        m[y][x], fixed[y][x] = bool(dark), True

    def put_format(mask):
        rem = mask
        for _ in range(10):
            rem = (rem << 1) ^ ((rem >> 9) * 0x537)
        bits = (mask << 10 | rem) ^ 0x5412
        for i in range(15):
            dark = bits >> i & 1
            put(*((8, i + (i > 5)) if i < 8 else (7, 8) if i == 8 else (14 - i, 8)), dark)
            put(*((size - 1 - i, 8) if i < 8 else (8, size - 15 + i)), dark)
        put(8, size - 8, True)

    for i in range(size):
        put(6, i, i % 2 == 0)
        put(i, 6, i % 2 == 0)
    for cx, cy in ((3, 3), (size - 4, 3), (3, size - 4)):
        for y in range(max(0, cy - 4), min(size, cy + 5)):
            for x in range(max(0, cx - 4), min(size, cx + 5)):
                put(x, y, max(abs(x - cx), abs(y - cy)) not in (2, 4))
    centres = [] if ver == 1 else [6, size - 7] if ver < 7 else [6, 2 * ver + 8, size - 7]
    for cx in centres:
        for cy in centres:
            if (cx, cy) not in ((6, 6), (6, size - 7), (size - 7, 6)):
                for y in range(cy - 2, cy + 3):
                    for x in range(cx - 2, cx + 3):
                        put(x, y, max(abs(x - cx), abs(y - cy)) != 1)
    put_format(0)   # keeps its place; the real one is written at the end
    if ver >= 7:
        rem = ver
        for _ in range(12):
            rem = (rem << 1) ^ ((rem >> 11) * 0x1F25)
        for i in range(18):
            a, b = size - 11 + i % 3, i // 3
            put(a, b, (ver << 12 | rem) >> i & 1)
            put(b, a, (ver << 12 | rem) >> i & 1)

    # The bytes run in a zigzag, two columns at a time from the bottom right, past the timing column.
    bits = iter("".join(format(w, "08b") for w in words))
    for turn, right in enumerate([*range(size - 1, 6, -2), 5, 3, 1]):
        for y in range(size) if turn % 2 else range(size - 1, -1, -1):
            for x in (right, right - 1):
                if not fixed[y][x]:
                    m[y][x] = next(bits, "0") == "1"

    def flip(mask):
        for y in range(size):
            for x in range(size):
                if not fixed[y][x] and MASKS[mask](x, y):
                    m[y][x] = not m[y][x]

    scores = []
    for mask in range(8):
        flip(mask)
        put_format(mask)
        scores.append(_penalty(m))
        flip(mask)
    best = scores.index(min(scores))
    flip(best)
    put_format(best)
    return ["".join("1" if dark else "0" for dark in line) for line in m]
