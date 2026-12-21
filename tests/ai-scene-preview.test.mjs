import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'sphere',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:0.4,metalness:0.2}]};
test('projects scene to safe static SVG',()=>{assert.match(renderSceneFallback(scene),/<circle cx="240" cy="160"/);assert.doesNotMatch(renderSceneFallback({...scene,camera:[0,5,0]}),/NaN|Infinity/);});
test('rejects invalid scene',()=>assert.throws(()=>renderSceneFallback({...scene,background:'<script>'})));


test('SVG scene shading follows lighting, camera and material without network or scripts',()=>{
 const render=(lighting,roughness=.4,metalness=.2,camera=[0,0,5])=>renderSceneFallback({...scene,camera,look:{lighting,exposure:1,bloom:0},objects:[{...scene.objects[0],roughness,metalness}]});
 const studio=render('studio'),warm=render('warm'),dramatic=render('dramatic');
 const stops=svg=>[...svg.matchAll(/stop-color="(#[0-9a-f]{6})"/g)].map(m=>m[1]);
 assert.match(studio,/<radialGradient id="uds-svg-[a-z0-9-]+"/);
 assert.equal(stops(studio).length,4);
 assert.notDeepEqual(stops(studio),stops(warm));
 assert.notDeepEqual(stops(studio),stops(dramatic));
 assert.notDeepEqual(stops(studio),stops(render('studio',.05,.95)));
 assert.notEqual(studio.match(/ cx="[0-9]+%" cy="[0-9]+%"/)[0],render('studio',.4,.2,[5,3,4]).match(/ cx="[0-9]+%" cy="[0-9]+%"/)[0]);
 const svg=renderSceneFallback({...scene,objects:[scene.objects[0],{...scene.objects[0],geometry:'torus',position:[1,0,0]}]});
 const ids=[...svg.matchAll(/Gradient id="([^"]+)"/g)].map(m=>m[1]);
 assert.equal(new Set(ids).size,2);
 for(const id of ids)assert.ok(svg.includes('url(#'+id+')'));
 assert.doesNotMatch(svg,/<script|<image|href=|url\(https?:|NaN|Infinity/);
 assert.equal(studio,render('studio'));
 const many=renderSceneFallback({...scene,objects:Array.from({length:24},()=>({...scene.objects[0]}))});
 assert.ok(many.length<22000,'SVG fallback remains bounded for the largest scene');
});
