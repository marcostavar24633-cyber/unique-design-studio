import test from 'node:test';
import assert from 'node:assert/strict';
import {spatialStyleAttributes,spatialUiCss} from '../src/engine/ai-spatial-ui.js';
import {contrast} from '../src/engine/color.js';

const shadows=(background,foreground,options={})=>spatialStyleAttributes(
 {type:'extrusion',depth:12,gloss:75,lightAngle:180,...options},'heading',{background,foreground}
).variables.split(';').filter(v=>v.startsWith('--sp-text-shadow')).map(v=>v.split(':')[1]);

test('directional type relief adapts to both palettes without cumulative transparency',()=>{
 for(const [bg,fg] of [['#fff','#111'],['#182158','#fafaff'],['#fff','#767676']]){
  for(const stack of shadows(bg,fg)){
   const colors=stack.match(/#[a-f0-9]{6}/g);
   assert.ok(colors.every(color=>contrast(color,fg)>=4.5));
   if(fg!=='#767676')assert.ok(new Set(colors).size>=4);
   assert.doesNotMatch(stack,/rgba|NaN/);
  }
 }
 for(const bg of ['#444444','red;transform:scale(2)'])assert.deepEqual(shadows(bg,'#444'),['none','none']);
});

test('font-relative travel and layer count respond to mobile, gloss, light and print',()=>{
 const [desktop,mobile]=shadows('#001122','#fff',{gloss:0});
 assert.equal(desktop.match(/#/g).length,12);
 assert.equal(mobile.match(/#/g).length,6);
 assert.match(mobile,/calc\(6 \* min\(1px, 0\.0108em\)\)/);
 for(const depth of [1,2,6,12]){
  const [wide,narrow]=shadows('#001122','#fff',{gloss:0,depth});
  const travel=stack=>Math.max(...Array.from(stack.matchAll(/calc\((-?[\d.]+) \* min\(1px, ([\d.]+)em\)\)/g),m=>Math.abs(Number(m[1]))*Number(m[2])));
  assert.ok(travel(narrow)<travel(wide));
  assert.ok(travel(narrow)<=.066);
 }
 assert.match(desktop,/calc\(12 \* min\(1px, 0.0092em\)\)/);
 assert.match(shadows('#001122','#fff',{lightAngle:0})[0],/calc\(-12 \*/);
 assert.match(spatialUiCss,/@media print[^}]+text-shadow:none/);
 assert.match(spatialUiCss,/::selection\{text-shadow:none/);
});

test('optional relief finishes preserve contrast and reject unknown profiles',()=>{
 for(const [bg,fg] of [['#fff','#111'],['#182158','#fafaff']]){
  const raised=shadows(bg,fg,{finish:'raised'});
  assert.deepEqual(raised,shadows(bg,fg));
  for(const finish of ['engraved','satin']){
   const result=shadows(bg,fg,{finish});
   assert.notDeepEqual(result,raised);
   for(const stack of result)assert.ok(stack.match(/#[a-f0-9]{6}/g).every(c=>contrast(c,fg)>=4.5));
  }
 }
 assert.deepEqual(shadows('#fff','#111',{finish:'unknown'}),[]);
});
