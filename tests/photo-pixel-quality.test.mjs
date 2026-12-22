import test from 'node:test';
import assert from 'node:assert/strict';
import {summarizePhotoPixels, sampleEmbeddedPhoto, photoPixelWarning, PHOTO_SAMPLE_SIZE} from '../studio/photo-pixel-quality.js';
const rgba = (...pixels)=>new Uint8ClampedArray(pixels.flat());
test('transparent asset is flagged, not assigned an invented dominant color',()=>{
 const evidence=summarizePhotoPixels(rgba([255,30,40,0],[0,255,255,1]));
 assert.deepEqual(evidence,{status:'transparent',visibleFraction:0,dominantColor:null,channelRange:0});
 assert.match(photoPixelWarning(evidence),/прозрачный/);
});
test('uniform visible photo is an advisory, even if it is dark',()=>{
 const evidence=summarizePhotoPixels(rgba([4,3,7,255],[5,4,8,255]));
 assert.equal(evidence.status,'uniform');
 assert.match(photoPixelWarning(evidence),/однородный/);
});
test('color summary reflects dominant pixels without treating a dark textured image as blank',()=>{
 const evidence=summarizePhotoPixels(rgba([12,10,9,255],[11,10,10,255],[100,80,40,255],[255,255,255,0]));
 assert.equal(evidence.status,'sampled');
 assert.equal(evidence.visibleFraction,.75);
 assert.equal(evidence.dominantColor,'#0c0a0a');
 assert.equal(photoPixelWarning(evidence),null);
});
test('only decoded inline raster sources are locally sampled at a bounded size',()=>{
 let called=0;
 const node={getAttribute:()=> 'https://example.com/image.jpg',naturalWidth:480,naturalHeight:360};
 const canvas={getContext:()=>({drawImage(){called++},getImageData(){return {data:rgba([1,1,1,255])}}})};
 const doc={createElement:()=>canvas};
 assert.equal(sampleEmbeddedPhoto(node,doc),null);
 assert.equal(sampleEmbeddedPhoto({...node,getAttribute:()=> 'data:image/svg+xml;base64,x'},doc),null);
 assert.equal(called,0);
 assert.equal(sampleEmbeddedPhoto({...node,getAttribute:()=> 'data:image/png;base64,x'},doc).status,'uniform');
 assert.equal(called,1);
 assert.equal(canvas.width,PHOTO_SAMPLE_SIZE);
 assert.equal(canvas.height,PHOTO_SAMPLE_SIZE);
 assert.equal(sampleEmbeddedPhoto({...node,getAttribute:()=> 'data:image/png;base64,x'},{createElement(){throw Error('blocked')}}),null);
});

test('responsive photo sampling follows currentSrc rather than the fallback src',()=>{
 const node={getAttribute:()=> 'data:image/png;base64,desktop',naturalWidth:480,naturalHeight:360};
 let called=0;
 const doc={createElement:()=>({getContext:()=>({drawImage(){called++},getImageData(){return {data:rgba([1,1,1,255])}}})})};
 assert.equal(sampleEmbeddedPhoto({...node,currentSrc:'https://example.test/remote.jpg'},doc),null);
 assert.equal(sampleEmbeddedPhoto({...node,currentSrc:'data:image/svg+xml;base64,x'},doc),null);
 assert.equal(called,0);
 assert.equal(sampleEmbeddedPhoto({...node,getAttribute:()=> 'https://example.test/desktop.jpg',currentSrc:'data:image/png;base64,mobile'},doc).status,'uniform');
 assert.equal(called,1);
});
