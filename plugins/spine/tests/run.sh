#!/bin/bash
# Spine's tests: the pure modules (units.mjs), then the whole page headless (page.mjs) served on port 8775.
# Needs: node, python3, a browser and puppeteer-core (see machine.mjs). Gives: UNITS and PAGE totals; exit 1 if any fail.
# Usage: tests/run.sh [--shots <folder>]   (screenshots of the main screens, dark and light)
cd "$(dirname "$0")/.." || exit 1
python3 tests/serve.py 8775 >/dev/null 2>&1 &
srv=$!
# everything the run makes goes in one temp folder, deleted when it ends, also when it is stopped (what a killed run left: temp.mjs)
T=$(mktemp -d "${TMPDIR:-/tmp}/spine-test-XXXXXX") || exit 1
export SPINE_TMP="$T"
clean() {
  # stopped early: the browsers are still open and hold their files; they go first, while their helper processes can still be found
  for b in $(cat "$T"/spine-test-*/browsers 2>/dev/null); do
    if command -v taskkill >/dev/null; then taskkill //T //F //PID "$b"; else kill -9 "$b"; fi
  done >/dev/null 2>&1
  kill $srv $U $P $L 2>/dev/null
  for i in $(seq 20); do rm -rf "$T" 2>/dev/null; [ -e "$T" ] || break; sleep 0.5; done
}
trap clean EXIT
trap 'exit 130' INT TERM HUP
sleep 1
# the three suites share nothing but the served files, so they run side by side; each prints when it is done
node tests/units.mjs >"$T/u" 2>&1 & U=$!
node tests/page.mjs "$@" >"$T/p" 2>&1 & P=$!
node tests/learn_write.mjs >"$T/l" 2>&1 & L=$!
wait $U; u=$?; cat "$T/u"
wait $P; p=$?; cat "$T/p"
wait $L; l=$?; cat "$T/l"
[ $u -eq 0 ] && [ $p -eq 0 ] && [ $l -eq 0 ]
