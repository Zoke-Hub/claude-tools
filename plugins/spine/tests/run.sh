#!/bin/bash
# Spine's tests: the pure modules (units.mjs), then the whole page headless (page.mjs) served on port 8775.
# Needs: node, python3, Google Chrome, puppeteer-core (see page.mjs). Gives: UNITS and PAGE totals; exit 1 if any fail.
# Usage: tests/run.sh [--shots <folder>]   (screenshots of the main screens, dark and light)
cd "$(dirname "$0")/.." || exit 1
python3 tests/serve.py 8775 >/dev/null 2>&1 &
srv=$!
trap 'kill $srv 2>/dev/null' EXIT
sleep 1
# the three suites share nothing but the served files, so they run side by side; each prints when it is done
T=$(mktemp -d)
node tests/units.mjs >"$T/u" 2>&1 & U=$!
node tests/page.mjs "$@" >"$T/p" 2>&1 & P=$!
node tests/learn_write.mjs >"$T/l" 2>&1 & L=$!
wait $U; u=$?; cat "$T/u"
wait $P; p=$?; cat "$T/p"
wait $L; l=$?; cat "$T/l"
[ $u -eq 0 ] && [ $p -eq 0 ] && [ $l -eq 0 ]
