import test from 'node:test';
import assert from 'node:assert/strict';
import {validateSpatialContour,spatialContourSvg,spatialContourImage,MAX_SPATIAL_CONTOURS} from '../src/engine/ai-spatial-contour.js';
import {validateSpatialStyle} from '../src/engine/ai-spatial-ui.js';
import {validateAiComposition,generateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {editAiComposition} from '../src/engine/ai-composition-edit.js';
import {contrast} from '../src/engine/color.js';

const shape=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
const shape2=[[0,10],[28,0],[100,0],[100,60],[76,100],[0,100]];
const profile={type:'surface',contour:shape,depth:8,lightAngle:135,gloss:64,radius:12};
const palette={background:'#152333',foreground:'#ffffff'};
const fixture=()=>({sections:[{id:'morph',purpose:'Product',style:{...palette,spatial:profile},elements:[
 {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1},
 {role:'action',contentKey:'cta',column:1,span:7,row:2,mobileOrder:2,style:{spatial:{...profile,contour:shape2}}},
 {role:'text',contentKey:'body',column:8,span:5,row:2,mobileOrder:3,style:{spatial:{type:'surface',depth:3}}}
]}]});
const content={title:'Custom <shape>',cta:{label:'Details',href:'#morph'},body:'Readable text'};

test('safe convex contour is canonical across rotation, orientation and serialization',()=>{
 const checked=validateSpatialContour(shape);
 assert.equal(checked.length,8);
 assert.deepEqual(validateSpatialContour([...shape.slice(3),...shape.slice(0,3)]),checked);
 assert.deepEqual(validateSpatialContour([...shape].reverse()),checked);
 assert.notEqual(checked,shape);
 assert.notEqual(checked[0],shape[0]);
 assert.equal(validateSpatialContour(shape2).length,6);
});

test('rejects deceptive, concave, tiny, self-crossing, repeated and out-of-bounds vertices',()=>{
 for(const bad of [
  null,[],{points:shape},'[[0,0]]',
  [[0,0],[100,100],[100,0],[0,100]],
  [[0,0],[100,0],[45,45],[100,100],[0,100]],
  [[0,0],[100,0],[100,0],[0,100]],
  [[0,0],[100,0],[100,100],[0,100],[0,60],[0,30]],
  [[0,0],[100,0],[100,40],[0,40]],
  [[0,0],[100,0],[60,60],[0,100]],
  [[0,0],[100,0],[100,100],[0,101]],
  [[0,0],[100,0],[100,100],[0,99.5]],
  [[0,0],[100,0],[100,100],['0',100]],
  [[0,0],[100,0],[100,100],[0,Infinity]],
  Array.from({length:13},()=>[0,0])
 ])assert.equal(validateSpatialContour(bad),null,JSON.stringify(bad));
 assert.equal(validateSpatialStyle({type:'extrusion',depth:3,contour:shape},'heading'),null);
 assert.equal(validateSpatialStyle({...profile,contour:'<svg/onload=alert(1)>'},'action'),null);
});

test('projects visible geometric sides and front inside viewBox; light changes the geometry',()=>{
 const svg=spatialContourSvg(profile,palette);
 assert.match(svg,/viewBox="0 0 100 100"/);
 assert.ok((svg.match(/<polygon/g)||[]).length>1);
 assert.match(svg,/vector-effect="non-scaling-stroke"/);
 assert.doesNotMatch(svg,/<script|<image|href=|url\(/);
 for(const [,value] of svg.matchAll(/points="([^"]+)"/g))for(const point of value.split(' '))for(const coordinate of point.split(','))assert.ok(Number(coordinate)>=0&&Number(coordinate)<=100);
 assert.notEqual(svg,spatialContourSvg({...profile,lightAngle:0},palette));
 assert.notEqual(svg,spatialContourSvg({...profile,depth:1},palette));
 assert.notEqual(svg,spatialContourSvg({...profile,contour:shape2},palette));
 assert.equal(spatialContourSvg({...profile,depth:100},palette),null);
 assert.equal(spatialContourSvg(profile,{background:'url(evil)',foreground:'#ffffff'}),null);
});

test('all generated facet colors maintain text contrast even near its minimum',()=>{
 for(const colors of [palette,{background:'#ffffff',foreground:'#767676'},{background:'#000000',foreground:'#777777'},{background:'#767676',foreground:'#ffffff'}]){
  assert.ok(contrast(colors.background,colors.foreground)>=4.5);
  for(const lightAngle of [0,45,135,270]){
   const svg=spatialContourSvg({...profile,lightAngle},colors);
   assert.ok(svg);
   for(const [,color] of svg.matchAll(/(?:fill|stroke)="(#[a-f0-9]{6})"/gi))assert.ok(contrast(color,colors.foreground)>=4.5,[color,colors.foreground]);
  }
 }
 const marginal=spatialContourSvg(profile,{background:'#767676',foreground:'#ffffff'});
 assert.ok([...marginal.matchAll(/(?:fill|stroke)="(#[a-f0-9]{6})"/gi)].some(([,c])=>c!=='#767676'),'contrast-safe darkening remains possible when lightening is unsafe');
 assert.equal(spatialContourSvg(profile,{background:'#fff',foreground:'#ffffff'}),null);
});

test('renderer emits safe local data image without clipping native HTML or changing section identifiers',()=>{
 const checked=validateAiComposition(fixture());
 assert.equal(checked.valid,true);
 const {html,css}=renderAiComposition(checked.composition,content);
 assert.match(html,/data-ai-spatial-contour="true"/);
 assert.match(html,/--sp-contour-image:url\(data:image\/svg\+xml,%3Csvg/);
 assert.match(html,/background-color:#152333/);
 assert.match(html,/class="ai-section" id="ai-morph"/);
 assert.match(html,/<h1>Custom &lt;shape&gt;<\/h1>/);
 assert.match(html,/<a href="#morph">Details<\/a>/);
 assert.doesNotMatch(html,/<svg|<canvas|<script/);
 for(const rule of css.matchAll(/([^{}]+)\{([^{}]*clip-path:[^{}]*)\}/g))assert.match(rule[1],/::after\s*$/);
 assert.match(css,/background-image:none;border-color:currentColor/);
 assert.match(spatialContourImage(profile,palette),/^url\(data:image\/svg\+xml,[^"'<>\s]+\)$/);
});

test('AI prompt accepts arbitrary contours; model data survives save, edit, restore and flat removal',async()=>{
 const result=await generateAiComposition({content,requiredKeys:Object.keys(content)},{request:async prompt=>{
  assert.match(prompt,/4–12 ordered convex vertices/);
  assert.match(prompt,/48 custom contours/);
  return fixture();
 }});
 assert.equal(result.source,'ai');
 const restored=validateAiComposition(JSON.parse(JSON.stringify(result.composition)));
 assert.deepEqual(restored.composition,result.composition);
 const prior=restored.composition.sections[0].elements[1].style.spatial;
 const edit=editAiComposition(restored.composition,{type:'element-style',sectionId:'morph',elementIndex:1,style:{spatial:{...prior,depth:5}}});
 assert.equal(edit.valid,true);
 assert.deepEqual(edit.composition.sections[0].elements[1].style.spatial.contour,prior.contour);
 const {contour,...flat}=prior;
 const cleared=editAiComposition(edit.composition,{type:'element-style',sectionId:'morph',elementIndex:1,style:{spatial:flat}});
 assert.equal(cleared.valid,true);
 assert.equal(cleared.composition.sections[0].elements[1].style.spatial.contour,undefined);
 assert.ok(restored.composition.sections[0].elements[1].style.spatial.contour);
});

test('composition caps custom vector background count without limiting ordinary surfaces',()=>{
 const count=MAX_SPATIAL_CONTOURS;
 const make=n=>({sections:Array.from({length:Math.ceil(n/16)},(_,i)=>({id:'s'+i,purpose:'Section '+i,elements:Array.from({length:Math.min(16,n-i*16)},(_,j)=>({role:'text',contentKey:'body',column:1,span:12,row:j+1,mobileOrder:j+1,style:{spatial:profile}}))}))});
 assert.equal(validateAiComposition(make(count)).valid,true);
 assert.match(validateAiComposition(make(count+1)).errors.join(' '),/at most 48/);
 const plain=make(count+1);
 for(const s of plain.sections)for(const e of s.elements)e.style={spatial:{type:'surface',depth:4}};
 assert.equal(validateAiComposition(plain).valid,true);
});
