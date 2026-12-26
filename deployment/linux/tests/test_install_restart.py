import base64
import hashlib
import hmac
import io
from pathlib import Path
import sys
import tempfile
import unittest
from unittest import mock
import zipfile

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import install_restart as setup


class InstallerTests(unittest.TestCase):
    def test_build_has_no_site_key_and_windows_gets_only_its_own_files(self):
        with tempfile.TemporaryDirectory() as folder:
            target = Path(folder) / 'test.pyz'
            setup.build(target)
            with zipfile.ZipFile(target) as package:
                self.assertNotIn('sql.key', package.namelist())
                for entry in package.namelist():
                    if entry.endswith('.py'):
                        compile(package.read(entry), entry, 'exec')
                    if entry.endswith('.service'):
                        self.assertIn(b'/usr/local/lib/pk-deploy/restart/pk_deploy.py', package.read(entry))
                with zipfile.ZipFile(io.BytesIO(setup.windows_bundle(package, b'x' * 32))) as windows:
                    self.assertEqual(set(windows.namelist()), set(setup.WINDOWS) | {'sql.key'})
                    self.assertEqual(windows.read('sql.key'), b'x' * 32)
                    self.assertIn(b'\r\n', windows.read('Install-SqlRestart.cmd'))

    def test_setup_probes_only_and_rejects_unverified_reply(self):
        key = b's' * 32
        with mock.patch.object(setup.http.client, 'HTTPConnection') as connection:
            client = connection.return_value
            reply = client.getresponse.return_value
            reply.status = 200

            def response(size):
                message = client.request.call_args.kwargs['headers']['X-PK-Poll']
                self.assertTrue(message.endswith(':check'))
                signature = hmac.new(key, ('reply:' + message + ':idle').encode(), hashlib.sha256)
                return b'idle:' + base64.b64encode(signature.digest())

            reply.read.side_effect = response
            setup.check_connection(key)
            reply.read.side_effect = None
            reply.read.return_value = b'idle:invalid'
            with self.assertRaises(RuntimeError):
                setup.check_connection(key)


if __name__ == '__main__':
    unittest.main()
