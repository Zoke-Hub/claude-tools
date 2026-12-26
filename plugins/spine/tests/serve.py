# Serves app/ for the tests: python3 tests/serve.py <port>. Like "python3 -m http.server", with room for many connections at once
# (the stock one queues five, and drops page files when two browsers load side by side).
import functools, http.server, os, sys
class Server(http.server.ThreadingHTTPServer):
    request_queue_size = 256
class Quiet(http.server.SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
APP = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'app')
Server(('127.0.0.1', int(sys.argv[1])), functools.partial(Quiet, directory=APP)).serve_forever()
