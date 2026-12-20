import test from 'node:test';
import assert from 'node:assert/strict';
import {validateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {editAiComposition} from '../src/engine/ai-composition-edit.js';
const section=(id,columns,span)=>({id,purpose:id,style:columns===undefined?{}:{columns},elements:[{role:'heading',contentKey:'title',column:1,span,row:1,mobileOrder:1}]});
test('independent section grids survive validation and rendering',()=>{
 const input={sections:[section('hero',24,20),section('intro',4,4),section('legacy',undefined,12)]};
 const checked=validateAiComposition(input);
 assert.equal(checked.valid,true);
 const rendered=renderAiComposition(checked.composition,{title:'Original'});
 assert.match(rendered.html,/--ai-columns:24/);
 assert.match(rendered.html,/--ai-columns:4/);
 assert.match(rendered.css,/repeat\(var\(--ai-columns,12\)/);
});
test('out of bounds geometry and unsafe column changes are rejected',()=>{
 const input={sections:[section('hero',24,20)]};
 assert.equal(validateAiComposition({sections:[section('hero',4,5)]}).valid,false);
 assert.equal(validateAiComposition({sections:[section('hero',25,20)]}).valid,false);
 assert.equal(editAiComposition(input,{type:'section-style',sectionId:'hero',style:{columns:4}}).valid,false);
 assert.equal(input.sections[0].style.columns,24);
});
