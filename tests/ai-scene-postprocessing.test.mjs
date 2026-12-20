import test from 'node:test';
import assert from 'node:assert/strict';
import {mountScenePostprocessing} from '../src/engine/ai-scene-postprocessing.js';
test('optional bloom pipeline bounds resolution and disposes once',()=>{
 const calls=[];class Pass{dispose(){calls.push('pass');}}
 class Composer{addPass(){}setPixelRatio(x){assert.ok(x<=1);}setSize(){}render(){calls.push('render');}dispose(){calls.push('composer');}}
 const options={renderer:{},EffectComposer:Composer,RenderPass:Pass,UnrealBloomPass:Pass,OutputPass:Pass,Vector2:class{}};
 assert.equal(mountScenePostprocessing({...options,quality:'economy'}),null);
 assert.equal(mountScenePostprocessing({...options,bloomStrength:NaN}),null);
 const pipeline=mountScenePostprocessing({...options,bloomStrength:0});assert.ok(pipeline);
 assert.equal(pipeline.resize(3000,2000,3),true);assert.equal(pipeline.setBloom(2),false);assert.equal(pipeline.setBloom(.5),true);
 pipeline.render();pipeline.dispose();pipeline.dispose();pipeline.render();
 assert.deepEqual(calls,['render','pass','pass','pass','composer']);
});
