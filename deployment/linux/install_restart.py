"""Build with --build OUTPUT.pyz, then run as root on the application VPS."""
import argparse
import base64
import hashlib
import hmac
import http.client
import os
from pathlib import Path
import secrets
import socket
import subprocess
import sys
import tempfile
import time
import zipfile

QUEUES = ('pk-system-web-restart', 'pk-system-sql-restart')
WINDOWS = ('Install-SqlRestart.cmd', 'Install-SqlRestart.ps1', 'Restart-SqlExpress.ps1')
CONFIG = Path('/etc/pk-system/restart')
OPERATOR = b'english\n'
RUNTIME = Path('/usr/local/lib/pk-deploy/restart')
WIN_ZIP = Path('/root/PK-Reset-Windows.zip')


def build(output):
    source = Path(__file__).resolve().parent
    with zipfile.ZipFile(output, 'w', zipfile.ZIP_DEFLATED) as bundle:
        bundle.writestr('__main__.py', Path(__file__).read_text(encoding='utf-8'))
        for file in ('pk_deploy.py', 'render_frontend.py'):
            bundle.writestr(file, (source / file).read_text(encoding='utf-8'))
        for name in QUEUES:
            for suffix in ('.path', '.service'):
                file = name + suffix
                text = (source / file).read_text(encoding='utf-8')
                # Keep the automatic deployment helper and timers unchanged.
                bundle.writestr(file, text.replace('/usr/local/lib/pk-deploy/pk_deploy.py', (RUNTIME / 'pk_deploy.py').as_posix()))
        for file in WINDOWS:
            text = (source.parent / 'windows-server-2012-r2' / file).read_text(encoding='ascii')
            bundle.writestr(file, text.replace('\n', '\r\n'))


def put(path, data, mode=0o644, gid=0):
    if path.is_symlink():
        raise RuntimeError('Unexpected link: ' + str(path))
    with tempfile.NamedTemporaryFile(dir=path.parent, delete=False) as temp:
        temp.write(data)
        os.fchown(temp.fileno(), 0, gid)
        os.fchmod(temp.fileno(), mode)
    os.replace(temp.name, path)


def check_connection(key):
    message = str(int(time.time() * 1000)) + ':' + secrets.token_hex(16) + ':check'

    def sign(data):
        return base64.b64encode(hmac.new(key, data.encode('ascii'), hashlib.sha256).digest()).decode('ascii')

    conn = http.client.HTTPConnection('127.0.0.1', 8085, timeout=8)
    try:
        conn.request('POST', '/service/public/system/sql-restart/poll', headers={
            'X-PK-Poll': message, 'X-PK-Mac': sign('poll:' + message)})
        response = conn.getresponse()
        expected = 'idle:' + sign('reply:' + message + ':idle')
        if response.status != 200 or not hmac.compare_digest(response.read(128), expected.encode('ascii')):
            raise RuntimeError('Bridge check failed (HTTP %s). Check that the new backend is live.' % response.status)
    finally:
        conn.close()


def windows_bundle(package, key):
    import io
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as archive:
        for file in WINDOWS:
            archive.writestr(file, package.read(file))
        archive.writestr('sql.key', key)
    return buf.getvalue()


def install(args):
    import pwd
    if os.geteuid() != 0 or socket.gethostname() != '163-44-193-27':
        raise RuntimeError('Run as root on the intended Ubuntu application VPS.')
    os.umask(0o077)
    units = [name + '.path' for name in QUEUES]
    user = subprocess.check_output(['systemctl', 'show', '-p', 'User', '--value', 'pk-system.service'], text=True).strip()
    account = pwd.getpwnam(user)
    if not account.pw_uid or not account.pw_gid:
        raise RuntimeError('Expected a non-root application service.')
    key_path = CONFIG / 'sql.key'
    operator = CONFIG / 'operator'
    if any(p.is_symlink() for p in (CONFIG, key_path, operator, RUNTIME)):
        raise RuntimeError('Unexpected link in configuration.')
    if args.disable:
        if operator.exists():
            put(operator, b'', 0o640, account.pw_gid)
        subprocess.run(['systemctl', 'disable', '--now'] + units, check=True)
        print('Buttons disabled. Java and SQL left running.')
        return
    subprocess.run(['systemctl', 'is-active', '--quiet', 'pk-system.service'], check=True)
    if args.check:
        if operator.read_bytes() != OPERATOR:
            raise RuntimeError('Operator is not configured for english.')
        check_connection(key_path.read_bytes())
        for unit in units:
            subprocess.run(['systemctl', 'is-active', unit], check=True)
        print('OK - english, both systemd paths and the application bridge. Check Windows task separately.')
        return
    if not Path('/etc/pk-deploy/settings.json').is_file():
        raise RuntimeError('Missing existing deployment runtime.')
    if operator.exists() and operator.read_bytes().strip() not in (b'', OPERATOR.strip()):
        raise RuntimeError('Another operator is already configured.')
    for name in QUEUES:
        queue = Path('/run') / name
        if queue.is_symlink() or (queue.exists() and any(queue.iterdir())):
            raise RuntimeError('Inspect existing queue before enabling: ' + str(queue))
        if subprocess.run(['systemctl', 'is-active', '--quiet', name + '.service']).returncode == 0:
            raise RuntimeError('Existing restart in progress.')
    with zipfile.ZipFile(sys.argv[0]) as package:
        CONFIG.mkdir(mode=0o750, exist_ok=True)
        os.chown(CONFIG, 0, account.pw_gid)
        CONFIG.chmod(0o750)
        key = key_path.read_bytes() if key_path.exists() else secrets.token_bytes(32)
        if len(key) != 32:
            raise RuntimeError('Unexpected existing key length.')
        put(key_path, key, 0o640, account.pw_gid)
        check_connection(key)
        RUNTIME.mkdir(mode=0o700, exist_ok=True)
        for file in ('pk_deploy.py', 'render_frontend.py'):
            put(RUNTIME / file, package.read(file))
        files = []
        for name in QUEUES:
            for suffix in ('.path', '.service'):
                file = name + suffix
                target = Path('/etc/systemd/system') / file
                data = package.read(file)
                if target.exists() and target.read_bytes() != data:
                    backup = target.with_suffix(target.suffix + '.before-pk-reset')
                    if not backup.exists():
                        put(backup, target.read_bytes(), 0o600)
                put(target, data)
                files.append(str(target))
        subprocess.run(['systemd-analyze', 'verify'] + files, check=True)
        for name in QUEUES:
            tmpfiles = Path('/etc/tmpfiles.d') / (name + '.conf')
            put(tmpfiles, ('d /run/%s 0700 %d %d -\n' % (name, account.pw_uid, account.pw_gid)).encode('ascii'))
            subprocess.run(['systemd-tmpfiles', '--create', str(tmpfiles)], check=True)
            subprocess.run(['runuser', '-u', user, '--', 'test', '-w', '/run/' + name], check=True)
        subprocess.run(['systemctl', 'daemon-reload'], check=True)
        subprocess.run(['systemctl', 'enable', '--now'] + units, check=True)
        for unit in units:
            subprocess.run(['systemctl', 'is-active', '--quiet', unit], check=True)
        put(WIN_ZIP, windows_bundle(package, key), 0o600)
        put(operator, OPERATOR, 0o640, account.pw_gid)
    print('OK - Reset server enabled for english. No service restarted.')
    print('Transfer /root/PK-Reset-Windows.zip privately to the SQL VPS and run Install-SqlRestart.cmd as administrator.')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument('--build', type=Path)
    group.add_argument('--check', action='store_true')
    group.add_argument('--disable', action='store_true')
    options = parser.parse_args()
    if options.build:
        build(options.build)
    else:
        install(options)
