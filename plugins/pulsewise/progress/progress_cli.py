#!/usr/bin/env python3
# PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
# Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.
"""The progress helper's command line (`progress.py run`, `start`, `step`, `finish`, `fail`): progress.py hands over to
main() here when it is run as a program. `run` reads a command's progress from what it prints.
"""

import argparse
import os
import re
import shutil
import subprocess
import sys
import threading
import time

from progress import Job, _sized
from progress_files import JOBS, _file_lock, _read_json, _scrub

# A `run` whose command has printed this long with no count in it (no N/M, NN% or time=) is marked, once, so Claude is
# told to feed it (mark_uncounted).
NO_COUNT_S = 30

DURATION = re.compile(r"Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)")
TIME = re.compile(r"\btime=\s*(\d+):(\d+):(\d+(?:\.\d+)?)")
FRAME = re.compile(r"\bframe=\s*(\d+)")
PERCENT = re.compile(r"(\d{1,3}(?:\.\d+)?)\s?%")
COUNT = re.compile(r"(?<![\d/.])(\d+)\s*/\s*(\d+)(?![\d/.])")


def _seconds(match):
    hours, minutes, seconds = match.groups()
    return int(hours) * 3600 + int(minutes) * 60 + float(seconds)


class _OutputReader:
    """Reads a command's progress from what it prints: ffmpeg's time= against
    its Duration, frame= against --total, NN%, or N/M counts; with --count-lines,
    one item per line that matches, against --total."""

    def __init__(self, job, step_name, total, is_ffmpeg=False, count_lines=None, unit=None):
        self.job = job
        self.step_name = step_name
        self.total = total
        self.duration = None
        # ffmpeg's encoder summaries are full of unrelated percentages
        self.is_ffmpeg = is_ffmpeg
        self.count_lines = count_lines
        self.unit = unit
        self.matched = 0
        self.lines = 0
        self.began = time.time()

    def feed(self, line):
        self.lines += 1
        if self.count_lines is not None:
            # One item per matching line ("saved: x.json"): the command's own N/M or % lines are not read then.
            if self.count_lines.search(line):
                self.matched += 1
                self.job.count(self.step_name, self.matched, self.total, unit=self.unit)
            return
        self._read(line)

    def is_uncounted(self):
        """True once the command has printed for NO_COUNT_S with no count reaching its job (its own, or a `step` fed
        from another shell)."""
        has_count = any(step.get("total") for step in self.job.data["steps"])
        return self.lines > 0 and not has_count and time.time() - self.began >= NO_COUNT_S

    def _read(self, line):
        if self.duration is None:
            match = DURATION.search(line)
            if match:
                self.duration = _seconds(match)
        match = FRAME.search(line)
        if match and self.total:
            self.job.count(self.step_name, min(int(match.group(1)), self.total), self.total)
            return
        match = TIME.search(line)
        if match and self.duration:
            done = min(_seconds(match), self.duration)
            self.job.count(self.step_name, round(done * 10), round(self.duration * 10), unit="%")
            return
        if self.is_ffmpeg:
            return
        match = PERCENT.search(line)
        if match:
            value = float(match.group(1))
            if 0 <= value <= 100:
                self.job.count(self.step_name, round(value * 10), 1000, unit="%")
                return
        match = COUNT.search(line)
        if match:
            done, total = int(match.group(1)), int(match.group(2))
            if 2 <= total and done <= total:
                self.job.count(self.step_name, done, total, unit=self.unit)


def _watch_count(reader, job, name):
    """Marks a `run` job that prints with no count, once, and says so in its output: Claude reads the line, and
    PulseWise tells it too (the job file's "uncounted")."""
    while not job._closed:
        time.sleep(1)
        if reader.is_uncounted():
            job.mark_uncounted()
            print(
                f'progress.py: "{name}" prints no count (no N/M, NN% or time= line), so the bar cannot move it. Feed it from '
                f'another shell as items finish: progress.py step "{name}" "{name}" <done> <total> --unit <things>; or wrap its '
                f'loop in Python with progress.track; next time, run --count-lines "<regex>" --total N counts one item per '
                f"matching line.",
                file=sys.stderr,
                flush=True,
            )
            return


def _pump(stream, sink, reader):
    buffer = b""
    while True:
        chunk = stream.read1(4096) if hasattr(stream, "read1") else stream.read(4096)
        if not chunk:
            break
        sink.buffer.write(chunk)
        sink.flush()
        buffer += chunk
        parts = re.split(rb"[\r\n]", buffer)
        buffer = parts.pop()
        for part in parts:
            _feed(reader, part)
    if buffer:
        _feed(reader, buffer)


def _feed(reader, part):
    """Reads one line's progress; a failed status write never stops the command's output being read."""
    try:
        reader.feed(part.decode("utf-8", "replace"))
    except Exception:
        pass


def _run(args):
    command = args.command[1:] if args.command[:1] == ["--"] else args.command
    if not command:
        sys.exit("progress.py run: give a command after --")
    name = args.name or os.path.basename(command[0])
    run_job = Job(name, steps=[name], point=args.point, redoes=args.redoes)
    run_job.data["argv"] = _scrub(" ".join(command))[:400]
    run_job.data["script"] = os.path.basename(command[0])
    run_job.step(name, 0 if args.count_lines and args.total else None, args.total if args.count_lines else None, args.unit)
    try:
        count_lines = re.compile(args.count_lines) if args.count_lines else None
    except re.error as error:
        run_job.fail(f"--count-lines: {error}")
        sys.exit(f"progress.py run: --count-lines: {error}")
    reader = _OutputReader(run_job, name, args.total, "ffmpeg" in os.path.basename(command[0]), count_lines, args.unit)
    try:
        # Its full path: Windows finds npx, npm and the like (.cmd files) by name only for a shell.
        command[0] = shutil.which(command[0]) or command[0]
        child = subprocess.Popen(command, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    except OSError as error:
        run_job.fail(str(error))
        sys.exit(f"progress.py run: {error}")
    pumps = [
        threading.Thread(target=_pump, args=(child.stdout, sys.stdout, reader), daemon=True),
        threading.Thread(target=_pump, args=(child.stderr, sys.stderr, reader), daemon=True),
    ]
    for pump in pumps:
        pump.start()
    threading.Thread(target=_watch_count, args=(reader, run_job, name), daemon=True).start()
    try:
        code = child.wait()
    except KeyboardInterrupt:
        child.terminate()
        code = child.wait()
    for pump in pumps:
        pump.join(timeout=2)
    if code == 0:
        run_job.finish()
    else:
        run_job.fail(f"exit code {code}")
    sys.exit(code)


def _find(ref):
    """A job file by id, else the newest running job of that name started from this chat."""
    path = JOBS / f"{ref}.json"
    if path.exists():
        return path
    session = os.environ.get("CLAUDE_CODE_SESSION_ID")
    best = None
    for candidate in JOBS.glob("*.json"):
        data = _read_json(candidate, None)
        if not data or data.get("name") not in (ref, _scrub(ref)) or data.get("state") != "running":
            continue
        if session and data.get("session") not in (None, session):
            continue
        if best is None or data.get("started", 0) > best[0]:
            best = (data.get("started", 0), candidate)
    return best[1] if best else None


def _load(path):
    """A job file as a Job to change, or None. One already finished is closed: a step on it changes nothing."""
    data = _read_json(path, None)
    if not data or "id" not in data:
        return None
    found = Job.__new__(Job)
    found.id, found.path, found.data = data["id"], path, data
    found._lock, found._last_write, found._closed = threading.Lock(), 0.0, data.get("state") != "running"
    # Read and written under the file's lock already (_change): nothing to take in from elsewhere.
    found._shared, found._written = False, None
    return found


def _change(ref, change, is_strict=True):
    """Reads, changes and writes a job file under its lock, so step, finish and fail from separate commands never undo
    each other (a step that loses the race to a finish finds the job closed). With no running job of that name, a
    step is left out with a note; finish and fail stop with an error."""
    path = _find(ref)
    if path is None:
        if is_strict:
            sys.exit(f"progress.py: no running job {ref!r}")
        print(f"progress.py: no running job {ref!r}; this step is left out", file=sys.stderr)
        return
    with _file_lock(path):
        found = _load(path)
        if found is None:
            sys.exit(f"progress.py: no running job {ref!r}")
        change(found)


def _items(text):
    """A step's items as `start` gives them: "12 videos" is (12, "videos"), "40" is (40, None); None for anything else."""
    found = re.fullmatch(r"\s*(\d+)\s*(.*?)\s*", text)
    return (int(found.group(1)), found.group(2) or None) if found and int(found.group(1)) > 0 else None


def main(argv=None):
    parser = argparse.ArgumentParser(prog="progress.py", description="Report progress to the progress bar.")
    commands = parser.add_subparsers(dest="action", required=True)

    run_parser = commands.add_parser("run", help="run a command and read its progress from its output")
    run_parser.add_argument("--name", help="name shown on the bar (default: the command)")
    run_parser.add_argument("--point", help="task-list point this belongs to: its number in the list (or its name)")
    run_parser.add_argument("--total", type=int, help="total frames, for ffmpeg's frame= counter; with --count-lines, all the items")
    run_parser.add_argument("--count-lines", help="a regex: each output line it matches is one item done (for a command that prints a line per item and no N/M)")
    run_parser.add_argument("--unit", help="what an item is, plural: files, clips, Shorts")
    run_parser.add_argument("--redoes", help="name or id of a stopped job this one redoes")
    run_parser.add_argument("command", nargs=argparse.REMAINDER)

    start_parser = commands.add_parser("start", help="start a step-by-step job; later calls name it by its name or id")
    start_parser.add_argument("name")
    start_parser.add_argument("--steps", default="", help='comma-separated step names (a name with a comma in it goes through --step), each with an optional weight after its last colon: "Encode:12,Stills:0.5"')
    start_parser.add_argument("--totals", default="", help='the items of each step, known up front: "Encode:12 videos,Stills:40"')
    start_parser.add_argument("--step", action="append", default=[], metavar="NAME", help="one step's name, exactly as written, commas and colons kept; give it once for each step, in order")
    start_parser.add_argument("--step-weight", action="append", default=[], nargs=2, metavar=("NAME", "WEIGHT"), help='a --step\'s rough relative length: --step-weight "Encode" 12')
    start_parser.add_argument("--step-total", action="append", default=[], nargs=2, metavar=("NAME", "ITEMS"), help='a --step\'s items, known up front: --step-total "Encode" "12 videos"')
    start_parser.add_argument("--point", help="task-list point this belongs to: its number in the list (or its name)")
    start_parser.add_argument("--redoes", help="name or id of a stopped job this one redoes")

    step_parser = commands.add_parser(
        "step", help="set the current step as it starts, with done/total for the items inside it (never its own place in the list); a name not listed at start is added to the job, so give any extra work (a rerun, a side check, a retry) its own step as it starts"
    )
    step_parser.add_argument("id", help="the job's name or id")
    step_parser.add_argument("step", help="the step's name: one to three plain words")
    step_parser.add_argument("done", nargs="?", type=int, help="items inside the step done so far (tests passed, pages checked)")
    step_parser.add_argument("total", nargs="?", type=int, help="all the items inside the step")
    step_parser.add_argument("--unit", help="what an item is, plural: tests, pages, images")

    finish_parser = commands.add_parser("finish", help="mark a job done")
    finish_parser.add_argument("id", help="the job's name or id")

    fail_parser = commands.add_parser("fail", help="mark a job failed")
    fail_parser.add_argument("id", help="the job's name or id")
    fail_parser.add_argument("message", nargs="?")

    args = parser.parse_args(argv)
    if args.action == "run":
        _run(args)
    elif args.action == "start":
        sized = [_sized(s) for s in args.steps.split(",") if s.strip()]
        steps = [step_name for step_name, _ in sized]
        weights = {step_name: size for step_name, size in sized if size is not None}
        totals = {}
        for part in args.totals.split(","):
            step_name, sep, count = part.rpartition(":")
            items = _items(count) if sep and step_name.strip() else None
            if items:
                totals[step_name.strip()] = items
        steps += [step_name for step_name in args.step if step_name.strip()]
        for step_name, size in args.step_weight:
            if step_name in steps and re.fullmatch(r"\s*\d+(\.\d+)?\s*", size):
                weights[step_name] = float(size)
            else:
                print(f"progress.py: --step-weight {step_name!r} {size!r} is left out: name a step as listed, and a number", file=sys.stderr)
        for step_name, count in args.step_total:
            items = _items(count)
            if step_name in steps and items:
                totals[step_name] = items
            else:
                print(f"progress.py: --step-total {step_name!r} {count!r} is left out: name a step as listed, and its items (\"12 videos\")", file=sys.stderr)
        # Each call runs in a shell that exits at once, so there is no process to watch: the job stays alive
        # while it keeps reporting (30 minutes after its last step), and ends with finish or fail.
        started = Job(args.name, steps=steps, point=args.point, weights=weights, totals=totals, heartbeat=False, ttl_ms=30 * 60 * 1000, redoes=args.redoes)
        started.data["argv"] = ""
        started._write(force=True)
        print(started.id)
    elif args.action == "step":
        _change(args.id, lambda found: found.step(args.step, args.done, args.total, args.unit), is_strict=False)
    elif args.action == "finish":
        _change(args.id, lambda found: found.finish())
    elif args.action == "fail":
        _change(args.id, lambda found: found.fail(args.message))
