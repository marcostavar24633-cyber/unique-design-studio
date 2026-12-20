import worker from '../worker/index.js';
import test from 'node:test';
import assert from 'node:assert/strict';

test('Worker scopes typography fixes while normalizing flat art direction to relief within four dispatches',async()=>{
  const direction={concept:'Grid',audience:'Readers',visualLanguage:'Grid',typography:'Clear',colorStrategy:'Contrast',imagery:'Vector',motion:'Static',goals:['Explain'],spatialIntent:{mode:'flat',rationale:'Readable archive'}};
  const content={title:'Hidden headline',a:'One',b:'Two',c:'Three',d:'Four'};
  const ux={sections:[['title'],['a','b','c','d']].map((contentKeys,i)=>({
    id:i?'copy':'intro',purpose:i?'Body':'Private intro',journey:'Read',mobilePriority:'title',contentKeys
  }))};
  const layout={lighting:{angle:70},sections:ux.sections.map(({id,purpose,contentKeys})=>({
    id,purpose,elements:contentKeys.map((contentKey,i)=>({
      contentKey,role:id==='intro'?'heading':'text',row:i+1,column:1,span:12,mobileOrder:i+1,
      style:id==='intro'?{spatial:{type:'extrusion',depth:3}}:{mobileFontSize:12}
    }))
  }))};
  const patch=structuredClone(layout.sections[1]);
  for(const e of patch.elements){e.style.mobileFontSize=16;e.span=2;}
  const calls=[],answers=[direction,ux,layout,{sections:[patch]}];
  const env={AI:{run:async(_,opts)=>{calls.push(opts);return {response:JSON.stringify(answers.shift())}}}};
  const response=await worker.fetch(new Request('https://w.dev/api/generate-landing',{
    method:'POST',
    headers:{Origin:'https://marcostavar24633-cyber.github.io','Content-Type':'application/json'},
    body:JSON.stringify({task:'ai-design-pipeline',maxCalls:4,refine:true,
      brief:{content,requiredKeys:Object.keys(content)}})
  }),env);
  const body=await response.json();
  assert.equal(response.status,200);
  assert.equal(body.design.review.score,100);
  assert.equal(body.design.spatialUi.extrusions,1);
  assert.equal(body.design.direction.spatialIntent.mode,'relief');
  assert.equal(body.design.composition.sections[1].elements[0].span,12);
  assert.equal(body.design.composition.lighting.angle,70);
  assert.equal(body.budget.used,4);
  assert.equal(calls[3].max_tokens,1280);
  assert.doesNotMatch(calls[3].messages[0].content,/Hidden headline|Private intro/);
  assert.deepEqual(body.usage.map(row=>row.stage),['creative','ux','ui','refine']);
  assert.equal(body.usage[3].outputTokenLimit,1280);
  assert.equal(body.design.refinement.history.length,1);
  assert.ok(body.design.composition.sections[1].elements.every(e=>e.style.mobileFontSize===16&&e.span===12));
});
