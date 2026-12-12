import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, cpSync, rmSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('build emits release manifest without inventing a commit in source archives', () => {
  const root = mkdtempSync(join(tmpdir(), 'uds-release-'));
  try {
    mkdirSync(join(root, 'scripts'));
    cpSync(new URL('../scripts/build.mjs', import.meta.url), join(root, 'scripts/build.mjs'));
    for (const dir of ['studio', 'src', 'design-system']) mkdirSync(join(root, dir));
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs')]);
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'dist/release.json'), 'utf8')), { schema: 1, commit: null });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
