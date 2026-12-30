#!/usr/bin/env python3
"""Builds Trial/MAP.md from each code file's header (Holds / Needs / Gives). Run after a file's header changes:
python3 make_map.py (Windows: py -3 make_map.py)"""
import re, pathlib
T = pathlib.Path(__file__).resolve().parents[2] / 'Trial'
ORDER = ['index.html', 'base.css', 'app.css', 'builder.css', 'core.js', 'cameras.js', 'sheets.js', 'projects.js', 'dialogs.js', 'shots.js', 'shootday.js', 'sets.js', 'app.js', 'sync.js', 'builder.js', 'props.js', 'people.js', 'motion.js', 'timeline.js', 'phone.js', 'track.js', 'live.js', 'sky.js', 'import3d.js', 'dev/mockdb.js', 'dev/smoke-test.js', 'dev/rehearsal.js', 'dev/big-shoot.js', 'dev/run-smoke.mjs', 'dev/temp-browser.mjs', 'dev/prop-sheet.js', 'dev/sample-recipe.js']
NOTES = {'index.html': 'the page; loads, in order: base.css, app.css, builder.css, the import map for three.js, vendor/qrcode.min.js, core.js, cameras.js, sheets.js, projects.js, dialogs.js, shots.js, shootday.js, sets.js, app.js, sync.js',
         }
TESTS = {'app.js': 'dev/smoke-test.js (all screens, sheets, dialogs, takes, cameras, export / import)',
         'sync.js': 'dev/smoke-test.js (reconnect, status, two devices, the first connect) and dev/rehearsal.js (a whole shoot on several devices) with dev/mockdb.js',
         'app.css': 'dev/rehearsal.js (screens: nothing runs into anything, PC, iPad and phone); Work/Cleanup/style-snapshot.js (computed styles per view)', 'shootday.js': 'dev/rehearsal.js (screens)',
         'builder.js': 'dev/smoke-test.js (3D builder: open, lens field of view, add / remove, room, frame to shot, on-set viewer, outdoors, time of day, Make new)', 'props.js': 'dev/smoke-test.js (every variant builds, added props); dev/prop-sheet.js to look at them', 'sky.js': 'dev/smoke-test.js (night is darker than day)', 'import3d.js': 'dev/smoke-test.js (glb, gltf, obj, fbx, stl)', 'base.css': 'Work/Cleanup/style-snapshot.js'}
rows = []
for f in ORDER:
    p = T / f; text = p.read_text(encoding='utf-8'); n = text.count('\n')
    head = text[:2500]
    get = lambda k: (re.search(k + r':[ \t]*([^\n]+?)(?=[ \t]+(?:Holds|Needs|Gives):|[ \t]*\*/|[ \t]*$)', head, re.M) or [None, ''])[1].strip().replace('|', '\\|')
    holds = get('Holds') or NOTES.get(f, '')
    rows.append(f'| `{f}` | {n} | {holds} | {get("Needs")} | {get("Gives")} | {TESTS.get(f, "")} |')
out = f"""# RollCall code map (Trial/)

Built by `Work/Cleanup/make_map.py` from each file's header. Don't edit by hand: change the header, then run the script.

Load order: `index.html` → `base.css` → `app.css` → `builder.css` → `vendor/qrcode.min.js` → `core.js` → `cameras.js` → `sheets.js` → `projects.js` → `dialogs.js` → `shots.js` → `shootday.js` → `sets.js` → `app.js` → `sync.js` (`vendor/jspdf*.js` on the first PDF; `builder.js` and three.js the first time a 3D set opens; `dev/mockdb.js` only on localhost with `?mock`).

| File | Lines | Holds | Needs | Gives | Tests |
|---|---|---|---|---|---|
""" + '\n'.join(rows) + """

## To change X, open Y

- The Shots page or the shot panel: `shots.js`. Order, breakdown, Shoot day, the on-set view: `shootday.js`. The 3D sets page and the QR windows: `sets.js`. Projects, settings, export / import: `projects.js`. Dialogs, the picture viewer, getting started: `dialogs.js`. Cameras, file numbers, takes: `cameras.js`. The sheets: `sheets.js`. What a click does, the side menu, full screen: `app.js`. Looks: `app.css`.
- Colours, fonts, shared parts: `base.css`.
- Saving on the device, live sync, picture uploads, the sync status line: `sync.js`.
- The 3D set builder and the on-set view's set viewer: `builder.js` (three.js in `vendor/three/`, through the import map in `index.html`), its look in `builder.css`.
- A piece of furniture, an outdoor prop, a variant, a floor: `props.js` (`FURN`, `furniture()`, `FLOORS`). A time of day: `sky.js` (`TIMES`).
- A person, a pose, a group of people: `people.js`. Keys, recorded camera moves, taking jumps out of the tracking: `motion.js`. The timeline panel: `timeline.js`.
- The phone camera: `phone.js` (its screens and controls), `track.js` (the tracking engine), `live.js` (what other open screens see), the `.pc` and `.phud` part of `builder.css`.
- Added props (asked for in Make new, or 3D files): the library half of `props.js`, sending a request `live.js` and `sendAsk()`, the rail and panel in `builder.js`, `library/` in `sync.js`; how Claude makes one: `props-guide.md`.
- Tests: `dev/smoke-test.js` (`node Trial/dev/run-smoke.mjs` runs it in a browser without a window; see its header). A whole 150-shot shoot on several devices: `dev/rehearsal.js` (`node Trial/dev/run-smoke.mjs --shoot`), its shoot in `dev/big-shoot.js`. The stand-in database for tests: `dev/mockdb.js`.

`dev/` is test-only and never goes into a release.
"""
(T / 'MAP.md').write_text(out, encoding='utf-8', newline='\n')
print('built', T / 'MAP.md', len(rows), 'files')
