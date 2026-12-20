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

test('renders safe internal linear and radial gradients',()=>{
 const stops=[{offset:0,color:'#123456'},{offset:1,color:'#abcdef',opacity:.5}];
 for(const type of ['linear','radial']){
  const input={...scene,gradients:[{type,stops}],shapes:[{...scene.shapes[0],fillGradient:0}]};
  const svg=renderDecorativeSvg(input);
  assert.match(svg,new RegExp('<'+type+'Gradient'));
  assert.match(svg,/fill="url\(#uds-gradient-0\)"/);
  assert.throws(()=>renderDecorativeSvg({...input,shapes:[{...input.shapes[0],fillGradient:1}]}));
  assert.throws(()=>renderDecorativeSvg({...input,gradients:[{type,stops:[...stops].reverse()}]}));
  assert.throws(()=>renderDecorativeSvg({...input,gradients:[{type,stops:[stops[0],{offset:1,color:'url(https://example.com)'}]}]}));
 }
});

test('supports normalized gradient direction and focal point',()=>{
 const stops=[{offset:0,color:'#123456'},{offset:1,color:'#abcdef'}];
 const input={...scene,gradients:[{type:'linear',stops,x1:0,y1:0,x2:0,y2:1},{type:'radial',stops,cx:.4,cy:.6,r:.8,fx:.2,fy:.3}]};
 const svg=renderDecorativeSvg(input);
 assert.match(svg,/x1="0" y1="0" x2="0" y2="1"/);
 assert.match(svg,/cx="0.4" cy="0.6" r="0.8" fx="0.2" fy="0.3"/);
 for(const patch of [{r:0},{fx:Infinity},{cy:'bad'},{cx:2}])assert.throws(()=>renderDecorativeSvg({...input,gradients:[{...input.gradients[1],...patch}]}));
});

test('supports safe shape transforms and rejects injected or excessive values',()=>{
 const shape={...scene.shapes[0],transform:{translate:[10,-20],scale:[2,.5],rotate:45}};
 assert.match(renderDecorativeSvg({...scene,shapes:[shape]}),/transform="translate\(10 -20\) scale\(2 0.5\) rotate\(45\)"/);
 for(const transform of ['rotate(1)',{translate:[0,Infinity]},{scale:[0,1]},{rotate:'45" onload="bad'},{rotate:361}])assert.throws(()=>renderDecorativeSvg({...scene,shapes:[{...shape,transform}]}));
});

test('supports bounded stroke detail',()=>{
 const shape={...scene.shapes[0],stroke:'#123456',strokeLinecap:'round',strokeLinejoin:'bevel',strokeDasharray:[4,2]};
 const svg=renderDecorativeSvg({...scene,shapes:[shape]});
 assert.match(svg,/stroke-linecap="round" stroke-linejoin="bevel" stroke-dasharray="4 2"/);
 for(const patch of [{strokeLinecap:'bad'},{strokeLinejoin:'bad'},{strokeDasharray:[0,0]},{strokeDasharray:[Infinity]},{strokeDasharray:['bad']}])assert.throws(()=>renderDecorativeSvg({...scene,shapes:[{...shape,...patch}]}));
});

test('AI masks reuse local geometry and rotate around an explicit pivot',async()=>{
 const mask={type:'rect',x:10,y:15,width:40,height:30,transform:{rotate:45,origin:[30,30]}};
 const art={...scene,masks:[mask],shapes:[{...scene.shapes[0],mask:0}]};
 const result=await generateDecorativeSvg({}, {request:async()=>JSON.stringify(art)});
 assert.match(result.svg,/<mask id="uds-mask-0".*rotate\(45 30 30\).*fill="#ffffff".*<\/mask>/);
 assert.ok(result.svg.includes('mask="url(#uds-mask-0)"'));
 for(const ref of [-1,1,0.5,'0','https://example.org'])assert.throws(()=>renderDecorativeSvg({...art,shapes:[{...scene.shapes[0],mask:ref}]}));
 for(const masks of [[{type:'image'}],Array(17).fill(mask),[{...mask,transform:{rotate:1,origin:[0,'" onload="']}}],new Array(1)])assert.throws(()=>renderDecorativeSvg({...art,masks}));
});

test('scene-space gradient strokes also work on horizontal rules with zero bounding height',async()=>{
 const input={...scene,gradients:[{type:'linear',space:'scene',x1:0,x2:1,stops:[{offset:0,color:'#00ffaa'},{offset:1,color:'#aa00ff'}]}],
  shapes:[{type:'line',x1:0,y1:30,x2:200,y2:30,strokeGradient:0,strokeWidth:4,strokeDasharray:[8,4],strokeDashoffset:-2}]};
 let prompt;
 const {svg}=await generateDecorativeSvg({}, {request:async p=>{prompt=p;return input;}});
 assert.match(prompt,/strokeGradient/);
 assert.match(svg,/gradientUnits="userSpaceOnUse" x1="0%" x2="100%"/);
 assert.match(svg,/stroke="url\(#uds-gradient-0\)"/);
 assert.match(svg,/stroke-dashoffset="-2"/);
 for(const patch of [{strokeGradient:1},{strokeGradient:'0'},{strokeGradient:-1},{strokeDashoffset:Infinity},{strokeDashoffset:'2"'}]){
  assert.throws(()=>renderDecorativeSvg({...input,shapes:[{...input.shapes[0],...patch}]}));
 }
 assert.throws(()=>renderDecorativeSvg({...input,gradients:[{...input.gradients[0],space:'url'}]}));
});
