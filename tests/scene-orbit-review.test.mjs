import test from 'node:test';
import assert from 'node:assert/strict';
import {assessOrbitPixels,auditSceneOrbit} from '../studio/scene-orbit-review.js';
const w=20,h=20;
const bg=new Uint8ClampedArray(w*h*4);
function rect(x,y,width,height,base=bg){const data=new Uint8ClampedArray(base);for(let r=y;r<y+height;r++)for(let c=x;c<x+width;c++)data[(r*w+c)*4]=200;return data;}
test('moving rendered silhouettes have visible coverage and change without claiming FPS or motion quality',()=>{
 const frames=[rect(4,4,8,8),rect(8,4,8,8),rect(8,8,8,8),rect(4,8,8,8)];
 const result=assessOrbitPixels(bg,frames,w,h);
 assert.equal(result.method,'sampled-webgl-angles');assert.equal(result.motionQualityVerified,false);
 assert.equal(result.issues.length,0);assert.deepEqual(result.metrics.map(x=>x.angle),[0,90,180,270]);assert.ok(result.metrics.every(x=>x.change>.05));
});
test('blank, tiny, clipped and nearly static frames are distinguished',()=>{
 assert.match(assessOrbitPixels(bg,[bg,bg,bg,bg],w,h).issues[0].message,/почти не различим/);
 assert.ok(assessOrbitPixels(bg,[rect(0,2,8,8),rect(4,4,8,8),rect(6,4,8,8),rect(4,6,8,8)],w,h).issues.some(i=>i.severity==='high'&&i.message.includes('границы')));
 const same=rect(5,5,8,8);assert.ok(assessOrbitPixels(bg,[same,same,same,same],w,h).issues.some(i=>i.message.includes('почти не различаются')));
 const tiny=rect(4,4,2,2);assert.ok(assessOrbitPixels(bg,[tiny,tiny,tiny,tiny],w,h).issues.some(i=>i.message.includes('малая')));
 assert.equal(assessOrbitPixels(bg,[bg],w,h),null);
});
test('invalid input and cancellation skip WebGL; unavailable runtime is not a successful audit',async()=>{
 let calls=0;
 const scene={background:'#000000',camera:[0,0,5],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#ffffff',roughness:.5,metalness:0}]};
 const runtime=async()=>{calls++;throw Error('no GPU');};
 assert.equal(await auditSceneOrbit({}, {runtime}),null);
 assert.equal(await auditSceneOrbit(scene,{runtime,active:()=>false}),null);
 assert.equal(calls,0);
 assert.equal(await auditSceneOrbit(scene,{runtime}),null);assert.equal(calls,1);
});
