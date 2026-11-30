"""Cherrion desktop: the encrypted note app with one local .cherrion file (SQLite), optionally synced."""
import sys as _sys


def _source_version() -> str:
    """Run from the source folder (not the packaged exe): package.json's version marked "+source", so a
    leftover _version.py from an earlier package build never makes it look like a release."""
    import json
    from pathlib import Path
    try:
        return json.loads((Path(__file__).resolve().parents[2] / 'package.json').read_text('utf-8'))['version'] + '+source'
    except (OSError, ValueError, KeyError, TypeError):
        return 'dev'


if getattr(_sys, 'frozen', False):
    try:
        from ._version import __version__  # written by desktop/build.py (see build_version there)
    except ImportError:
        __version__ = 'dev'
else:
    __version__ = _source_version()
