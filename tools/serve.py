#!/usr/bin/env python3
"""
The Vet Rounds' local web server.

Serves the game folder exactly like `python3 -m http.server`, and adds two
extra routes so the game can write to disk instead of leaving everything in
the browser:

    POST /api/corrections   ->  data/corrections.json
    POST /api/cpd           ->  data/cpd-sessions.json

Those two files are the only things this server will write, and it only
listens on 127.0.0.1, so nothing off this machine can reach it.

Usage:
    python3 tools/serve.py [port]        # default 4173
"""

import http.server
import json
import os
import socketserver
import sys
import tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

# The whole write allowlist: a POST path this server will accept, the file it
# lands in, and what to print when it does. Anything not in here is a 404,
# which is what keeps a local server that writes files a safe thing to run.
ROUTES = {
    '/api/corrections': (os.path.join(ROOT, 'data', 'corrections.json'),
                         lambda d: f'✎  {len(d)} correction(s) saved to data/corrections.json'),
    '/api/cpd':         (os.path.join(ROOT, 'data', 'cpd-sessions.json'),
                         lambda d: f'📋  {len(d.get("sessions", {}))} CPD session(s) saved to data/cpd-sessions.json'),
}

MAX_BODY = 8 * 1024 * 1024      # a correction is a few hundred bytes; a year of
                                # records with reflections is a few hundred KB


def write_atomically(target, data):
    """Write, then swap into place — a crash mid-save can't leave a half file."""
    folder = os.path.dirname(target)
    os.makedirs(folder, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=folder, prefix='.saving-', suffix='.tmp')
    try:
        with os.fdopen(fd, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False, indent=1)
            f.write('\n')
        os.chmod(tmp, 0o644)    # mkstemp makes it 0600; match the other data files
        os.replace(tmp, target)
    except BaseException:
        try:
            os.unlink(tmp)
        except OSError:
            pass
        raise


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def do_POST(self):
        route = ROUTES.get(self.path.split('?')[0].rstrip('/'))
        if route is None:
            self.send_error(404, 'Nothing accepts a POST here')
            return
        target, announce = route

        try:
            length = int(self.headers.get('Content-Length', 0))
        except ValueError:
            length = 0
        if length <= 0 or length > MAX_BODY:
            self.reply(413, {'ok': False, 'error': 'missing or oversized body'})
            return

        try:
            data = json.loads(self.rfile.read(length).decode('utf-8'))
        except (UnicodeDecodeError, ValueError) as e:
            self.reply(400, {'ok': False, 'error': f'not valid JSON: {e}'})
            return
        if not isinstance(data, dict):
            self.reply(400, {'ok': False, 'error': 'expected a JSON object'})
            return

        try:
            write_atomically(target, data)
        except OSError as e:
            self.reply(500, {'ok': False, 'error': str(e)})
            return

        self.reply(200, {'ok': True, 'count': len(data)})
        print(f'  {announce(data)}', flush=True)

    def end_headers(self):
        # The bank and the corrections file both change while the game is open.
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def reply(self, code, payload):
        body = json.dumps(payload).encode('utf-8')
        self.send_response(code)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def log_message(self, *args):
        pass        # a line per request buries the one message worth reading


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


def main():
    port = 4173
    if len(sys.argv) > 1:
        try:
            port = int(sys.argv[1])
        except ValueError:
            sys.exit(f'Not a port number: {sys.argv[1]}')

    with Server(('127.0.0.1', port), Handler) as httpd:
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == '__main__':
    main()
