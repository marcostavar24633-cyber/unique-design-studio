import test from 'node:test';
import assert from 'node:assert/strict';
import {spatialMeshScene,exportSpatialMeshProject} from '../src/engine/ai-spatial-mesh.js';
import {validateScene} from '../src/engine/ai-scene.js';
import {importSceneProject} from '../src/engine/ai-scene-project.js';
import {validateSpatialContour} from '../src/engine/ai-spatial-contour.js';
import {validateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';

const contour=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
const style={type:'surface',contour,depth:9,gloss:75};
const bounds=(profile,index)=>{const axis=profile.map(p=>p[index]);return Math.max(...axis)-Math.min(...axis);};

test('creates actual scene extrusion, centered by bounding box and mirrored to 3D y-up',()=>{
 const scene=spatialMeshScene(style,{aspect:2,color:'#345678',role:'action'});
 assert.equal(validateScene(scene).valid,true);
 const [o]=scene.objects;
 assert.equal(o.geometry,'extrusion');assert.equal(o.depth,.225);assert.equal(o.color,'#345678');
 assert.equal(o.profile.length,contour.length);assert.equal(bounds(o.profile,0),1);assert.equal(bounds(o.profile,1),.5);
 const canonical=validateSpatialContour(contour);
 for(let i=0;i<canonical.length;i++){
  assert.equal(o.profile[i][0],(canonical[i][0]-50)/100);
  assert.equal(o.profile[i][1],(50-canonical[i][1])/200);
 }
 assert.equal(o.roughness,.3);assert.equal(o.physical.clearcoat,.75);
 assert.deepEqual(spatialMeshScene({...style,contour:[...contour].reverse()},{aspect:2,color:'#345678',role:'action'}),scene);
});

test('bounds and ratio remain correct across portrait, square and landscape shapes',()=>{
 const asym=[[5,18],[18,3],[86,3],[95,14],[95,80],[80,97],[10,97],[5,90]];
 for(const c of [contour,asym])for(const aspect of [.25,.333333,.5,1,1.123456,2.2,4]){
  const scene=spatialMeshScene({...style,contour:c},{aspect});assert.ok(scene);
  const p=scene.objects[0].profile;
  const expected=bounds(c,0)*aspect/bounds(c,1);
  assert.ok(Math.abs(bounds(p,0)/bounds(p,1)-expected)<.00003);
  assert.equal(Math.max(bounds(p,0),bounds(p,1)),1);
  for(const i of [0,1])assert.ok(Math.abs(Math.max(...p.map(v=>v[i]))+Math.min(...p.map(v=>v[i])))<.000002);
 }
});

test('gloss and thickness are deterministic, safely bounded, and do not imply metallicity',()=>{
 const a=spatialMeshScene({...style,depth:1,gloss:0}).objects[0];
 const b=spatialMeshScene({...style,depth:12,gloss:100}).objects[0];
 assert.equal(a.depth,.025);assert.equal(b.depth,.3);
 assert.equal(a.roughness,.9);assert.equal(b.roughness,.1);
 assert.equal(a.physical.clearcoat,0);assert.equal(b.physical.clearcoat,1);
 assert.equal(a.metalness,0);assert.equal(b.metalness,0);
});

test('exports a versioned scene project with preserved contour, PBR values and no site copy',()=>{
 const file=exportSpatialMeshProject(style,{color:'#aceace',aspect:3});
 const restored=importSceneProject(file);
 assert.equal(restored.valid,true);assert.equal(restored.version,1);
 assert.deepEqual(restored.scene,spatialMeshScene(style,{color:'#aceace',aspect:3}));
 assert.equal(restored.name,'Spatial UI');assert.doesNotMatch(file,/<script|https?:|<svg/);
});

test('rejects flat surfaces, text extrusion, malformed geometry, color and aspect',()=>{
 for(const invalid of [null,{type:'surface',depth:5},{type:'extrusion',depth:5},
  {...style,depth:13},{...style,contour:[[0,0],[100,100],[0,100],[100,0]]}]){
  assert.equal(exportSpatialMeshProject(invalid),null);
 }
 for(const aspect of [NaN,Infinity,'2',0,.24,4.1,null])assert.equal(spatialMeshScene(style,{aspect}),null);
 for(const color of ['red','<svg>','#123',null])assert.equal(spatialMeshScene(style,{color}),null);
});


test('exported mesh project integrates with existing HTML and interactive scene rendering without replacing live links',()=>{
 const composition={sections:[{id:'morph',purpose:'Product',style:{background:'#153333',foreground:'#ffffff',spatial:style},elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1},
  {role:'action',contentKey:'cta',column:1,span:6,row:2,mobileOrder:2,style:{spatial:style}}
 ]}]};
 const checked=validateAiComposition(composition);assert.equal(checked.valid,true);
 const source=renderAiComposition(checked.composition,{title:'Unique product',cta:{label:'Details',href:'#ai-morph'}});
 const restored=importSceneProject(exportSpatialMeshProject(style,{color:'#153333',aspect:2}));
 assert.equal(restored.valid,true);
 for(const interactive of [false,true]){
  const enriched=renderEnrichment(source,checked.composition,{spatial:{source:'project',scene:restored.scene,placement:{sectionId:'morph'}}},{interactive});
  assert.deepEqual(enriched.warnings,[]);
  assert.match(enriched.html,/data-ai-spatial-contour="true"/);
  assert.match(enriched.html,/<a href="#ai-morph">Details<\/a>/);
  assert.match(enriched.html,/data-ai-spatial-section="morph"/);
  if(interactive){
   assert.match(enriched.html,/data-uds-player/);assert.match(enriched.html,/<svg[^>]*>.*<polygon/);assert.match(enriched.html,/"geometry":"extrusion"/);
  }else assert.match(enriched.html,/ai-scene-fallback/);
 }
});

 test('malformed export options fail safely without throwing',()=>{
 for(const options of [null,false,42,'invalid',[]]){
  assert.equal(spatialMeshScene(style,options),null);
  assert.equal(exportSpatialMeshProject(style,options),null);
 }
 assert.ok(spatialMeshScene(style));
 assert.ok(spatialMeshScene(style,{}));
});
