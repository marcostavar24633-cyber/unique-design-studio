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

test('entry motion never hides or delays primary actions or their parent section',async()=>{
 const targets=[{id:'intro',elements:[{index:0,role:'heading'},{index:1,role:'action'}]}];
 const animated={...effect,delay:500,opacity:0,scale:.95};
 const result=await generateMotionPlan({targets},['intro'],{request:async()=>({effects:[animated,{...animated,elementIndex:1},{...animated,elementIndex:0}]})});
 assert.equal(result.source,'ai');
 for(const e of result.effects.slice(0,2))assert.deepEqual([e.delay,e.opacity,e.translateY,e.scale],[0,1,0,1]);
 assert.deepEqual(result.effects[2],{...animated,elementIndex:0});
});

test('mobile motion is bounded without changing desktop motion',async()=>{
 const original={...effect,duration:1200,delay:500,translateY:-40,scale:1.05};
 const request=async()=>({effects:[original]});
 const mobile=await generateMotionPlan({mobile:true},['intro'],{request});
 assert.deepEqual(mobile.effects[0],{...original,duration:450,delay:100,translateY:-12,scale:1});
 const desktop=await generateMotionPlan({},['intro'],{request});
 assert.deepEqual(desktop.effects[0],original);
});
