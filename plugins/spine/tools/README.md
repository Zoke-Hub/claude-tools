# Spine channel fetcher

`fetch_channel.py` lists a YouTube channel's videos, picks its most and least popular (by views per day, newest 14 days left out, live streams and zero-view premieres left out), downloads only their captions, and writes one zip for Spine's "learn from a channel" step. YouTube's Shorts list no longer gives view counts (2026-12-24), so for Shorts it looks up a spread of videos over the whole channel and picks from those: several minutes at the usual 12 and 12, and the picks are the best and weakest of that spread. Spine can't reach YouTube from inside claude.ai, so a Claude Code chat on the computer runs it and the zip is dropped into Spine.

## Run

```
python3.12 fetch_channel.py <channel URL or @handle> --form long|shorts [--top 12] [--bottom 12] [--since 2024-01-01] [--out ~/Downloads]
```

On Windows, `py -3.12` in place of `python3.12`. Needs `yt-dlp` and Python 3.10+. Prints `done/total` progress lines and, last, the zip path. Exits non-zero with a one-line reason if the channel is not found, fewer than 6 videos have captions, or YouTube keeps rate limiting (3 retries with backoff). If YouTube asks to confirm you are not a bot, wait some minutes, or the person can pass `--cookies-from-browser <browser>` themselves.

## Zip layout

`spine-learn_<handle>_<form>_<YYYY-MM-DD>.zip`

- `manifest.json`: `{"spineLearn": 1, "channel": {"name", "handle", "url", "subscribers"}, "form", "fetched", "videos": [{"id", "title", "views", "viewsPerDay", "uploaded", "durationSec", "group": "top"|"bottom", "transcript": "<id>.srt"|null, "lang"}]}` (`subscribers` is null if hidden)
- `transcripts/<id>.srt`: clean timed captions (manual first, else auto with rolling duplicates removed)

## Note

The zip holds another channel's transcripts. Spine keeps only the learned rules, never the transcripts.

# Whole test scripts through Spine

`real_run.mjs` opens Spine in its own browser, clicks topics through to Final and writes each question the page asks to a folder; `real_run_next.mjs` lists the ones waiting for an answer; `real_run_driver.js` does the clicking. Their headers say how to run them. The questions and answers are kept, so the two folders you give it go in your project, never in the temp folder (it refuses one there).
