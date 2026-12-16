import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeRadiance,previewEnvironment,maxHdrBytes} from '../src/engine/scene-hdri.js';

function panorama(width=64,height=width/2){
 const header=new TextEncoder().encode('#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n-Y '+height+' +X '+width+'\n');
 const row=[2,2,width>>8,width&255];
 for(const value of [255,64,0,129]){
  for(let n=width;n>0;n-=127)row.push(128+Math.min(n,127),value);
 }
 const bytes=new Uint8Array(header.length+row.length*height);
 bytes.set(header);
 for(let y=0;y<height;y++)bytes.set(row,header.length+row.length*y);
 return bytes.buffer;
}

test('HDR preserves linear values above 1 and limits compact previews',()=>{
 const image=decodeRadiance(panorama());
 assert.equal(image.width,64);
 assert.equal(image.data[0],2);
 assert.ok(Math.abs(image.data[1]-128/255)<1e-6);
 assert.equal(image.data[3],1);
 const compact=decodeRadiance(panorama(2048),{compact:true});
 assert.equal(compact.width,1024);
 assert.equal(compact.height,512);
 assert.equal(compact.data.at(-4),2);
});

test('rejects truncated, oversized, malformed or unsupported panoramas',()=>{
 const file=panorama();
 const broken=file.slice(0);
 new Uint8Array(broken)[broken.byteLength-2]=255;
 for(const invalid of [file.slice(0,-1),broken,panorama(64,31),panorama(2050),new ArrayBuffer(maxHdrBytes+1),null]){
  assert.equal(decodeRadiance(invalid),null);
 }
});

test('replacing a map releases previous GPU target and reset restores original',()=>{
 let releases=0,images=0,generators=0,fail=false;
 class DataTexture{dispose(){images++;}}
 class PMREMGenerator{
  fromEquirectangular(){if(fail)throw Error('GPU');return {texture:{},dispose(){releases++;}};}
  dispose(){generators++;}
 }
 const THREE={DataTexture,PMREMGenerator,DataUtils:{toHalfFloat:Math.round}};
 const scene={environment:'studio'};
 const preview=previewEnvironment(THREE,{capabilities:{maxTextureSize:2048}},scene);
 assert.ok(preview.set(panorama()));
 const first=scene.environment;
 assert.equal(preview.set(new ArrayBuffer(4)),false);
 assert.equal(scene.environment,first);
 assert.ok(preview.set(panorama()));
 const second=scene.environment;
 assert.notEqual(first,second);
 assert.equal(releases,1);
 fail=true;
 assert.equal(preview.set(panorama()),false);
 assert.equal(scene.environment,second);
 assert.equal(images,3);
 assert.equal(generators,3);
 preview.reset();preview.reset();
 assert.equal(scene.environment,'studio');
 assert.equal(releases,2);
});
