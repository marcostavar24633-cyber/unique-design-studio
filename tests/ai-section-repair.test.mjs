import test from 'node:test';
import assert from 'node:assert/strict';
import {generateAiDesign} from '../src/engine/ai-design-pipeline.js';
import {validateAiComposition} from '../src/engine/ai-composition.js';

function assertPreserved(result,expected){
 const actual=structuredClone(result.composition);
 const spatial=actual.sections[0].elements[0].style.spatial;
 assert.equal(spatial.type,'extrusion');
 assert.equal(spatial.lightAngle,expected.lighting.angle);
 delete actual.sections[0].elements[0].style.spatial;
 assert.deepEqual(actual,expected);
}
const brief={content:{title:'Private title',detail:'Description'},requiredKeys:['title','detail']};
const direction={concept:'Prism',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain']};
const ux={sections:brief.requiredKeys.map(id=>({id,purpose:id,journey:'Discover',mobilePriority:id,contentKeys:[id]}))};
const [intro,detail]=brief.requiredKeys.map((id,i)=>({id,purpose:id,style:{gap:28},elements:[
  {role:i?'text':'heading',contentKey:id,column:2,span:9,row:2,mobileOrder:1}
]}));
async function run(bad,patch){
  const calls=[];
  const responses=[direction,ux,{lighting:{angle:42},sections:[intro,...bad]},patch];
  const result=await generateAiDesign(brief,{request:async(prompt,options)=>{
    calls.push({prompt,...options});
    return JSON.stringify(responses.shift());
  }});
  assert.deepEqual(calls.map(c=>c.stage),['creative','ux','ui','ui']);
  assert.equal(calls[3].maxTokens,512);
  assert.match(calls[3].prompt,/Prism/);
  assert.doesNotMatch(calls[3].prompt,/Private title|"title"/);
  assert.ok(calls[3].prompt.length<calls[2].prompt.length);
  return result;
}
for(const [name,change] of Object.entries({role:{role:'invented'},key:{contentKey:'unknown'},placement:{row:null,column:null,span:null,mobileOrder:null}})){
  test('local repair preserves validated geometry and lighting after invalid '+name,async()=>{
    const bad={...detail,elements:[{...detail.elements[0],...change}]};
    const result=await run([bad],{lighting:{angle:300},sections:[detail]});
    assert.equal(result.source,'ai');
    assertPreserved(result,validateAiComposition({lighting:{angle:42},sections:[intro,detail]}).composition);
  });
}
for(const [name,sections] of Object.entries({overwrite:[intro,detail],wrong:[intro],missing:[],invalid:[{...detail,elements:[]}]})){
  test('rejects '+name+' replacement without further retries',async()=>{
    const result=await run([],{sections});
    assert.equal(result.source,'unavailable');
    assert.equal(result.composition,null);
  });
}

test('restores a complete UX permutation locally before review without mutating provider data',async()=>{
 const reversed={lighting:{angle:0},sections:[detail,intro]};
 const calls=[];
 const result=await generateAiDesign(brief,{request:async(_,{stage})=>{
  calls.push(stage);
  return {creative:direction,ux,ui:reversed}[stage];
 }});
 assert.deepEqual(calls,['creative','ux','ui']);
 assert.equal(result.attempts,1);
 assert.ok(result.warnings.includes('section order restored'));
 assertPreserved(result,validateAiComposition({...reversed,sections:[intro,detail]}).composition);
 assert.deepEqual(reversed.sections,[detail,intro]);
 assert.equal(result.review.score,100);
});

test('rejects a patch that repeats content owned by a preserved section',async()=>{
 const injected={...intro.elements[0],row:3,mobileOrder:2};
 const result=await run([],{sections:[{...detail,elements:[...detail.elements,injected]}]});
 assert.equal(result.failureKind,'architecture-mismatch');
 assert.equal(result.composition,null);
});

test('duplicate IDs cannot be silently reordered',async()=>{
 const responses=[direction,ux,{sections:[intro,intro]},{sections:[intro,intro]}];
 const result=await generateAiDesign(brief,{request:async()=>responses.shift()});
 assert.equal(result.source,'unavailable');
 assert.equal(responses.length,0);
});
