import test from 'node:test';
import assert from 'node:assert/strict';
import {transitionMesh} from '../src/engine/ai-transition-geometry.js';
for(const kind of ['bend','layers','relief','morph','landscape']){
 test(kind+' geometry is bounded and has seamless endpoints',()=>{
  const geometry={kind,amplitude:100,mobileAmplitude:50,frequency:6};
  for(const mobile of [false,true]){
   const m=transitionMesh(geometry,{mobile});
   const count=(m.columns+1)*(m.rows+1);
   assert.equal(m.vertices.length,count*3);
   assert.equal(m.indices.length,m.columns*m.rows*6);
   assert.ok(m.indices.every(i=>Number.isInteger(i)&&i>=0&&i<count));
   assert.ok(m.vertices.every(Number.isFinite));
   for(let j=0;j<=m.rows;j++)for(let i=0;i<=m.columns;i++){
    const z=m.vertices[(j*(m.columns+1)+i)*3+2];
    assert.ok(Math.abs(z)<=(mobile?0.5:1)+1e-10);
    if(j===0||j===m.rows)assert.ok(Math.abs(z)<1e-10);
   }
  }
  assert.equal(transitionMesh(geometry,{mobile:true}).indices.length,transitionMesh(geometry).indices.length/4);
 });
}
test('rejects invalid geometry',()=>{
 assert.equal(transitionMesh({kind:'unknown'}),null);
 assert.equal(transitionMesh({kind:'bend',amplitude:101,frequency:1}),null);
 assert.equal(transitionMesh({kind:'bend',amplitude:10,frequency:0}),null);
});
