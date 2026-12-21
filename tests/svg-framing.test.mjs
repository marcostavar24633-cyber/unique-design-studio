import test from 'node:test';
import assert from 'node:assert/strict';
import {generateDecorativeSvg,renderDecorativeSvg} from '../src/engine/ai-svg.js';
import {proposeSvgFraming} from '../src/engine/svg-framing.js';

const art={width:200,height:100,shapes:[
 {type:'rect',x:10,y:15,width:30,height:20,rx:4,fill:'#aabbcc',transform:{translate:[400,0],rotate:15,origin:[25,25]}},
 {type:'path',commands:[['M',55,25],['Q',70,10,85,25],['L',70,40],['Z']],fill:'#123456',transform:{translate:[400,0]}}
]};
test('AI off-canvas motif receives one common translation without another request',async()=>{
 const original=structuredClone(art);let calls=0;
 const got=await generateDecorativeSvg({}, {request:async()=>{calls++;return art;}});
 assert.equal(calls,1);assert.equal(got.source,'ai');
 assert.deepEqual(art,original);
 assert.notDeepEqual(got.scene,art);
 const delta=got.scene.shapes.map((s,i)=>s.transform.translate.map((n,j)=>n-art.shapes[i].transform.translate[j]));
 assert.deepEqual(delta[0],delta[1]);
 assert.deepEqual(got.scene.shapes.map(s=>({...s,transform:{...s.transform,translate:[400,0]}})),art.shapes);
 assert.equal(got.svg,renderDecorativeSvg(got.scene));
 assert.equal(proposeSvgFraming(got.scene),null);
});
test('keeps already partially visible, oversize, mask and scene-gradient art unchanged',async()=>{
 const fixtures=[
  {...art,shapes:[{...art.shapes[0],transform:{translate:[180,0]}}]},
  {...art,shapes:[{type:'rect',x:400,y:0,width:300,height:50,fill:'#123456'}]},
  {...art,masks:[{type:'rect',x:0,y:0,width:30,height:30}],shapes:[{...art.shapes[0],mask:0}]},
  {...art,gradients:[{type:'linear',space:'scene',stops:[{offset:0,color:'#123456'},{offset:1,color:'#abcdef'}]}],shapes:[{...art.shapes[0],fillGradient:0}]},
  {...art,shapes:[{...art.shapes[0],opacity:0}]}
 ];
 for(const s of fixtures){
  const got=await generateDecorativeSvg({}, {request:async()=>s});
  assert.equal(got.svg,renderDecorativeSvg(s));
  assert.deepEqual(got.scene,s);
 }
});
test('stroke-only horizontal path is recovered; shape gradient and scale preserved',async()=>{
 const s={width:200,height:100,gradients:[{type:'linear',stops:[{offset:0,color:'#123456'},{offset:1,color:'#abcdef'}]}],shapes:[{type:'line',x1:0,y1:30,x2:40,y2:30,stroke:'#123456',strokeWidth:3,transform:{translate:[-300,-300],scale:[2,1]}}]};
 const got=await generateDecorativeSvg({}, {request:async()=>s});
 assert.notDeepEqual(got.scene,s);
 assert.deepEqual(got.scene.gradients,s.gradients);
 assert.deepEqual(got.scene.shapes[0].transform.scale,[2,1]);
 assert.equal(proposeSvgFraming(got.scene),null);
});
test('strict validation precedes recovery; raw export never alters manual geometry',async()=>{
 const invalid={...art,shapes:[{...art.shapes[0],fill:'url(https://example.test/x)'}]};
 assert.equal((await generateDecorativeSvg({}, {request:async()=>invalid})).source,'unavailable');
 assert.match(renderDecorativeSvg(art),/translate\(400 0\)/);
});
