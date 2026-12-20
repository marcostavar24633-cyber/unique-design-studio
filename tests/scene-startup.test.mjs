import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,cpSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {execFileSync} from 'node:child_process';
const root=fileURLToPath(new URL('../',import.meta.url));
const read=path=>readFileSync(join(root,path),'utf8');

test('scene editor does not show editable controls or ready status before the module initializes',()=>{
 const html=read('studio/scene-editor.html');
 assert.match(html,/id="scene-workspace" inert/);
 assert.match(html,/id="save-status" role="status">Загрузка…/);
 assert.match(html,/await import\('\.\/scene-editor\.js'\)/);
 assert.match(html,/inert=false/);
 assert.match(html,/notice\.dataset\.state='error'/);
 assert.match(html,/retryURL\.searchParams\.set\('retry'/);
 assert.match(html,/<noscript>/);
 assert.doesNotMatch(html,/localStorage\.clear|caches\.delete|\.unregister\(|skipWaiting/);
});

test('production build embeds the complete editor CSS and includes the resulting document in the PWA shell',()=>{
 const tmp=mkdtempSync(join(tmpdir(),'uds-scene-build-'));
 try{
  for(const dir of ['studio','scripts','src','design-system'])mkdirSync(join(tmp,dir));
  for(const path of ['scripts/build.mjs','scripts/pwa-icons.mjs','studio/scene-editor.html','studio/scene-editor.css','studio/sw.js'])cpSync(join(root,path),join(tmp,path));
  execFileSync(process.execPath,[join(tmp,'scripts/build.mjs')],{cwd:tmp});
  const html=readFileSync(join(tmp,'dist/studio/scene-editor.html'),'utf8');
  const css=read('studio/scene-editor.css');
  assert.ok(html.includes('<style id="scene-editor-style">'+css+'</style>'));
  assert.doesNotMatch(html,/href="scene-editor\.css"/);
  assert.match(readFileSync(join(tmp,'dist/studio/pwa-assets.js'),'utf8'),/\.\.\/studio\/scene-editor\.html/);
 }finally{rmSync(tmp,{recursive:true,force:true});}
});
