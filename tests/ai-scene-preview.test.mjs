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

test('rotating a non-square extrusion or parametric surface does not rotate scene lighting',()=>{
 const profile=[[-.5,-.25],[.5,-.25],[.5,.25],[-.5,.25]];
 for(const geometry of ['extrusion','droplet']){
  const render=angle=>renderSceneFallback({...scene,objects:[{...scene.objects[0],geometry,profile,depth:.2,rotation:[0,0,angle]}]});
  const parse=svg=>{
   const gradient=svg.match(/<(?:linear|radial)Gradient [^>]+>/)[0];
   assert.match(gradient,/gradientUnits="userSpaceOnUse"/);
   const [,angle,x,y]=gradient.match(/gradientTransform="rotate\(([-.\d]+) ([-.\d]+) ([-.\d]+)\)"/).map(Number);
   const attr=name=>Number(gradient.match(new RegExp(' '+name+'="([-.\\d]+)"'))[1]);
   const dx=attr(geometry==='extrusion'?'x1':'cx')-x,dy=attr(geometry==='extrusion'?'y1':'cy')-y;
   const rotate=(vx,vy,degrees)=>{const a=degrees*Math.PI/180;return [vx*Math.cos(a)-vy*Math.sin(a),vx*Math.sin(a)+vy*Math.cos(a)];};
   const silhouette=Number(svg.match(/transform="translate\([^)]*\) rotate\(([-.\d]+)\)"/)[1]);
   return {angle,silhouette,vector:rotate(...rotate(dx,dy,angle),silhouette)};
  };
  const base=parse(render(0)),turned=parse(render(Math.PI/2)),opposite=parse(render(-Math.PI/2));
  assert.ok(Math.hypot(...base.vector)>1);
  for(const rotated of [turned,opposite]){
   assert.equal(rotated.angle,-rotated.silhouette);
   rotated.vector.forEach((v,i)=>assert.ok(Math.abs(v-base.vector[i])<.001,`${geometry} axis ${i}: light rotated`));
  }
 }
});
