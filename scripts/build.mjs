// Сборка статического сайта в dist/: только веб-студия и перенаправление корня.
import { cpSync, rmSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

import { writePwaIcons } from './pwa-icons.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const dist = root + 'dist/';
rmSync(dist, { recursive: true, force: true });
for (const dir of ['studio', 'src', 'design-system']) cpSync(root + dir, dist + dir, { recursive: true });
writePwaIcons(dist + 'studio/');
// A single published scene document carries its own stylesheet. A partial HTTP
// cache or failed CSS request must not leave the editor as unstyled controls.
// Keep the standalone CSS source as the only editable style definition.
const sceneHtmlPath = dist + 'studio/scene-editor.html';
const sceneHtml = readFileSync(sceneHtmlPath, 'utf8');
const sceneStyle = readFileSync(dist + 'studio/scene-editor.css', 'utf8');
const sceneStyleLink = '<link rel="stylesheet" href="scene-editor.css">';
if (!sceneHtml.includes(sceneStyleLink) || /<\/style/i.test(sceneStyle)) throw new Error('Invalid scene editor stylesheet source');
writeFileSync(sceneHtmlPath, sceneHtml.replace(sceneStyleLink, () => '<style id="scene-editor-style">'+sceneStyle+'</style>'));

const staticFiles = [];
function collectStatic(dir, prefix) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) collectStatic(dir + entry.name + '/', relative + '/');
    else if (/\.(?:js|mjs|css|html|svg|png|woff2|webmanifest)$/.test(entry.name) && entry.name !== 'sw.js') staticFiles.push(relative);
  }
}
for (const dir of ['studio','src','design-system']) collectStatic(dist + dir + '/', '../' + dir + '/');
staticFiles.sort();
const hash = createHash('sha256');
for (const path of staticFiles) { hash.update(path); hash.update(readFileSync(dist + 'studio/' + path)); }
const workerPath = dist + 'studio/sw.js';
const worker = readFileSync(workerPath,'utf8');
hash.update(worker);
const manifest = 'self.UDS_BUILD_ID = ' + JSON.stringify(hash.digest('hex').slice(0,24)) + '; self.UDS_STATIC_ASSETS = ' + JSON.stringify(staticFiles) + ';\n';
// An installed worker can reuse an old imported manifest from the HTTP cache.
// Inline the same manifest so each build changes the worker script itself.
const marker = "importScripts('./pwa-assets.js');";
if (!worker.includes(marker)) throw new Error('Missing PWA manifest marker');
writeFileSync(dist + 'studio/pwa-assets.js', manifest);
writeFileSync(workerPath, worker.replace(marker, () => manifest));
writeFileSync(dist + 'index.html', `<!doctype html>
<html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<meta http-equiv="refresh" content="0; url=studio/">
<title>Unique Design Studio</title></head><body>
<p>Переходим в студию. Если переход не начался, <a href="studio/">откройте Unique Design Studio</a>.</p>
</body></html>
`);
let commit = null;
try {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  if (/^[a-f0-9]{40}$/i.test(sha)) commit = sha;
} catch { /* Source archives may not include Git metadata. */ }
writeFileSync(dist + 'release.json', JSON.stringify({ schema: 1, commit }, null, 2) + '\n');
console.log('\nСобрано в dist/: студия; корень ведёт в студию. Примеры не публикуются.');
