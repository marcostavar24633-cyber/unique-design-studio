import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMotionPlan,validateMotionPlan,motionKeyframes} from '../src/engine/ai-motion.js';
const effect={sectionId:'intro',trigger:'enter',duration:400,delay:0,translateY:12,opacity:0.5,scale:1};
test('generates bounded motion and respects reduced motion',async()=>{
 const result=await generateMotionPlan({},['intro'],{request:async()=>({effects:[effect]})});
 assert.equal(result.source,'ai');assert.equal(motionKeyframes(result.effects[0]).length,2);
 assert.equal(motionKeyframes(effect,{reducedMotion:true}),null);
});
test('rejects invalid targets and excessive motion',()=>{
 for(const e of [{...effect,sectionId:'unknown'},{...effect,duration:9000},{...effect,translateY:'bad'}])assert.equal(validateMotionPlan({effects:[e]},['intro']).valid,false);
});
