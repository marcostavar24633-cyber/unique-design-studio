import test from 'node:test';
import assert from 'node:assert/strict';
import {renderDecorativeSvg,generateDecorativeSvg} from '../src/engine/ai-svg.js';
const scene={width:200,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20,fill:'#123456'}]};
test('renders original declarative vector art',async()=>{
 const result=await generateDecorativeSvg({}, {request:async()=>scene});
 assert.equal(result.source,'ai');assert.match(result.svg,/<circle/);assert.match(result.svg,/aria-hidden="true"/);
});
test('rejects unsafe primitives and paints',()=>{
 for(const shape of [{type:'script'},{type:'constructor'},{...scene.shapes[0],fill:'url(https://example.com)'},{...scene.shapes[0],cx:'" onload="alert(1)'}])assert.throws(()=>renderDecorativeSvg({...scene,shapes:[shape]}));
});

test('supports safe curved paths',()=>{
 const shape={type:'path',commands:[['M',0,0],['Q',10,20,30,40],['Z']],fill:'#123456'};
 assert.match(renderDecorativeSvg({...scene,shapes:[shape]}),/d="M 0 0 Q 10 20 30 40 Z"/);
 assert.throws(()=>renderDecorativeSvg({...scene,shapes:[{...shape,commands:[['M',0,0],['L','bad',2]]}]}));
});

test('renders bounded polygon and polyline geometry without raw markup',()=>{
 for(const type of ['polygon','polyline']){
  const shape={type,points:[[0,0],[20,10],[5,30]],stroke:'#123456'};
  assert.match(renderDecorativeSvg({...scene,shapes:[shape]}),/points="0,0 20,10 5,30"/);
  for(const points of [[[0,0],['bad',1]],[[0,0],[Infinity,1]],Array.from({length:129},()=>[0,0])])assert.throws(()=>renderDecorativeSvg({...scene,shapes:[{...shape,points}]}));
 }
});
