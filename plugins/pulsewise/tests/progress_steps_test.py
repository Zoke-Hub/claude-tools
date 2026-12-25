# PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
# Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.
"""The helper's steps as a job runs: names kept whole, added steps in their place, and only the time each one ran.

Run: python3 tests/progress_steps_test.py (standard library only; it writes to a temporary folder).
"""

import contextlib
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HELPER = Path(__file__).resolve().parent.parent / "progress" / "progress.py"
MIN = 60_000


class Steps(unittest.TestCase):
    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        os.environ["CLAUDE_PROGRESS_DIR"] = folder.name
        spec = importlib.util.spec_from_file_location("progress_under_test", HELPER)
        self.helper = importlib.util.module_from_spec(spec)
        # Its files afresh, for this test's folder.
        for name in ("progress", "progress_files", "progress_cli"):
            sys.modules.pop(name, None)
        sys.modules["progress"] = sys.modules["progress_under_test"] = self.helper
        spec.loader.exec_module(self.helper)
        # Whole minutes and tenths, from a round start, so times read as the test writes them.
        self.t0 = 1_800_000_000_000
        self.at(0)

    def at(self, minutes):
        self.helper._now = lambda: self.t0 + round(minutes * MIN)

    def cli(self, *args):
        with contextlib.redirect_stdout(io.StringIO()), contextlib.redirect_stderr(io.StringIO()) as notes:
            self.helper.main([str(a) for a in args])
        return notes.getvalue()

    def steps(self):
        (path,) = (self.root / "jobs").glob("*.json")
        return json.loads(path.read_text(encoding="utf-8"))["steps"]

    def row(self):
        """Each step as (name, state, from, to), in minutes from the start."""
        minutes = lambda ms: None if ms is None else round((ms - self.t0) / MIN, 2)
        return [(s["name"], s["state"], minutes(s["started"]), minutes(s["ended"])) for s in self.steps()]

    def real_job(self, first, *how):
        self.cli("start", "Neck", *how)
        self.cli("step", "Neck", first)
        started = self.row()
        for minute, name, done, total, unit in [(10.2, "Own hand", 0, 3, "drawings"), (23.4, "Own hand", 3, 3, "drawings"), (23.4, "Notes", 0, 3, "notes"),
                                                (38.2, "Notes", 3, 3, "notes"), (38.2, "Close up", 0, 45, "drawings"), (41.1, "Close up", 10, 45, "drawings")]:
            self.at(minute)
            self.cli("step", "Neck", name, done, total, "--unit", unit)
        self.at(51.3)
        self.cli("finish", "Neck")
        return started

    def test_the_real_job_by_every_way_to_start_it(self):
        whole = "The turn, one neck"
        ways = [
            (whole, "--steps", f"{whole},Own hand,Notes,Close up"),
            (whole, "--step", whole, "--step", "Own hand", "--step", "Notes", "--step", "Close up"),
            ("The turn", "--steps", "The turn,Own hand,Notes,Close up"),
        ]
        for first, *how in ways:
            with self.subTest(how=how[0], first=first):
                for old in (self.root / "jobs").glob("*.json"):
                    old.unlink()
                self.at(0)
                started = self.real_job(first, *how)
                self.assertEqual(started, [(first, "running", 0, None), ("Own hand", "pending", None, None), ("Notes", "pending", None, None), ("Close up", "pending", None, None)])
                self.assertEqual(self.row(), [(first, "done", 0, 10.2), ("Own hand", "done", 10.2, 23.4), ("Notes", "done", 23.4, 38.2), ("Close up", "done", 38.2, 51.3)])
                self.assertTrue(all(s["spent_ms"] == 0 for s in self.steps()))

    def test_a_cut_name_later_in_the_list_and_its_weight_and_items(self):
        self.cli("start", "Neck", "--steps", "Read,Cut, then sort:4,Tidy", "--totals", "Cut, then sort:12 clips")
        self.at(2)
        self.cli("step", "Neck", "Cut, then sort")
        self.assertEqual(self.row(), [("Read", "done", 0, 2), ("Cut, then sort", "running", 2, None), ("Tidy", "pending", None, None)])
        self.assertEqual([(s["weight"], s["total"], s["unit"]) for s in self.steps()][1], (4, 12, "clips"))

    def test_pieces_that_have_begun_are_not_joined(self):
        self.cli("start", "Neck", "--steps", "Cut,Sort,Tidy")
        self.cli("step", "Neck", "Cut")
        self.at(1)
        self.cli("step", "Neck", "Cut,Sort")
        self.assertEqual([r[0] for r in self.row()], ["Cut", "Cut,Sort", "Sort", "Tidy"])

    def test_an_added_step_goes_after_the_running_one(self):
        self.cli("start", "Neck", "--steps", "A,B,C,D")
        for minute, name in [(0, "A"), (5, "Retry A"), (8, "B"), (12, "C")]:
            self.at(minute)
            self.cli("step", "Neck", name)
        self.assertEqual(self.row(), [("A", "done", 0, 5), ("Retry A", "done", 5, 8), ("B", "done", 8, 12), ("C", "running", 12, None), ("D", "pending", None, None)])

    def test_skipping_ahead_to_a_listed_step_finishes_the_ones_before(self):
        self.cli("start", "Neck", "--steps", "A,B,C,D")
        self.at(6)
        self.cli("step", "Neck", "C")
        self.assertEqual([r[1] for r in self.row()], ["done", "done", "running", "pending"])

    def test_a_step_started_again_counts_only_the_time_it_ran(self):
        self.cli("start", "Neck", "--steps", "Draw,Check")
        for minute, name in [(0, "Draw"), (4, "Check"), (10, "Draw")]:
            self.at(minute)
            self.cli("step", "Neck", name)
        draw = self.steps()[0]
        self.assertEqual((draw["spent_ms"], draw["started"], draw["ended"], draw["state"]), (4 * MIN, self.t0 + 10 * MIN, None, "running"))
        self.at(13)
        self.cli("finish", "Neck")
        # Two stretches, 4 and 3 minutes, without the 6 between them: kept so for the next run of the job.
        known = json.loads((self.root / "history.json").read_text(encoding="utf-8"))["Neck"]
        self.assertEqual(known, {"Draw": 7 * MIN, "Check": 6 * MIN})

    def test_names_through_step_stay_as_written(self):
        notes = self.cli("start", "Neck", "--step", "Round: 12", "--step", "Cut, then sort:4", "--step-weight", "Round: 12", "3", "--step-total", "Cut, then sort:4", "8 clips", "--step-total", "Nowhere", "2")
        self.assertEqual([(s["name"], s["weight"], s["total"], s["unit"]) for s in self.steps()], [("Round: 12", 3, None, None), ("Cut, then sort:4", None, 8, "clips")])
        self.assertIn("Nowhere", notes)

    def test_a_process_holding_the_job_takes_in_another_command_s_steps(self):
        job = self.helper.Job("Neck", steps=["The turn", "one neck", "B", "C"], heartbeat=False)
        # Another shell steps into the whole name, then adds a step; then this process writes.
        self.cli("step", "Neck", "The turn, one neck")
        job._write(force=True)
        self.assertEqual([r[0] for r in self.row()], ["The turn, one neck", "B", "C"])
        self.at(3)
        self.cli("step", "Neck", "Retry")
        job._write(force=True)
        self.assertEqual([r[0] for r in self.row()], ["The turn, one neck", "Retry", "B", "C"])
        # This process starts a finished step again: the end in the file does not come back over it.
        self.at(5)
        job.step("The turn, one neck")
        self.assertEqual(self.row()[0], ("The turn, one neck", "running", 5, None))
        self.assertEqual(self.steps()[0]["spent_ms"], 3 * MIN)
        job.finish()

    def test_the_count_a_stretch_began_at(self):
        self.cli("start", "Neck", "--steps", "Draw,Tests,Fix")
        for minute, args, want in [(1, ("Tests", 14, 16), 14), (2, ("Tests", 16, 16), 14), (3, ("Fix",), None), (4, ("Tests",), 16), (5, ("Tests", 4, 16), 0)]:
            self.at(minute)
            self.cli("step", "Neck", *args)
            if want is not None:
                self.assertEqual(self.steps()[1]["from_done"], want, args)

    def test_a_step_from_another_shell_is_closed_by_the_next_one_here(self):
        job = self.helper.Job("Neck", steps=["A", "B"], heartbeat=False)
        self.at(1)
        self.cli("step", "Neck", "X")
        self.at(2)
        job.step("B")
        self.assertEqual(self.row(), [("A", "done", 0, 1), ("X", "done", 1, 2), ("B", "running", 2, None)])
        job.finish()

    def test_a_run_s_count_leaves_another_shell_s_step_current(self):
        job = self.helper.Job("Render", steps=["Render"], heartbeat=False)
        import progress_cli

        reader = progress_cli._OutputReader(job, "Render", None)
        reader.feed("10/40")
        self.at(1)
        self.cli("step", "Render", "Check")
        job._write(force=True)
        reader.feed("20/40")
        job._write(force=True)
        self.assertEqual([(s["name"], s["state"], s["done"]) for s in self.steps()], [("Render", "done", 20), ("Check", "running", None)])
        job.finish()

    def test_a_file_from_an_older_helper(self):
        self.cli("start", "Neck", "--steps", "A,B")
        (path,) = (self.root / "jobs").glob("*.json")
        data = json.loads(path.read_text(encoding="utf-8"))
        for step in data["steps"]:
            for key in ("spent_ms", "from_done", "auto"):
                del step[key]
        path.write_text(json.dumps(data), encoding="utf-8")
        for minute, name in [(2, "B"), (3, "A"), (5, "B")]:
            self.at(minute)
            self.cli("step", "Neck", name)
        self.at(6)
        self.cli("finish", "Neck")
        self.assertEqual([self.helper._spent(s) for s in self.steps()], [4 * MIN, 2 * MIN])


class SideBySide(unittest.TestCase):
    """What several processes do at the same moment, each a real one."""

    def setUp(self):
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        self.env = {**os.environ, "CLAUDE_PROGRESS_DIR": folder.name, "PYTHONPATH": str(HELPER.parent)}

    def python(self, *lines):
        return subprocess.Popen([sys.executable, "-c", "\n".join(lines)], env=self.env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True)

    def test_jobs_that_finish_together_keep_the_whole_history(self):
        kept = {f"Old {i}": {"Read": 1000} for i in range(300)}
        (self.root / "history.json").write_text(json.dumps(kept))
        runs = [self.python("import progress", *(f"progress.Job('New {n}-{i}', steps=['Read']).finish()" for i in range(5))) for n in range(4)]
        for run in runs:
            self.assertEqual((run.wait(60), run.stdout.read()), (0, ""))
            run.stdout.close()
        history = json.loads((self.root / "history.json").read_text())
        self.assertEqual(len(history), 320)
        # The names used longest ago drop off past KEEP_NAMES.
        more = self.python("import progress_files as f", "for i in range(100): f._remember(f'More {i}', {'Read': 1})")
        self.assertEqual(more.wait(60), 0)
        more.stdout.close()
        history = json.loads((self.root / "history.json").read_text())
        self.assertEqual((len(history), "Old 0" in history, "More 99" in history), (400, False, True))

    def test_no_change_is_lost_under_the_lock(self):
        path = self.root / "count.json"
        path.write_text("0")
        code = ("import json, pathlib, progress_files as f", f"p = pathlib.Path({str(path)!r})", "for _ in range(150):", "    with f._file_lock(p, 30): p.write_text(str(int(p.read_text()) + 1))")
        runs = [self.python(*code) for _ in range(4)]
        for run in runs:
            self.assertEqual((run.wait(60), run.stdout.read()), (0, ""))
            run.stdout.close()
        self.assertEqual(path.read_text(), "600")

    def test_a_point_given_as_a_number_is_written_as_text_and_a_step_takes_a_unit(self):
        run = self.python("import progress", "progress.start('Clips', steps=['Cut'], point=3)", "progress.step('Cut', 1, 4, unit='clips')")
        self.assertEqual((run.wait(60), run.stdout.read()), (0, ""))
        run.stdout.close()
        (job,) = (self.root / "jobs").glob("*.json")
        data = json.loads(job.read_text())
        self.assertEqual((data["point"], data["steps"][0]["unit"]), ("3", "clips"))

    @unittest.skipUnless(os.name == "nt", "a .cmd file is Windows' own")
    def test_run_finds_a_cmd_file_by_name(self):
        (self.root / "hello.cmd").write_text("@echo hello %1\n")
        env = {**self.env, "PATH": f"{self.root}{os.pathsep}{os.environ['PATH']}"}
        ran = subprocess.run([sys.executable, str(HELPER), "run", "--name", "Hello", "--", "hello", "there"], env=env, capture_output=True, text=True)
        self.assertEqual((ran.returncode, ran.stdout.strip()), (0, "hello there"))


if __name__ == "__main__":
    unittest.main()
