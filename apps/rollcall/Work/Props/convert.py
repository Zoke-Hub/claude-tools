#!/usr/bin/env python3
"""Turns a 3D file someone dropped in the chat into the .gltf RollCall keeps, with RollCall's own importer.
python3 convert.py <file.glb|gltf|obj|fbx|stl> <out.gltf>   (Windows: py -3 convert.py …) then open http://localhost:8774/ in the browser pane.
It prints the size and triangle count, saves the file and stops by itself (or after 10 minutes)."""
import http.server, json, pathlib, sys, threading
src, out = pathlib.Path(sys.argv[1]).resolve(), pathlib.Path(sys.argv[2]).resolve()
T = pathlib.Path(__file__).resolve().parents[2] / 'Trial'
PAGE = """<!doctype html><meta charset=utf-8><body>Converting…<script type=importmap>{"imports":{"three":"./vendor/three/three.module.js","three/addons/":"./vendor/three/jsm/"}}</script>
<script type=module>const n=%s;try{const {toGltf}=await import('./import3d.js');const b=await(await fetch('/__in')).blob();const r=await toGltf(new File([b],n));await fetch('/__out',{method:'POST',body:JSON.stringify(r)});document.body.textContent='Done: '+r.name+' '+r.dims.join(' x ')+' m, '+r.tris+' triangles'}catch(e){document.body.textContent='Failed: '+e.message;fetch('/__out',{method:'POST',body:JSON.stringify({error:e.message})})}</script>""" % json.dumps(src.name)
class H(http.server.SimpleHTTPRequestHandler):
    def __init__(s, *a): super().__init__(*a, directory=str(T))
    def log_message(s, *a): pass
    def send(s, b, t):
        s.send_response(200); s.send_header('Content-Type', t); s.send_header('Content-Length', str(len(b))); s.end_headers(); s.wfile.write(b)
    def do_GET(s):
        if s.path == '/': return s.send(PAGE.encode(), 'text/html')
        if s.path == '/__in': return s.send(src.read_bytes(), 'application/octet-stream')
        super().do_GET()
    def do_POST(s):
        r = json.loads(s.rfile.read(int(s.headers['Content-Length']))); s.send(b'ok', 'text/plain')
        if r.get('error'): print('Failed:', r['error'], flush=True)
        else: out.write_text(r['text'], encoding='utf-8', newline='\n'); print(json.dumps({k: r[k] for k in ('name', 'dims', 'tris')}), out, flush=True)
        threading.Thread(target=srv.shutdown).start()
srv = http.server.ThreadingHTTPServer(('127.0.0.1', 8774), H); threading.Timer(600, srv.shutdown).start(); print('open http://localhost:8774/', flush=True); srv.serve_forever(); import os; os._exit(0)
