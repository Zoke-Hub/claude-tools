# Spine code map

Built by `tests/build_map.py` from each file's header; do not edit by hand. Tests: `tests/run.sh` (units.mjs, page.mjs).

| # | File | Lines | Holds | Tests |
|---|---|---|---|---|
| 1 | `index.html` | 266 | The page's markup only: the icons, every screen's HTML, then the stylesheet links and the scripts in load order (since b44; the code is in the app-* files) | page A-H, R, K, Z |
| 2 | `core.js` | 147 | asks Claude, keeps scripts, hands over files. | units core; page A, H, W |
| 3 | `measure.js` | 402 | the measured checks (window.SpineMeasure). | units measure |
| 4 | `export.js` | 218 | window.SpineExport. Pure functions, no DOM, no fetch. | units export |
| 5 | `engine-long-base.js` | 271 | what the long-form engine's jobs share (window.SpineLongBase): text helpers, reading Claude's answer, the channel, voice and rules, and the work so far as prompt lines. | units engines |
| 6 | `engine-long.js` | 741 | the long-form writing engine (window.SpineLong). | units engines |
| 7 | `engine-shorts.js` | 542 | the Shorts writing engine (window.SpineShorts). | units engines |
| 8 | `screen-write-cards.js` | 135 | the check cards and the panel's list, for both forms, with the Write screen's unsaved state (window.SpineWriteCards). | page B, C; learn and Write |
| 9 | `screen-write.js` | 755 | the Write screen (long-form) and the checks for both forms (window.SpineWrite). | page B, C; learn and Write |
| 10 | `screen-final.js` | 582 | the Facts sheet, the Final screen and the export menu. window.SpineFinal. | page B, C (Final) |
| 11 | `learn-read.js` | 139 | reading what is given to learn from (window.SpineLearnRead): transcripts, retention curves and Studio exports, and the small text helpers. | learn and Write |
| 12 | `learn.js` | 724 | learn a channel's wording rules from its own data. window.SpineLearn. | page A (loads), K, W; learn and Write |
| 13 | `app-state.js` | 101 | the page's names and helpers ($, esc, ico), the theme, the open script's state (S, SET, captureState, applyState, blankState). | page A, B, C, G |
| 14 | `app-ui.js` | 365 | a part's text (paragraphs, marks, replacements), asking Claude (run, Stop, Try again) and the shared components C1 to C11 (UIKIT). | page B-F |
| 15 | `app-scripts.js` | 308 | rules for a call (rulesFor, groundFor, sharedFor, judgeOK), the language, saving, opening a script, My scripts, and the stages and routing (go). | page A, E, H |
| 16 | `app-start.js` | 273 | the input, angles and their Discuss, the job tabs (ASETS), the brief fields and research items. | page B, C |
| 17 | `app-structure.js` | 422 | the part cards (drag, add, rename), the structure Discuss, the outline points and their checks. | page B, F |
| 18 | `app-shorts.js` | 240 | the measured checks (measureLong, measureShort), facts, and the Shorts Script stage (hooks, lock-ins, text hooks, drawShorts). | page B, C, W |
| 19 | `app-videos.js` | 159 | things to look at (attention marks, To review), learning from new videos (posted link, day 7 and day 28 curves) and the toast. | page D |
| 20 | `app-undo-final.js` | 181 | the one Undo and its history menu, the Final stage, the platforms toggle, and the host handed to screen-final.js. | page B, C, F |
| 21 | `app-settings.js` | 222 | transcripts (language only), added channels (rename, link, remove), the Settings sections and versions. | page D, K |
| 22 | `app-rules.js` | 269 | loading rules.json, the Rules page by form and account, Make a ground rule (rewording, GD) and Share with (SH). | page E, R |
| 23 | `app-train.js` | 144 | files Spine should learn from. Each thing that can be trained (the ground rules and every channel's rules by form, and how a channel | page T, W |
| 24 | `app-boot.js` | 66 | settings kept between visits, then the start-up (the hosts handed to learn.js and screen-write.js, first draws, routing, saved settings and the script that was open). Loads last. | page A, H |
| 25 | `app-base.css` | 111 | the colour and type tokens, the interface fonts, hover text, the top bar and the shared classes. Loads first; every other stylesheet uses its tokens. | screenshots |
| 26 | `app-screens.css` | 443 | the Rules page, Home, Start, Brief, Structure, Outline and Write columns, Shorts, sheets, Settings, platforms, Final, Undo, attention marks, narrow windows and working states. | screenshots |
| 27 | `app-components.css` | 289 | motion tokens, the shared components C1 to C11 (UI_SPEC_2026-12-05 §1, §2), their use on Start, Brief, Structure and Outline, hit areas and reduced motion. | screenshots |
| 28 | `screen-write.css` | 139 | the Write screen and the checks panels (screen-write.js). Load after the page's app-*.css. | screenshots |
| 29 | `screen-final.css` | 114 | the Facts sheet, Final and the export menu (screen-final.js). Uses the app's tokens; motion per UI_SPEC_2026-12-05 §5. | screenshots |
| 30 | `learn.css` | 78 | Learn wording rules (learn.js), in a channel's settings card and in Rules, To review. Uses the app's tokens only. | screenshots |
| 31 | `rules.json` | 829 | The rule pack: a copy of ../rules/rules.json, which ../rules/build.py writes; never edited here | units rules |

Load order: in `<head>` app-base.css, app-screens.css, app-components.css, then the module stylesheets; at the end of `<body>` the modules (core.js to learn.js), then the app-* scripts in the order above, then the small showcase script (F for full screen).

## How the app-* files share names

Until b43 the page's code was one inline block (`{ ... }`), so its names were private to it. Since b44 it is split by area into the app-* files, loaded in order as plain (classic) scripts.
Their top-level `const`, `let` and `function` names share the page's one global scope, so each file uses the others' names as before, unchanged: no namespace, no rewrite.
The cost is order: code that runs while a file loads (a host object, a first draw) may use only what earlier files, or the same file, declare. app-boot.js loads last and does the start-up.
Functions in the old block were hoisted to its top, so two pieces moved with the split: the check card (checkCardHTML) into app-ui.js beside UIKIT, and SpineLearn.init into app-boot.js.
`const`/`let` names are not properties of `window`, but any script on the page can reach them; the modules (core.js to learn.js) still talk to the page only through their host objects.

## To change X, open Y

- a measured check (sentence runs, long sentences, stacked figures, two questions): measure.js
- what Claude is asked, or how its answer is shaped, for long-form: engine-long.js; the helpers its jobs share, voice and rules: engine-long-base.js
- the same for Shorts: engine-shorts.js
- the Write screen or the checks panel: screen-write.js (+ .css); the check cards and the list: screen-write-cards.js
- Facts, Final or the export menu: screen-final.js (+ .css); the document shape in export.js
- learning a channel's rules from its videos: learn.js (+ .css); reading transcripts and retention files: learn-read.js; the fetcher is ../tools/fetch_channel.py
- which rules a script gets (ground, channel, shared): app-scripts.js: rulesFor, groundFor, sharedFor, sharedTo, judgeOK
- training from files: the paths, the request, the pasted answer, approved rules: app-train.js: trainTargets, trainRequest, storeTrain, trainedFor (../TRAINING.md is the chat's side)
- the Rules page, Make a ground rule, Share with: app-rules.js: rulesPage, ruleListHTML, startGround (GD), sharePickHTML (SH)
- a rule itself: ../rules/build.py holds the ground rules (a built-in channel's are in ../rules/own_rules.py); run it (it writes rules.json and the .md files), then copy rules.json here
- the script's state, what is saved with it: app-state.js: S, SET, stateJSON, applyState, blankState
- the sample scripts (not in the app): ../samples/sample.js, opened by ../samples/open_sample.py
- a shared component (tabs, working states, Discuss, check card) or asking Claude: app-ui.js (UIKIT); its CSS in app-components.css
- saving, opening a script, My scripts, routing between stages: app-scripts.js
- Start or Brief: app-start.js
- Structure or Outline: app-structure.js
- the measured checks the page runs, facts, the Shorts Script stage: app-shorts.js
- things to look at, To review, learning from new videos, the toast: app-videos.js
- Undo, the Final stage, platforms, the host handed to screen-final.js: app-undo-final.js
- Settings (sections, channels, transcripts, versions): app-settings.js
- start-up, the hosts handed to learn.js and screen-write.js, settings kept between visits: app-boot.js
- a screen's markup: index.html
- the colours, type and fonts: app-base.css
