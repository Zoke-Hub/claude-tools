#!/usr/bin/env python3
"""Opens the Spine sample in the newest Spine. Only when it is asked for in the chat; the app itself holds no sample.

    python3 open_sample.py                    # serves it at http://127.0.0.1:8786/ until stopped (Windows: py -3 open_sample.py)
    python3 open_sample.py --build <folder>   # writes a copy of the newest app with the sample in it, to publish as its own page

It reads the app folder (app) as it is now and lays the sample over it, so the sample is never out of date. The app's files are never changed.
"""
import argparse, functools, http.server, pathlib, shutil
HERE = pathlib.Path(__file__).resolve().parent
APP = HERE.parent / 'app'
MARK, TAG = '<script src="app-boot.js"></script>', '<script src="sample/sample.js"></script>\n'


def page():
    html = (APP / 'index.html').read_text(encoding='utf-8')
    if html.count(MARK) != 1: raise SystemExit('index.html changed: "%s" should be in it once. Update MARK in open_sample.py.' % MARK)
    return html.replace(MARK, TAG + MARK)


class Handler(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def end_headers(self): self.send_header('Cache-Control', 'no-store'); super().end_headers()
    def translate_path(self, path):
        clean = path.split('?')[0].split('#')[0]
        if clean.startswith('/sample/'): return str(HERE / pathlib.PurePosixPath(clean).name)
        return super().translate_path(path)
    def do_GET(self):
        if self.path.split('?')[0] not in ('/', '/index.html'): return super().do_GET()
        body = page().encode('utf-8')
        self.send_response(200); self.send_header('Content-Type', 'text/html; charset=utf-8'); self.send_header('Content-Length', str(len(body))); self.end_headers(); self.wfile.write(body)


class Server(http.server.ThreadingHTTPServer): request_queue_size = 256


def build(folder):
    out = pathlib.Path(folder).expanduser()
    if out.exists(): raise SystemExit('%s is already there: give a new folder' % out)
    shutil.copytree(APP, out, ignore=shutil.ignore_patterns('*_b[0-9]*', 'checks', 'MAP*.md', 'README.md', '.DS_Store'))
    (out / 'sample').mkdir()
    for f in HERE.iterdir():
        if f.suffix in ('.js', '.json'): shutil.copy2(f, out / 'sample' / f.name)
    (out / 'index.html').write_text(page(), encoding='utf-8'); print('built', out)


if __name__ == '__main__':
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--port', type=int, default=8786); ap.add_argument('--build', metavar='FOLDER')
    a = ap.parse_args()
    if a.build: build(a.build)
    else:
        page(); print('http://127.0.0.1:%d/' % a.port, flush=True)
        Server(('127.0.0.1', a.port), functools.partial(Handler, directory=str(APP))).serve_forever()
