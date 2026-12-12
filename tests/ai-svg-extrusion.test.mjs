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
