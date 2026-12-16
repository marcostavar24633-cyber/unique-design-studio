import test from 'node:test';
import assert from 'node:assert/strict';
import {generateEnrichedDesign} from '../src/engine/ai-design-enrichment.js';
const brief={content:{title:'Offer'},requiredKeys:['title']};
const responses={creative:{concept:'Original',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']},ux:{sections:[{id:'intro',purpose:'Offer',journey:'Discover',mobilePriority:'Title',contentKeys:['title']}]},ui:{sections:[{id:'intro',purpose:'Offer',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]},svg:{width:100,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20,fill:'#123456'}]},motion:{effects:[]}};
test('optional failure preserves core design',async()=>{
 const result=await generateEnrichedDesign(brief,{scene:true,request:async(_, {stage})=>{if(stage==='scene')throw Error('offline');return responses[stage];}});
 assert.equal(result.source,'ai');assert.equal(result.assets.graphic.source,'ai');assert.equal(result.assets.animation.source,'ai');assert.deepEqual(result.warnings,['spatial unavailable']);
});
test('pre-cancelled pipeline never calls provider',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const result=await generateEnrichedDesign(brief,{signal:controller.signal,request:async()=>{calls++;}});
 assert.equal(result.source,'unavailable');assert.equal(calls,0);
});

test('procedural option builds vector art from the brief without a graphics request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign(brief,{svg:'procedural',request:async(_, {stage})=>{stages.push(stage);return responses[stage];}});
 assert.equal(result.assets.graphic.source,'procedural');
 assert.equal(stages.includes('svg'),false);
});

test('procedural spatial option uses scene brief without a scene provider request',async()=>{
 const stages=[];
 const result=await generateEnrichedDesign({...brief,sceneBrief:'2 золотых кольца'},{scene:'procedural',request:async(_, {stage})=>{stages.push(stage);return responses[stage];}});
 assert.equal(result.assets.spatial.source,'procedural');
 assert.equal(result.assets.spatial.scene.objects.length,2);
 assert.equal(stages.includes('scene'),false);
});
