"""Builds app/MAP.md, Spine's code map, from each file's header line (house cleanup-check, "Header and map").
Needs: python 3.9+. Gives: app/MAP.md (areas in load order, sizes, the tests that cover each, and where to go for a change).
Run: python3 tests/build_map.py   (after any change that adds a file or changes a header)"""
import pathlib, re

ROOT = pathlib.Path(__file__).resolve().parent.parent
APP = ROOT / 'app'
# load order (index.html's <script> and <link> tags), and the test groups that cover each file
FILES = [
    ('index.html', 'page A-H, R, K, Z', 'The page\'s markup only: the icons, every screen\'s HTML, then the stylesheet links and the scripts in load order (since b44; the code is in the app-* files)'),
    ('core.js', 'units core; page A, H, W', None),
    ('channel-own.js', 'units rules; page E, S, T', 'The channel built into this edition: its name, speaking pattern, voice, craft and Settings lines. Optional: the public edition has no such file'),
    ('measure.js', 'units measure', None),
    ('export.js', 'units export', None),
    ('engine-long-base.js', 'units engines', None),
    ('engine-long.js', 'units engines', None),
    ('engine-shorts.js', 'units engines', None),
    ('screen-write-cards.js', 'page B, C; learn and Write', None),
    ('screen-write.js', 'page B, C; learn and Write', None),
    ('screen-final.js', 'page B, C (Final)', None),
    ('learn-read.js', 'learn and Write', None),
    ('learn.js', 'page A (loads), K, W; learn and Write', None),
    ('app-state.js', 'page A, B, C, G', None),
    ('app-ui.js', 'page B-F', None),
    ('app-scripts.js', 'page A, E, H', None),
    ('app-start.js', 'page B, C', None),
    ('app-structure.js', 'page B, F', None),
    ('app-shorts.js', 'page B, C, W', None),
    ('app-videos.js', 'page D', None),
    ('app-undo-final.js', 'page B, C, F', None),
    ('app-settings.js', 'page D, K', None),
    ('app-rules.js', 'page E, R', None),
    ('app-train.js', 'page T, W', None),
    ('app-boot.js', 'page A, H', None),
    ('app-base.css', 'screenshots', None),
    ('app-screens.css', 'screenshots', None),
    ('app-components.css', 'screenshots', None),
    ('screen-write.css', 'screenshots', None),
    ('screen-final.css', 'screenshots', None),
    ('learn.css', 'screenshots', None),
    ('rules.json', 'units rules', 'The rule pack: a copy of ../rules/rules.json, which ../rules/build.py writes; never edited here'),
]
CHANGE = [
    ('a measured check (sentence runs, long sentences, stacked figures, two questions)', 'measure.js'),
    ('what Claude is asked, or how its answer is shaped, for long-form', 'engine-long.js; the helpers its jobs share, voice and rules: engine-long-base.js'),
    ('the same for Shorts', 'engine-shorts.js'),
    ('the Write screen or the checks panel', 'screen-write.js (+ .css); the check cards and the list: screen-write-cards.js'),
    ('Facts, Final or the export menu', 'screen-final.js (+ .css); the document shape in export.js'),
    ('learning a channel\'s rules from its videos', 'learn.js (+ .css); reading transcripts and retention files: learn-read.js; the fetcher is ../tools/fetch_channel.py'),
    ('which rules a script gets (ground, channel, shared)', 'app-scripts.js: rulesFor, groundFor, sharedFor, sharedTo, judgeOK'),
    ('training from files: the paths, the request, the pasted answer, approved rules', 'app-train.js: trainTargets, trainRequest, storeTrain, trainedFor (../TRAINING.md is the chat\'s side)'),
    ('the Rules page, Make a ground rule, Share with', 'app-rules.js: rulesPage, ruleListHTML, startGround (GD), sharePickHTML (SH)'),
    ('a rule itself', '../rules/build.py holds the ground rules (a built-in channel\'s are in ../rules/own_rules.py); run it (it writes rules.json and the .md files), then copy rules.json here'),
    ('the script\'s state, what is saved with it', 'app-state.js: S, SET, stateJSON, applyState, blankState'),
    ('the sample scripts (not in the app)', '../samples/sample.js, opened by ../samples/open_sample.py'),
    ('a shared component (tabs, working states, Discuss, check card) or asking Claude', 'app-ui.js (UIKIT); its CSS in app-components.css'),
    ('saving, opening a script, My scripts, routing between stages', 'app-scripts.js'),
    ('Start or Brief', 'app-start.js'),
    ('Structure or Outline', 'app-structure.js'),
    ('the measured checks the page runs, facts, the Shorts Script stage', 'app-shorts.js'),
    ('things to look at, To review, learning from new videos, the toast', 'app-videos.js'),
    ('Undo, the Final stage, platforms, the host handed to screen-final.js', 'app-undo-final.js'),
    ('Settings (sections, channels, transcripts, versions)', 'app-settings.js'),
    ('start-up, the hosts handed to learn.js and screen-write.js, settings kept between visits', 'app-boot.js'),
    ('a screen\'s markup', 'index.html'),
    ('the colours, type and fonts', 'app-base.css'),
]

def read(f): return (APP / f).read_text(encoding='utf-8')

def header(f):
    t = read(f)
    if f.endswith('.json'): return ''
    m = re.search(r'/\*\s*(.*?)(?:\*/|\n)', t)
    return re.sub(r'^Spine[^:]*:\s*', '', m.group(1)).strip() if m else ''

out = ['# Spine code map', '', 'Built by `tests/build_map.py` from each file\'s header; do not edit by hand. Tests: `tests/run.sh` (units.mjs, page.mjs).', '',
       '| # | File | Lines | Holds | Tests |', '|---|---|---|---|---|']
FILES = [x for x in FILES if x[0] != 'channel-own.js' or (APP / x[0]).exists()]
for i, (f, tests, own) in enumerate(FILES, 1):
    n = read(f).count('\n')
    out.append(f'| {i} | `{f}` | {n} | {own or header(f)} | {tests} |')
out += ['', 'Load order: in `<head>` app-base.css, app-screens.css, app-components.css, then the module stylesheets; at the end of `<body>` the modules (core.js to learn.js), then the app-* scripts in the order above, then the small showcase script (F for full screen).', '',
        '## How the app-* files share names', '',
        'Until b43 the page\'s code was one inline block (`{ ... }`), so its names were private to it. Since b44 it is split by area into the app-* files, loaded in order as plain (classic) scripts.',
        'Their top-level `const`, `let` and `function` names share the page\'s one global scope, so each file uses the others\' names as before, unchanged: no namespace, no rewrite.',
        'The cost is order: code that runs while a file loads (a host object, a first draw) may use only what earlier files, or the same file, declare. app-boot.js loads last and does the start-up.',
        'Functions in the old block were hoisted to its top, so two pieces moved with the split: the check card (checkCardHTML) into app-ui.js beside UIKIT, and SpineLearn.init into app-boot.js.',
        '`const`/`let` names are not properties of `window`, but any script on the page can reach them; the modules (core.js to learn.js) still talk to the page only through their host objects.', '',
        '## To change X, open Y', ''] + [f'- {x}: {y}' for x, y in CHANGE]
big = [f for f, *_ in FILES if f != 'rules.json' and read(f).count('\n') > 800]
if big: out += ['', '## Over 800 lines', ''] + [f'- `{f}`: split planned (see the clean-up backlog)' for f in big]
(APP / 'MAP.md').write_text('\n'.join(out) + '\n', encoding='utf-8', newline='\n')
print('wrote', APP / 'MAP.md')
