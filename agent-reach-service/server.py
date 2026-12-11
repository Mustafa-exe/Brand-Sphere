"""Authenticated anonymous public-content bridge. No cookies or private sessions."""
import hmac
import json
import os
import shutil
import subprocess
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlsplit

SLOTS = threading.BoundedSemaphore(2)
ALLOWED = {'instagram.com', 'www.instagram.com', 'facebook.com',
           'www.facebook.com', 'reddit.com', 'www.reddit.com'}


def public_url(value):
    if not isinstance(value, str) or len(value) > 2048:
        raise ValueError('Invalid URL')
    parsed = urlsplit(value)
    if (parsed.scheme != 'https' or parsed.hostname not in ALLOWED
            or parsed.username or parsed.password or parsed.port
            or parsed.query or parsed.fragment or '\\' in value
            or any(ord(char) < 33 for char in value)):
        raise ValueError('Unsupported public social URL')
    return value


def normalize(payload):
    if not isinstance(payload, dict) or not isinstance(payload.get('ok'), bool):
        raise ValueError('Invalid response')
    if not payload['ok']:
        code = (payload.get('error') or {}).get('code', 'UPSTREAM_BROKEN')
        allowed = {'NEED_SETUP', 'NEED_LOGIN', 'UPSTREAM_BROKEN', 'TIMEOUT',
                   'RATE_LIMITED', 'PLATFORM_BLOCKED', 'BUSY', 'NOT_FOUND', 'BAD_INPUT'}
        return {'ok': False, 'error': {'code': code if code in allowed else 'UPSTREAM_BROKEN'}}
    if not isinstance(payload.get('items'), list):
        raise ValueError('Missing content')
    items = []
    for item in payload['items'][:5]:
        if not isinstance(item, dict):
            continue
        try:
            url = public_url(item.get('url'))
        except ValueError:
            continue
        items.append({key: str(item.get(key) or '')[:limit] for key, limit in
                      [('title', 500), ('text', 12000), ('author', 200), ('published_at', 80)]}
                     | {'url': url})
    return {'ok': True, 'items': items, 'source': 'Agent Reach public content'}


class Handler(BaseHTTPRequestHandler):
    def setup(self):
        super().setup()
        self.connection.settimeout(15)

    def log_message(self, *_args):
        pass

    def reply(self, status, body):
        payload = json.dumps(body).encode()
        self.send_response(status)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        ready = bool(shutil.which('agent-reach') and os.environ.get('REACH_SERVICE_TOKEN'))
        if self.path == '/health':
            return self.reply(200 if ready else 503, {'ready': ready})
        self.reply(404, {'error': 'Unknown endpoint'})

    def do_POST(self):
        secret = os.environ.get('REACH_SERVICE_TOKEN', '')
        if not secret or not hmac.compare_digest(self.headers.get('Authorization', '').encode(), ('Bearer ' + secret).encode()):
            return self.reply(401, {'error': 'Unauthorized'})
        if self.path != '/read':
            return self.reply(404, {'error': 'Unknown endpoint'})
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 4096:
                raise ValueError('Invalid request size')
            body = json.loads(self.rfile.read(length))
            if not isinstance(body, dict):
                raise ValueError('Invalid request')
            url = public_url(body.get('url'))
        except (ValueError, TypeError):
            return self.reply(400, {'error': 'Invalid public social URL or request'})
        if not SLOTS.acquire(blocking=False):
            return self.reply(429, {'ok': False, 'error': {'code': 'BUSY'}})
        try:
            result = subprocess.run(['agent-reach', 'read', url, '--backend', 'public-web'],
                                    capture_output=True, text=True, encoding='utf-8', timeout=45, check=False)
            if len(result.stdout) > 2_000_000:
                raise ValueError('Response too large')
            payload = normalize(json.loads(result.stdout))
            return self.reply(200 if payload['ok'] else 502, payload)
        except subprocess.TimeoutExpired:
            return self.reply(504, {'ok': False, 'error': {'code': 'TIMEOUT'}})
        except (ValueError, OSError, AttributeError, TypeError):
            return self.reply(502, {'ok': False, 'error': {'code': 'UPSTREAM_BROKEN'}})
        finally:
            SLOTS.release()


if __name__ == '__main__':
    if len(os.environ.get('REACH_SERVICE_TOKEN', '')) < 32:
        raise SystemExit('REACH_SERVICE_TOKEN must contain at least 32 characters')
    ThreadingHTTPServer(('0.0.0.0', int(os.environ.get('PORT', '8080'))), Handler).serve_forever()
