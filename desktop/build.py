"""Packages the desktop app into one executable with PyInstaller: desktop/dist/Cherrion(.exe).

Run `npm run desktop:package` (it builds the front end into dist-desktop/ first).
"""
from __future__ import annotations

import json
import os
import re
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parent
WEB = ROOT / 'dist-desktop'
# The web app's 🍒 favicon as a Windows icon (16–256 px).
ICON = HERE / 'assets' / 'cherrion.ico'
# Semantic version, optionally with build metadata after "+" (1.4.0, 1.4.0+41160df).
VERSION_RE = re.compile(r'^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$')


def _git(*args: str) -> str:
    try:
        done = subprocess.run(['git', *args], cwd=ROOT, capture_output=True, text=True, timeout=15, check=True)
    except (OSError, subprocess.SubprocessError):
        return ''
    return done.stdout.strip()


def build_version() -> str:
    """The version stamped into the exe and shown in the app (start screen, Settings).

    CI passes CHERRION_VERSION: the tag's version for a release (1.4.0), or the version plus the commit
    for any other build (1.4.0+41160df). A local build is package.json's version plus the commit it was
    built from (".modified" when tracked files have uncommitted changes), so it never looks like a release.
    """
    version = os.environ.get('CHERRION_VERSION', '').strip()
    if not version:
        version = json.loads((ROOT / 'package.json').read_text('utf-8'))['version']
        commit = _git('rev-parse', '--short=7', 'HEAD')
        if commit and _git('status', '--porcelain', '--untracked-files=no'):
            commit += '.modified'
        version = f'{version}+{commit or "local"}'
    if not VERSION_RE.match(version):
        sys.exit(f'Not a version: {version!r} (expected e.g. 1.4.0 or 1.4.0+41160df).')
    return version


def main() -> None:
    import PyInstaller.__main__

    if not (WEB / 'index.html').is_file():
        sys.exit('dist-desktop/ is missing: run `npm run build:desktop` first.')
    version = build_version()
    (HERE / 'cherrion_desktop' / '_version.py').write_text(f'__version__ = {version!r}\n', 'utf-8')
    PyInstaller.__main__.run([
        str(HERE / 'main.py'),
        '--name', 'Cherrion',
        '--onefile',
        '--windowed',
        '--noconfirm',
        '--clean',
        '--paths', str(HERE),
        '--icon', str(ICON),
        '--add-data', f'{WEB}{os.pathsep}web',
        '--add-data', f'{ICON}{os.pathsep}.',
        '--distpath', str(HERE / 'dist'),
        '--workpath', str(HERE / 'build'),
        '--specpath', str(HERE / 'build'),
    ])
    exe = HERE / 'dist' / ('Cherrion.exe' if os.name == 'nt' else 'Cherrion')
    print(f'\nBuilt {exe} ({exe.stat().st_size / 1e6:.1f} MB), version {version}')


if __name__ == '__main__':
    main()
