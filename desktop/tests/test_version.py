import json
import os
import unittest
from pathlib import Path
from unittest import mock

import build
import cherrion_desktop

PACKAGE_VERSION = json.loads((Path(build.ROOT) / 'package.json').read_text('utf-8'))['version']


class BuildVersionTest(unittest.TestCase):
    def version(self, env: str | None, git: dict[str, str]) -> str:
        environ = {k: v for k, v in os.environ.items() if k != 'CHERRION_VERSION'}
        if env is not None:
            environ['CHERRION_VERSION'] = env
        with mock.patch.dict(os.environ, environ, clear=True), \
                mock.patch.object(build, '_git', side_effect=lambda *args: git.get(args[0], '')):
            return build.build_version()

    def test_ci_passes_the_version(self) -> None:
        self.assertEqual(self.version('1.4.0', {'rev-parse': 'abc1234'}), '1.4.0')
        self.assertEqual(self.version('1.4.0+41160df', {}), '1.4.0+41160df')

    def test_local_builds_carry_the_commit(self) -> None:
        self.assertEqual(self.version(None, {'rev-parse': '41160df'}), f'{PACKAGE_VERSION}+41160df')
        self.assertEqual(self.version(None, {'rev-parse': '41160df', 'status': ' M src/main.ts'}), f'{PACKAGE_VERSION}+41160df.modified')
        self.assertEqual(self.version('', {}), f'{PACKAGE_VERSION}+local')  # no git

    def test_refuses_what_is_not_a_version(self) -> None:
        for bad in ("1.4.0'; import os #", 'v1.4.0', '1.4', '1.4.0+a b'):
            with self.assertRaises(SystemExit, msg=bad):
                self.version(bad, {})


class SourceVersionTest(unittest.TestCase):
    def test_running_from_source_is_marked(self) -> None:
        self.assertEqual(cherrion_desktop._source_version(), f'{PACKAGE_VERSION}+source')


if __name__ == '__main__':
    unittest.main()
