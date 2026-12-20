import test from 'node:test';
import assert from 'node:assert/strict';
import {applyMotionAudit} from '../src/engine/ai-visual-critic.js';
const review={scores:{originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:0},issues:[],score:95,passed:true};
test('verified reduced-motion compliance contributes motion points',()=>{
 const result=applyMotionAudit(review,{method:'computed-style',reducedMotionViolations:[]});
 assert.equal(result.scores.motion,5);assert.equal(result.score,100);assert.equal(result.motionVerified,true);
 assert.equal(result.motionEvidenceScope,'reduced-motion-compliance');
 assert.equal(result.motionQualityVerified,false);
});
test('reduced-motion violations remove points and block passing',()=>{
 const result=applyMotionAudit(review,{method:'computed-style',reducedMotionViolations:['ai-intro']});
 assert.equal(result.scores.motion,0);assert.equal(result.passed,false);assert.equal(result.issues[0].severity,'high');
});
test('unavailable audit cannot change review',()=>assert.equal(applyMotionAudit(review,{method:'unknown'}),review));
test('incomplete motion evidence cannot award points', () => {
 for (const reducedMotionViolations of [undefined, null, {}, [false], ['']]) {
  assert.equal(applyMotionAudit(review, {method:'computed-style', reducedMotionViolations}), review);
 }
});
