import test from 'node:test';
import assert from 'node:assert/strict';
import {createSpatialOutline,editSpatialOutline as edit} from '../src/engine/ai-spatial-outline-edit.js';
import {validateSpatialContour} from '../src/engine/ai-spatial-contour.js';

test('a new editable outline is independent and can be chamfered and restored',()=>{
 const original=createSpatialOutline();
 const beveled=edit(original,0,'chamfer');
 assert.deepEqual(beveled,[[0,25],[25,0],[100,0],[100,100],[0,100]]);
 assert.ok(validateSpatialContour(beveled));
 assert.deepEqual(original,createSpatialOutline());
 assert.notEqual(original[0],createSpatialOutline()[0]);
 assert.ok(edit(beveled,0,'remove'));
});

test('moving an asymmetric vertex preserves editing identity and original input',()=>{
 const shape=[[0,18],[18,0],[86,0],[100,14],[100,80],[80,100],[10,100],[0,90]];
 const edited=edit(shape,0,'move',[4,18]);
 assert.deepEqual(edited[0],[4,18]);
 assert.deepEqual(shape[0],[0,18]);
 assert.deepEqual(validateSpatialContour(edited)[0],[0,90]);
 assert.deepEqual(edit(edited,0,'move',[5,18])[0],[5,18]);
});

test('invalid input, operations, indices and unsafe geometry are rejected',()=>{
 const shape=createSpatialOutline();
 for(const point of [[-1,0],[0,101],[0,.5],[NaN,0],[80,80],[100,100],[],null]){
  assert.equal(edit(shape,0,'move',point),null);
 }
 for(const index of [-1,4,0.5,NaN])assert.equal(edit(shape,index,'chamfer'),null);
 assert.equal(edit(null,0,'chamfer'),null);
 assert.equal(edit(shape,0,'remove'),null);
 assert.equal(edit(shape,0,'unknown'),null);
 assert.deepEqual(shape,createSpatialOutline());
});

test('edits retain central coverage and enforce the vertex budget',()=>{
 const twelve=[[0,12],[12,0],[50,0],[88,0],[100,12],[100,50],[100,88],[88,100],[50,100],[12,100],[0,88],[0,50]];
 // Straight redundant points are not a valid outline even at legal length.
 assert.equal(edit(twelve,0,'chamfer'),null);
 const convex=[[0,28],[10,10],[28,0],[72,0],[90,10],[100,28],[100,72],[90,90],[72,100],[28,100],[10,90],[0,72]];
 assert.ok(validateSpatialContour(convex));
 assert.equal(edit(convex,0,'chamfer'),null);
 assert.equal(edit(createSpatialOutline(),0,'move',[29,29]),null);
});
