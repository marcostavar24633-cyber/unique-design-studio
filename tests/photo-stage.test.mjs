import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/engine/index.js';

const project={architecture:'immersive',brand:'Studio',niche:'Фотограф',title:'Живые кадры',
 description:'Авторская фотосъёмка',contacts:{email:'studio@example.org'},
 gallery:Array.from({length:5},(_,i)=>({src:'https://example.org/'+i+'.webp',alt:'Кадр '+i}))};

test('standard immersive HTML includes a self-contained photo stage only with enough distinct sources',()=>{
 for(const surfaceDepth of ['spatial','cinematic']){
  const {html,audit}=generate({...project,surfaceDepth});
  assert.equal(audit.ok,true,JSON.stringify(audit.errors));
  assert.match(html,/photo-cube/);
  assert.match(html,/WebGLRenderer/);
  assert.match(html,/Three.js 0.180.0/);
  assert.doesNotMatch(html,/cdn.jsdelivr.net\/npm\/three/);
 }
 for(const change of [{niche:'Bistro'},{surfaceDepth:'off'},{surfaceDepth:'soft'},{architecture:'editorial'},
  {gallery:project.gallery.slice(0,3)},{gallery:Array(5).fill(project.gallery[0])}]){
  assert.doesNotMatch(generate({...project,...change}).html,/photo-cube|WebGLRenderer/);
 }
});
