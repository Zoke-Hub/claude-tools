#!/usr/bin/env python3
"""Fetch a YouTube channel's most and least popular videos (captions only) for Spine.

Usage:
  python3.12 fetch_channel.py <channel URL or @handle> --form long|shorts
         [--top 12] [--bottom 12] [--since 2024-01-01] [--out ~/Downloads]

Writes spine-learn_<handle>_<form>_<YYYY-MM-DD>.zip with manifest.json and
transcripts/<id>.srt. Needs yt-dlp (command line) and Python 3.10+.
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
import zipfile

MIN_WITH_CAPTIONS = 6
NEWEST_DAYS = 14
RETRY_WAITS = (20, 60, 150)  # up to 3 retries on rate limiting
YTDLP = shutil.which("yt-dlp") or "/opt/homebrew/bin/yt-dlp"  # the Mac's Homebrew, when it isn't on PATH; Windows uses PATH


EXTRA = []


class Fail(Exception):
    pass


def say(msg):
    print(msg, flush=True)


def fail(msg):
    print("ERROR: " + msg, file=sys.stderr, flush=True)
    sys.exit(1)


def run_ytdlp(args, retries=True):
    """Run yt-dlp; retry with backoff on rate limiting. Returns (stdout, stderr, code)."""
    waits = list(RETRY_WAITS) if retries else []
    while True:
        p = subprocess.run([YTDLP, "--no-update", "--no-warnings", *EXTRA, *args],
                           capture_output=True, text=True, encoding="utf-8", errors="replace")
        err = p.stderr or ""
        limited = re.search(r"429|too many requests|rate.?limit|try again later|not a bot|confirm you.re not", err, re.I)
        if p.returncode != 0 and limited:
            if not waits:
                raise Fail("rate limited by YouTube after 3 retries; try again later")
            w = waits.pop(0)
            say(f"rate limited, waiting {w}s")
            time.sleep(w)
            continue
        return p.stdout, err, p.returncode


def channel_base(arg):
    arg = arg.strip()
    if arg.startswith("@"):
        return "https://www.youtube.com/" + arg
    if re.fullmatch(r"[\w.\-]+", arg) and "." not in arg.split("/")[0]:
        return "https://www.youtube.com/@" + arg
    if not arg.startswith("http"):
        arg = "https://" + arg
    arg = re.sub(r"[?#].*$", "", arg).rstrip("/")
    arg = re.sub(r"/(videos|shorts|streams|featured|live|playlists|about)$", "", arg)
    return arg


def list_channel(base, form):
    tab = "videos" if form == "long" else "shorts"
    out, err, code = run_ytdlp(["--flat-playlist", "--extractor-args", "youtubetab:approximate_date",
                                "-j", f"{base}/{tab}"])
    items = []
    for line in out.splitlines():
        try:
            items.append(json.loads(line))
        except ValueError:
            pass
    if not items:
        if re.search(r"404|does not exist|not found|unavailable|no videos|Unable to recognize|Unsupported URL", err, re.I) or code == 0:
            raise Fail(f"channel not found or has no {tab}: {base}")
        raise Fail("could not list the channel: " + (err.strip().splitlines() or ["unknown error"])[-1][:150])
    return items


def to_epoch(d):
    if d.get("timestamp"):
        return d["timestamp"]
    ud = d.get("upload_date")
    if ud:
        return dt.datetime.strptime(ud, "%Y%m%d").replace(tzinfo=dt.timezone.utc).timestamp()
    return None


def full_info(vid):
    out, err, code = run_ytdlp(["--skip-download", "-j", f"https://www.youtube.com/watch?v={vid}"])
    try:
        return json.loads(out)
    except ValueError:
        return None


def pick_caption(info):
    """Return (kind, lang) for the best caption track, or None. kind: 'manual' | 'auto'."""
    subs = info.get("subtitles") or {}
    auto = info.get("automatic_captions") or {}
    own = (info.get("language") or "").split("-")[0]

    def has_vtt(tracks, k):
        return any(t.get("ext") == "vtt" for t in tracks.get(k, [])) or bool(tracks.get(k))

    manual_keys = [k for k in subs if k != "live_chat" and has_vtt(subs, k)]
    for k in manual_keys:
        if k.split("-")[0] == "en":
            return "manual", k
    for k in manual_keys:
        if own and k.split("-")[0] == own:
            return "manual", k
    if manual_keys:
        return "manual", manual_keys[0]
    keys = [k for k in auto if has_vtt(auto, k)]
    orig = [k for k in keys if k.endswith("-orig")]
    if orig:
        return "auto", orig[0]
    for k in keys:
        if own and k.split("-")[0] == own:
            return "auto", k
    for k in keys:
        if k.split("-")[0] == "en":
            return "auto", k
    return None


TS = re.compile(r"(\d+:)?(\d\d):(\d\d)[.,](\d{3})\s*-->\s*(\d+:)?(\d\d):(\d\d)[.,](\d{3})")


def _sec(h, m, s, ms):
    return int(h[:-1] if h else 0) * 3600 + int(m) * 60 + int(s) + int(ms) / 1000


def vtt_to_srt(text):
    rolling = bool(re.search(r"<\d\d:\d\d:\d\d\.\d{3}>", text))  # auto captions
    cues = []
    for block in re.split(r"\n\s*\n", text.replace("\r", "")):
        lines = block.strip().split("\n")
        for i, ln in enumerate(lines):
            m = TS.search(ln)
            if m:
                g = m.groups()
                start, end = _sec(*g[0:4]), _sec(*g[4:8])
                body = []
                for t in lines[i + 1:]:
                    t = re.sub(r"<[^>]+>", "", t)
                    t = re.sub(r"\s+", " ", t.replace("&nbsp;", " ").replace("&amp;", "&")
                               .replace("&lt;", "<").replace("&gt;", ">")).strip()
                    if t:
                        body.append(t)
                if body:
                    cues.append([start, end, body])
                break
    out = []
    prev = []
    for start, end, body in cues:
        if rolling:
            new = [b for b in body if b not in prev]
            prev = body
            if not new:
                continue
            body = new
        elif out and out[-1][2] == body and start - out[-1][1] < 0.1:
            out[-1][1] = end
            continue
        out.append([start, end, body])
    for i in range(len(out) - 1):  # no overlaps
        if out[i][1] > out[i + 1][0]:
            out[i][1] = out[i + 1][0]
        if out[i][1] <= out[i][0]:
            out[i][1] = out[i][0] + 0.2

    def ts(x):
        ms = int(round(x * 1000))
        return f"{ms // 3600000:02d}:{ms // 60000 % 60:02d}:{ms // 1000 % 60:02d},{ms % 1000:03d}"

    return "".join(f"{n}\n{ts(s)} --> {ts(e)}\n{chr(10).join(b)}\n\n"
                   for n, (s, e, b) in enumerate(out, 1))


def download_srt(vid, kind, lang, tmp):
    flag = "--write-subs" if kind == "manual" else "--write-auto-subs"
    outtpl = os.path.join(tmp, vid)
    for f in os.listdir(tmp):
        if f.startswith(vid + "."):
            os.remove(os.path.join(tmp, f))
    run_ytdlp(["--skip-download", flag, "--sub-langs", re.escape(lang) if False else lang,
               "--sub-format", "vtt", "-o", outtpl, f"https://www.youtube.com/watch?v={vid}"])
    for f in os.listdir(tmp):
        if f.startswith(vid + ".") and f.endswith(".vtt"):
            with open(os.path.join(tmp, f), encoding="utf-8", errors="replace") as fh:
                srt = vtt_to_srt(fh.read())
            return srt if srt.strip() else None
    return None


def sweep_temp():
    """Deletes the caption folders a killed run left in the temp folder: only spine-learn-*, never a link, untouched for 10 minutes."""
    root = tempfile.gettempdir()
    for name in os.listdir(root):
        d = os.path.join(root, name)
        if not name.startswith("spine-learn-") or os.path.islink(d) or os.path.realpath(d) != os.path.join(os.path.realpath(root), name) or not os.path.isdir(d):
            continue
        try:
            newest = max([os.path.getmtime(d)] + [os.path.getmtime(os.path.join(d, f)) for f in os.listdir(d)])
            if time.time() - newest > 600:
                shutil.rmtree(d, ignore_errors=True)
        except OSError:
            pass


def main():
    ap = argparse.ArgumentParser(description="Fetch a channel's most and least popular videos' captions for Spine.")
    ap.add_argument("channel", help="channel URL or @handle")
    ap.add_argument("--form", required=True, choices=["long", "shorts"])
    ap.add_argument("--top", type=int, default=12)
    ap.add_argument("--bottom", type=int, default=12)
    ap.add_argument("--since", help="only videos uploaded on or after YYYY-MM-DD")
    ap.add_argument("--out", default="~/Downloads")
    ap.add_argument("--cookies-from-browser", metavar="BROWSER",
                    help="only if YouTube asks to confirm you are not a bot (e.g. chrome)")
    a = ap.parse_args()

    if a.cookies_from_browser:
        EXTRA.extend(["--cookies-from-browser", a.cookies_from_browser])
    if not os.path.exists(YTDLP):
        fail("yt-dlp not found (Mac: brew install yt-dlp; Windows: winget install yt-dlp.yt-dlp)")
    out_dir = os.path.expanduser(a.out)
    os.makedirs(out_dir, exist_ok=True)
    now = time.time()
    since = None
    if a.since:
        try:
            since = dt.datetime.strptime(a.since, "%Y-%m-%d").replace(tzinfo=dt.timezone.utc).timestamp()
        except ValueError:
            fail("--since must look like 2024-01-01")

    try:
        base = channel_base(a.channel)
        say("listing the channel")
        items = list_channel(base, a.form)
        first = items[0]
        ch_name = first.get("playlist_channel") or first.get("channel") or first.get("playlist_uploader") or ""
        handle = (first.get("playlist_uploader_id") or "").lstrip("@")
        if not handle:
            m = re.search(r"/@([^/]+)", base)
            handle = m.group(1) if m else (first.get("playlist_channel_id") or "channel")
        ch_url = first.get("playlist_webpage_url") or base
        ch_url = re.sub(r"/(videos|shorts)$", "", ch_url)

        # rank from the flat listing (its views are rounded; dates are missing for Shorts)
        listed = any(d.get("view_count") for d in items)  # YouTube's Shorts list gives yt-dlp no views (seen 2026-12-24)
        flat = []
        for d in items:
            if d.get("live_status") in ("is_live", "is_upcoming", "was_live", "post_live"):
                continue
            ts_ = to_epoch(d)
            if ts_ and (now - ts_ < NEWEST_DAYS * 86400 or (since and ts_ < since)):
                continue
            if listed and not (d.get("view_count") or 0):
                continue
            flat.append((d, ts_))

        def rough(x):
            d, t = x
            v = d.get("view_count") or 0
            return v / max((now - t) / 86400, 1) if t else v
        flat.sort(key=rough, reverse=True)

        # details only for the picked videos, walking in from each end until
        # enough with captions are found (one request at a time)
        looked = [0]
        subs_box = [None]

        def detail(d):
            looked[0] += 1
            info = full_info(d["id"])
            say(f"details {looked[0]}")
            if not info:
                return None
            if info.get("is_live") or info.get("live_status") in ("is_live", "is_upcoming", "was_live", "post_live"):
                return None
            views = info.get("view_count") or 0
            t = to_epoch(info)
            if not views or not t:
                return None
            if now - t < NEWEST_DAYS * 86400 or (since and t < since):
                return None
            if subs_box[0] is None:
                subs_box[0] = info.get("channel_follower_count")
            cap = pick_caption(info)
            if not cap:
                return None
            return {"id": info["id"], "title": info.get("title") or "", "views": views,
                    "vpd": views / max((now - t) / 86400, 1.0), "t": t,
                    "dur": int(info.get("duration") or 0), "cap": cap}

        def walk(seq, n, limit):
            got = []
            for x in seq:
                if len(got) >= n or looked[0] >= limit:
                    break
                v = detail(x[0])
                if v:
                    got.append(v)
            return got
        limit = 3 * (a.top + a.bottom) + 10
        if listed:
            top = walk(flat, a.top, limit // 2)
            topids = {v["id"] for v in top}
            bottom = walk([x for x in reversed(flat) if x[0]["id"] not in topids], a.bottom, limit)
            bottom.reverse()
        else:
            # no views to rank by: look up videos spread evenly over the channel (the newest ones with --since), rank those
            n = min(len(flat), limit)
            pool = flat[:n] if a.since else [flat[i * len(flat) // n] for i in range(n)]
            say(f"the list has no view counts: looking up {n} of {len(flat)} videos, a few seconds each")
            seen = sorted(walk(pool, n, n), key=lambda v: v["vpd"], reverse=True)
            top = seen[:min(a.top, (len(seen) + 1) // 2)]
            bottom = seen[len(top):][-a.bottom:] if a.bottom else []
        subs_count = subs_box[0]
        if len(top) + len(bottom) < MIN_WITH_CAPTIONS:
            raise Fail(f"only {len(top) + len(bottom)} videos have captions (need {MIN_WITH_CAPTIONS})")
        chosen = [(v, "top") for v in top] + [(v, "bottom") for v in bottom]

        sweep_temp()
        tmp = tempfile.mkdtemp(prefix="spine-learn-")
        manifest_videos, files = [], {}
        try:
            for i, (v, grp) in enumerate(chosen, 1):
                kind, lang = v["cap"]
                srt = download_srt(v["id"], kind, lang, tmp)
                fname = None
                if srt:
                    fname = v["id"] + ".srt"
                    files[fname] = srt
                else:
                    say(f"no captions could be downloaded for {v['id']}, noted")
                manifest_videos.append({
                    "id": v["id"], "title": v["title"], "views": v["views"],
                    "viewsPerDay": round(v["vpd"], 2),
                    "uploaded": dt.datetime.fromtimestamp(v["t"], dt.timezone.utc).strftime("%Y-%m-%d"),
                    "durationSec": v["dur"], "group": grp,
                    "transcript": fname, "lang": lang if fname else None})
                say(f"{i}/{len(chosen)}")
        finally:
            shutil.rmtree(tmp, ignore_errors=True)
        if len(files) < MIN_WITH_CAPTIONS:
            raise Fail(f"only {len(files)} videos gave captions (need {MIN_WITH_CAPTIONS})")

        today = dt.date.today().isoformat()
        manifest = {"spineLearn": 1,
                    "channel": {"name": ch_name, "handle": "@" + handle, "url": ch_url,
                                    "subscribers": subs_count},
                    "form": a.form, "fetched": today, "videos": manifest_videos}
        safe = re.sub(r"[^\w.\-]", "_", handle)
        zpath = os.path.join(out_dir, f"spine-learn_{safe}_{a.form}_{today}.zip")
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(manifest, indent=2, ensure_ascii=False))
            for fn, body in files.items():
                z.writestr("transcripts/" + fn, body)
        say(zpath)
    except Fail as e:
        fail(str(e))


if __name__ == "__main__":
    main()
