"""Capture deployed source, excluding credentials, dependencies and operational data."""
import datetime
import hashlib
import io
import json
from pathlib import Path
import re
import tarfile
import sys

root = Path('/var/www/has-station')
destination = Path('/home/ubuntu/has-station-backups')
destination.mkdir(parents=True, exist_ok=True)
stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%S%fZ')
archive = destination / ('source-' + stamp + '.tar.gz')
blocked_dirs = {'node_modules', '.git', 'data', 'dist', 'private-migration', '__pycache__', '.aws', '.codex', '.agents'}
blocked_suffixes = {'.key', '.pem', '.p12', '.pfx', '.db', '.sqlite', '.sqlite3', '.log', '.gz', '.zip', '.csv', '.tsv', '.pyc'}
secrets = re.compile(rb'-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----|gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,}|AKIA[0-9A-Z]{16}|"private_key"\s*:')
files = []
for name in ['server', 'src', 'scripts', 'test', 'migration-runtime', 'docs']:
    directory = root / name
    if not directory.is_dir():
        continue
    for entry in directory.rglob('*'):
        relative = entry.relative_to(root)
        if any(part in blocked_dirs for part in relative.parts):
            continue
        if entry.is_symlink() or not entry.is_file():
            continue
        if any(parent.is_symlink() for parent in entry.parents if parent != root):
            continue
        lower = entry.name.lower()
        documentation_matrix = relative.as_posix() == 'docs/security-audit/CONTROL-MATRIX.csv'
        if (lower.startswith('.env') or entry.suffix.lower() in blocked_suffixes and not documentation_matrix
                or lower.endswith(('-wal', '-shm', '-journal'))
                or ('service-account' in lower and entry.suffix.lower() == '.json')
                or lower in {'credentials.json', 'firebase-users.json'}):
            continue
        files.append(entry)
for name in ['package.json', 'package-lock.json', '.gitignore', '.env.example', 'ecosystem.config.cjs', 'vite.portal.config.js']:
    if (root / name).is_file() and not (root / name).is_symlink():
        files.append(root / name)
files.extend(p for p in root.glob('*.md') if p.is_file() and not p.is_symlink())
manifest = {}
archive.touch(exist_ok=False)
archive.chmod(0o600)
try:
    with tarfile.open(archive, 'w:gz') as output:
        for source in sorted(set(files)):
            before = source.stat()
            content = source.read_bytes()
            after = source.stat()
            if (before.st_size, before.st_mtime_ns) != (after.st_size, after.st_mtime_ns):
                raise RuntimeError('Source changed during backup; retry: ' + str(source.relative_to(root)))
            if source.suffix.lower() in {'.js', '.mjs', '.cjs', '.json', '.py', '.ps1', '.txt', '.md', '.html'} and secrets.search(content):
                raise RuntimeError('Potential secret detected; review before backup: ' + str(source.relative_to(root)))
            relative = source.relative_to(root).as_posix()
            manifest[relative] = hashlib.sha256(content).hexdigest()
            info = tarfile.TarInfo(relative)
            info.size = len(content)
            info.mode = 0o644
            output.addfile(info, io.BytesIO(content))
        for source in files:
            if hashlib.sha256(source.read_bytes()).hexdigest() != manifest[source.relative_to(root).as_posix()]:
                raise RuntimeError('Source changed during backup; retry after deployment completes.')
        metadata = json.dumps({'capturedAtUTC': stamp, 'source': 'has-station.com deployed source', 'files': manifest}, indent=2).encode()
        info = tarfile.TarInfo('BACKUP-SNAPSHOT.json')
        info.size = len(metadata)
        info.mode = 0o644
        output.addfile(info, io.BytesIO(metadata))
except BaseException:
    archive.unlink(missing_ok=True)
    raise

# Every snapshot is also committed to GitHub, so the server keeps only a short
# local history: the newest 10, plus the newest snapshot of each of the last 30 days.
snapshots = sorted(destination.glob('source-*.tar.gz'), key=lambda p: p.name, reverse=True)
cutoff = (datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(days=30)).strftime('%Y%m%d')
keep, days = set(snapshots[:10]), set()
for snapshot in snapshots:
    day = snapshot.name[len('source-'):len('source-') + 8]
    if day >= cutoff and day not in days:
        days.add(day)
        keep.add(snapshot)
for snapshot in snapshots:
    if snapshot not in keep and snapshot != archive and re.fullmatch(r'source-\d{8}T\d+Z\.tar\.gz', snapshot.name):
        snapshot.unlink(missing_ok=True)
print(json.dumps({'archive': str(archive), 'timestamp': stamp, 'files': len(manifest)}))
