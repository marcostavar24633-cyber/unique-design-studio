import test from 'node:test';
import assert from 'node:assert/strict';
import {createPolygonExtrusion} from '../src/engine/ai-svg-extrusion.js';
class Shape{points=[];moveTo(...p){this.points.push(p);}lineTo(...p){this.points.push(p);}closePath(){this.closed=true;}}
class ExtrudeGeometry{constructor(shape,options){this.shape=shape;this.options=options;}center(){this.centered=true;}}
const THREE={Shape,ExtrudeGeometry};
test('polygon extrusion normalizes coordinates and centers geometry',()=>{
 const g=createPolygonExtrusion(THREE,[[0,0],[100,0],[100,50],[0,50]],.3);
 assert.deepEqual(g.shape.points[0],[-.5,.25]);assert.equal(g.options.depth,.3);assert.equal(g.centered,true);assert.equal(g.shape.closed,true);
 assert.equal(createPolygonExtrusion(THREE,[[0,0],[1,1],[2,2]]),null);
 assert.equal(createPolygonExtrusion(THREE,[[0,0],[1,0],[1,1]],Infinity),null);
});

test('bevel is bounded and crossing contours are rejected',()=>{
 const p=[[0,0],[100,0],[100,50],[0,50]];
 const g=createPolygonExtrusion(THREE,p,.3,{bevel:.05});
 assert.equal(g.options.bevelEnabled,true);assert.equal(g.options.bevelSegments,3);
 assert.equal(createPolygonExtrusion(THREE,p,.1,{bevel:.08}),null);
 assert.equal(createPolygonExtrusion(THREE,[[0,0],[3,3],[0,3],[2,0]]),null);
});

test('extrusion rejects crossings and bounds bevel',()=>{const p=[[0,0],[100,0],[100,50],[0,50]];assert.equal(createPolygonExtrusion(THREE,p,.3,.04).options.bevelEnabled,true);assert.equal(createPolygonExtrusion(THREE,p,.1,.08),null);assert.equal(createPolygonExtrusion(THREE,[[0,0],[3,3],[0,3],[2,0]]),null);});
