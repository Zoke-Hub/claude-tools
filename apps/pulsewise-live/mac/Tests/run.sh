#!/bin/bash
# Runs the tests: builds the app's own code with Tests/main.swift in place of its main.swift, in .build/tests.
#   Tests/run.sh                    every test (about 45 s; the pill shows for a few of them, the pointer is left alone)
#   Tests/run.sh moves <folder>     draws every move frame by frame into that folder, to look at
#   SOURCES=<folder> Tests/run.sh   the same on another copy of the code (a backup)
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"; src="${SOURCES:-$here/../Sources/PulseWiseLive}"; out="$here/../.build/tests"
mkdir -p "$out"
files=()
for f in "$src"/*.swift; do
  n="$(basename "$f")"; case "$n" in main.swift|Package.swift) continue;; esac
  # The tests turn every light on (in red, to measure it) and reach the window's own parts.
  sed -e 's/\.fill(\.white\.opacity(isLit && hover\.isOver ? 0\.08 : 0))/.fill(Test.isRed ? Color(.sRGB, red: 1, green: 0, blue: 0) : .white.opacity(isLit \&\& hover.isOver ? 0.08 : 0))/' \
      -e '/^@MainActor final class PillPanel/,$ s/^    private /    /' "$f" > "$out/$n"
  files+=("$out/$n")
done
grep -q "Test.isRed" "$out/PillView.swift" || { echo "The lights' line in PillView.swift changed: update Tests/run.sh"; exit 1; }
cp "$here/main.swift" "$out/main.swift"
swiftc -swift-version 5 "${files[@]}" "$out/main.swift" -o "$out/run" 2>&1 | { grep "error:" || true; } | head -20
[ $# -gt 0 ] && exec "$out/run" --check "$@"
# The groups don't depend on each other, so they run side by side, each under a name of its own: the app's settings go by it, and
# with one name for all, a group could write over what another has just marked as seen.
for g in presses drawing scroll pills reading finished view claude phone; do ln -f "$out/run" "$out/run-$g"; { "$out/run-$g" --check $g > "$out/$g.txt" 2>&1 || true; } & done; wait
cd "$out"; grep -hE "^(ok|BAD) " presses.txt drawing.txt scroll.txt pills.txt reading.txt finished.txt view.txt claude.txt phone.txt || true
total=0; bad=0
for g in presses drawing scroll pills reading finished view claude phone; do
  last="$(tail -1 $g.txt)"
  if [[ "$last" =~ ^([0-9]+)\ ([0-9]+)$ ]]; then total=$((total + BASH_REMATCH[1])); bad=$((bad + BASH_REMATCH[2])); else echo "BAD  $g stopped half way: $last"; bad=$((bad + 1)); fi
done
echo "$total passed, $bad failed"; [ $bad = 0 ]
