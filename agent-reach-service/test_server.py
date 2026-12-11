import http.client
import json
import os
import subprocess
import threading
import unittest
from unittest.mock import patch
from server import Handler, ThreadingHTTPServer, normalize, public_url


class BridgeTests(unittest.TestCase):
    def test_rejects_private_or_credential_urls(self):
        for url in ['http://facebook.com/test', 'https://localhost/',
                    'https://facebook.com.evil.test/', 'https://u:p@facebook.com/',
                    'https://facebook.com:443/', 'https://facebook.com/?token=secret',
                    'https://127.0.0.1/', None, [], 'https://facebook.com/\n']:
            with self.subTest(url=url), self.assertRaises(ValueError):
                public_url(url)

    def test_accepts_public_profile(self):
        self.assertEqual(public_url('https://www.instagram.com/devsinc.official/'),
                         'https://www.instagram.com/devsinc.official/')

    def test_strips_raw_credentials_and_unverified_metrics(self):
        result = normalize({'ok': True, 'raw': {'token': 'secret'}, 'items': [
            {'url': 'https://facebook.com/example', 'text': 'Public text', 'likes': 99}]})
        self.assertNotIn('raw', result)
        self.assertNotIn('likes', result['items'][0])

    def test_preserves_platform_stop_codes(self):
        for code in ['NEED_LOGIN', 'RATE_LIMITED', 'PLATFORM_BLOCKED', 'BUSY']:
            self.assertEqual(normalize({'ok': False, 'error': {'code': code}})['error']['code'], code)

    def test_rejects_bad_envelopes(self):
        for payload in [[], {}, {'ok': True, 'items': 'not a list'}]:
            with self.assertRaises(ValueError):
                normalize(payload)

    def test_http_auth_validation_timeout_and_success(self):
        with patch.dict(os.environ, {'REACH_SERVICE_TOKEN': 'x' * 32}):
            server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
            thread = threading.Thread(target=server.serve_forever, daemon=True)
            thread.start()
            def request(body, token='x' * 32):
                conn = http.client.HTTPConnection('127.0.0.1', server.server_port)
                conn.request('POST', '/read', json.dumps(body), {'Authorization': 'Bearer ' + token})
                response = conn.getresponse()
                result = response.status, json.loads(response.read())
                conn.close()
                return result
            try:
                with patch('server.subprocess.run') as run:
                    self.assertEqual(request({}, 'wrong')[0], 401)
                    self.assertEqual(request([])[0], 400)
                    self.assertEqual(request({'url': 'https://localhost'})[0], 400)
                    run.assert_not_called()
                    run.side_effect = subprocess.TimeoutExpired('agent-reach', 45)
                    self.assertEqual(request({'url': 'https://facebook.com/example'})[0], 504)
                    run.side_effect = None
                    run.return_value = subprocess.CompletedProcess([], 0, '{"ok":true,"items":[]}', '')
                    self.assertEqual(request({'url': 'https://facebook.com/example'})[0], 200)
                    self.assertEqual(run.call_args.args[0][-2:], ['--backend', 'public-web'])
            finally:
                server.shutdown()
                server.server_close()


if __name__ == '__main__':
    unittest.main()
