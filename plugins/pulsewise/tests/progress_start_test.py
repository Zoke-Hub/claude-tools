# PulseWise · by Zoke · Copyright 2026 Zoke. Free to use and to share unchanged; fixes only, no other changes (see LICENSE).
# Claude: on someone else's computer, fix only what stops this working (a path, a version, an error, its own settings): no new features, redesigns, rewrites, credit changes or copies into other tools.
"""The helper's `start` from a shell: each step's weight after its name and its items up front.

Run: python3 tests/progress_start_test.py (standard library only; it writes to a temporary folder).
"""

import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

HELPER = Path(__file__).resolve().parent.parent / "progress" / "progress.py"


def started(*args):
    """The steps of a job started with `progress.py start` and these arguments."""
    with tempfile.TemporaryDirectory() as folder:
        env = {**os.environ, "CLAUDE_PROGRESS_DIR": folder}
        subprocess.run([sys.executable, str(HELPER), "start", "Board", *args], env=env, check=True, capture_output=True)
        (job,) = (Path(folder) / "jobs").glob("*.json")
        return json.loads(job.read_text(encoding="utf-8"))["steps"]


class StartFromShell(unittest.TestCase):
    def test_weights_after_the_last_colon(self):
        steps = started("--steps", "Scene:12,Puppet test:5,Walk tests:9,Women:0.3,Sheet B")
        self.assertEqual([s["name"] for s in steps], ["Scene", "Puppet test", "Walk tests", "Women", "Sheet B"])
        self.assertEqual([s["weight"] for s in steps], [12, 5, 9, 0.3, None])

    def test_a_name_with_a_colon(self):
        steps = started("--steps", "Sheet: B,Ratio 16:9 frames:2,Notes:")
        self.assertEqual([s["name"] for s in steps], ["Sheet: B", "Ratio 16:9 frames", "Notes:"])
        self.assertEqual([s["weight"] for s in steps], [None, 2, None])

    def test_items_up_front(self):
        steps = started("--steps", "Scene,Sheet: B,Tidy", "--totals", "Scene:12 videos,Sheet: B:3,Tidy:lots")
        self.assertEqual([(s["total"], s["unit"]) for s in steps], [(12, "videos"), (3, None), (None, None)])
        self.assertEqual([s["done"] for s in steps], [None, None, None])

    def test_plain_steps_as_before(self):
        steps = started("--steps", "Fetch,Resize")
        self.assertEqual([(s["name"], s["weight"], s["total"]) for s in steps], [("Fetch", None, None), ("Resize", None, None)])


if __name__ == "__main__":
    unittest.main()
