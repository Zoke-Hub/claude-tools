"""Spine's mechanical clean-up pass: candidates only, never findings (house cleanup-check, step 3).
Needs: python 3.9+. Gives: lists of unused CSS classes, names used once, timers and listeners, dated markers, console calls, long files.
Run: python3 tests/cleanup_pass.py   (from script-studio/)"""
import re, pathlib, collections
APP = pathlib.Path(__file__).resolve().parent.parent / 'app'
APPJS = ['app-state.js', 'app-ui.js', 'app-scripts.js', 'app-start.js', 'app-structure.js', 'app-shorts.js', 'app-videos.js', 'app-undo-final.js', 'app-settings.js', 'app-rules.js', 'app-train.js', 'app-boot.js']
FILES = ['index.html', 'core.js', 'measure.js', 'export.js', 'engine-long-base.js', 'engine-long.js', 'engine-shorts.js', 'screen-write-cards.js', 'screen-write.js', 'screen-final.js', 'learn-read.js', 'learn.js'] + APPJS + [
         'app-base.css', 'app-screens.css', 'app-components.css', 'screen-write.css', 'screen-final.css', 'learn.css']
if (APP / 'channel-own.js').exists(): FILES.insert(1, 'channel-own.js')
src = {f: (APP / f).read_text(encoding='utf-8') for f in FILES}
allt = '\n'.join(src.values())
code = '\n'.join(v for f, v in src.items() if not f.endswith('.css'))
css = '\n'.join(re.findall(r'<style>(.*?)</style>', src['index.html'], re.S)) + '\n'.join(v for f, v in src.items() if f.endswith('.css'))

print('== long files (over 800 lines, to split)')
for f, v in src.items():
    n = v.count('\n')
    if n > 800: print(f'  {f}: {n}')

print('== CSS classes no markup or script names')
classes = set(re.findall(r'\.([a-zA-Z][\w-]*)', re.sub(r'url\([^)]*\)|\d+\.\d+', '', css)))
for c in sorted(classes):
    if not re.search(r'(?<![\w.-])' + re.escape(c) + r'(?![\w-])', code): print('  .' + c)

print('== functions and consts named once in all the code')
names = re.findall(r'(?:function\s+|(?:const|let)\s+)([A-Za-z_$][\w$]*)', code)
cnt = collections.Counter(re.findall(r'[A-Za-z_$][\w$]*', code))
for n in sorted(set(names)):
    if cnt[n] == 1 and len(n) > 2: print('  ' + n)

print('== timers and listeners (set vs cleared)')
for f, v in src.items():
    si, ci = len(re.findall(r'setInterval\(', v)), len(re.findall(r'clearInterval\(', v))
    ae, re_ = len(re.findall(r'addEventListener\(', v)), len(re.findall(r'removeEventListener\(', v))
    if si or ae: print(f'  {f}: setInterval {si} / clearInterval {ci}; addEventListener {ae} / removeEventListener {re_}')

print('== dated markers and notes for later')
for f, v in src.items():
    for i, line in enumerate(v.split('\n'), 1):
        if re.search(r'\bTODO\b|\bFIXME\b|\bXXX\b|WIRING NOTE|not changed yet|for the later round|\(b\d\d\)|\bb\d\d\b(?! row)|2026-1\d-\d\d|temporary|for now', line):
            print(f'  {f}:{i}: {line.strip()[:150]}')

print('== console calls')
for f, v in src.items():
    for i, line in enumerate(v.split('\n'), 1):
        if re.search(r'console\.(log|debug|warn)', line): print(f'  {f}:{i}: {line.strip()[:120]}')
