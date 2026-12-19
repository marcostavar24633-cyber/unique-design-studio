import test from 'node:test';
import assert from 'node:assert/strict';
import {sampleSafeClosedSvgContour} from '../src/engine/svg-safe-contour.js';
import {isSafeSimpleSvgContour} from '../src/engine/svg-safe-simple-contour.js';
import {createSvgPathExtrusion} from '../src/engine/ai-svg-path-extrusion.js';
class Shape{points=[];moveTo(...p){this.points.push(p)}lineTo(...p){this.points.push(p)}closePath(){this.closed=true}}
class Geometry{constructor(shape,options){this.shape=shape;this.options=options}center(){this.centered=true}}
const THREE={Shape,ExtrudeGeometry:Geometry};
const rectangle=[['M',0,0],['L',100,0],['L',100,50],['L',0,50],['Z']];
test('samples quadratic and cubic bezier curves with correct control points',()=>{const p=sampleSafeClosedSvgContour([['M',0,0],['Q',10,20,20,0],['C',20,-10,10,-10,0,0],['Z']],4);assert.equal(p.length,8);assert.deepEqual(p[1],[5,7.5]);assert.deepEqual(p[6],[13.75,-7.5]);assert.deepEqual(p[7],[7.34375,-5.625])});
test('requires a bounded explicitly closed contour',()=>{assert.equal(sampleSafeClosedSvgContour([['M',0,0],['L',1,0],['L',1,1]]),null);assert.equal(sampleSafeClosedSvgContour([['M',0,0],['L',1,0],['L',1,1],['Z'],['L',0,0]]),null);assert.equal(sampleSafeClosedSvgContour([['M',0,0],['L',5000,0],['L',1,1],['Z']]),null)});
test('rejects self intersections, repeated vertices and degenerate contours',()=>{assert.equal(isSafeSimpleSvgContour([[0,0],[2,0],[2,2],[0,2]]),true);assert.equal(isSafeSimpleSvgContour([[0,0],[2,2],[0,2],[2,0]]),false);assert.equal(isSafeSimpleSvgContour([[0,0],[2,0],[2,0],[0,2]]),false);assert.equal(isSafeSimpleSvgContour([[0,0],[1,0],[2,0]]),false)});
test('creates centered extrusion with bounded optional bevel',()=>{const g=createSvgPathExtrusion(THREE,rectangle,.3,{bevel:.04});assert.ok(g);assert.equal(g.centered,true);assert.equal(g.options.depth,.3);assert.equal(g.options.bevelEnabled,true);assert.equal(createSvgPathExtrusion(THREE,rectangle,.1,{bevel:.08}),null);assert.equal(createSvgPathExtrusion(THREE,[['M',0,0],['L',3,3],['L',0,3],['L',2,0],['Z']]),null)});
test('returns null instead of throwing for invalid Three.js geometry factories',()=>{assert.equal(createSvgPathExtrusion({},rectangle),null);assert.equal(createSvgPathExtrusion({Shape:{},ExtrudeGeometry:Geometry},rectangle),null);assert.equal(createSvgPathExtrusion({Shape,ExtrudeGeometry:()=>{}},rectangle),null)});
test('disposes a partially created geometry when finalization fails',()=>{let disposed=false;class BrokenGeometry{center(){throw new Error('center failed')}dispose(){disposed=true}}assert.equal(createSvgPathExtrusion({Shape,ExtrudeGeometry:BrokenGeometry},rectangle),null);assert.equal(disposed,true)});

test('rejects malformed extrusion options without throwing',()=>{for(const options of [null,false,42,'invalid',[]])assert.equal(createSvgPathExtrusion(THREE,rectangle,.2,options),null);assert.ok(createSvgPathExtrusion(THREE,rectangle,.2,{}));});
