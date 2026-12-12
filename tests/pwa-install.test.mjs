import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { makeIcon } from '../scripts/pwa-icons.mjs';
const read = path => readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('PWA manifest is scoped to studio and references generated icons',()=>{
 const manifest=JSON.parse(read('studio/manifest.webmanifest'));
 assert.equal(manifest.scope,'./');assert.equal(manifest.start_url,'./');assert.equal(manifest.display,'standalone');
 for(const size of [192,512])assert.ok(manifest.icons.some(i=>i.src===`pwa-${size}.png`&&i.sizes===`${size}x${size}`));
 assert.match(read('studio/index.html'),/rel="manifest" href="manifest.webmanifest"/);
 assert.match(read('studio/index.html'),/rel="apple-touch-icon" href="pwa-180.png"/);
 assert.match(read('scripts/build.mjs'),/writePwaIcons\(dist/);
});
test('generated PNG icons have correct signature and dimensions',()=>{
 for(const size of [180,192,512]){
  const png=makeIcon(size);assert.equal(png.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16),size);assert.equal(png.readUInt32BE(20),size);
 }
});
