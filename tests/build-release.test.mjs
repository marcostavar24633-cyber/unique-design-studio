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
    for (const script of ['build.mjs','pwa-icons.mjs']) cpSync(new URL('../scripts/'+script, import.meta.url), join(root, 'scripts',script));
    for (const dir of ['studio', 'src', 'design-system']) mkdirSync(join(root, dir));
    for(const file of ['sw.js','scene-editor.html','scene-editor.css']) cpSync(new URL('../studio/'+file, import.meta.url), join(root,'studio',file));
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs')]);
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'dist/release.json'), 'utf8')), { schema: 1, commit: null });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('build records actual checked-out commit', () => {
  const root = mkdtempSync(join(tmpdir(), 'uds-release-git-'));
  try {
    mkdirSync(join(root, 'scripts'));
    for (const script of ['build.mjs','pwa-icons.mjs']) cpSync(new URL('../scripts/'+script, import.meta.url), join(root, 'scripts',script));
    for (const dir of ['studio', 'src', 'design-system']) mkdirSync(join(root, dir));
    for(const file of ['sw.js','scene-editor.html','scene-editor.css']) cpSync(new URL('../studio/'+file, import.meta.url), join(root,'studio',file));
    const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
    git('init');
    git('-c', 'user.name=Test', '-c', 'user.email=test@example.invalid', '-c', 'commit.gpgsign=false', 'commit', '--allow-empty', '-m', 'fixture');
    const commit = git('rev-parse', 'HEAD');
    execFileSync(process.execPath, [join(root, 'scripts/build.mjs')]);
    assert.deepEqual(JSON.parse(readFileSync(join(root, 'dist/release.json'), 'utf8')), { schema: 1, commit });
  } finally { rmSync(root, { recursive: true, force: true }); }
});
