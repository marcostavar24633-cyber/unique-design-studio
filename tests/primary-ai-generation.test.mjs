import test from 'node:test';
import assert from 'node:assert/strict';
import {generatePrimaryComposition,primaryDesignDocument,MAXIMUM_DESIGN_OPTIONS} from '../studio/primary-ai-generation.js';
import {normalizeProject} from '../src/engine/project.js';

const raw={brand:'Atelier',niche:'Sculpture',title:'Original work',description:'Made to order',cta:'Contact',ctaUrl:'https://example.test/contact'};
const endpoint='https://worker.example/api/generate-landing';
const response=(body)=>{
 const elements=body.brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1}));
 return new Response(JSON.stringify({design:{source:'ai',composition:{sections:[{id:'intro',purpose:'Offer',elements}]}},budget:{limit:16,used:6,remaining:10,blocked:false}}),{status:200});
};
test('one bounded design pipeline automatically enables roles, SVG, motion, scene, comparison and refinement',async()=>{
 let calls=0;
 const result=await generatePrimaryComposition(raw,{endpoint,fetch:async(url,init)=>{
  calls++;assert.equal(url,endpoint);
  const body=JSON.parse(init.body);assert.equal(body.task,'ai-design-pipeline');
  for(const [key,value] of Object.entries(MAXIMUM_DESIGN_OPTIONS))if(key!=='pipeline')assert.equal(body[key],value);
  return response(body);
 }});
 assert.equal(calls,1);assert.equal(result.status,'ready');assert.equal(result.snapshot.projectId,normalizeProject(raw).id);
 assert.match(result.document.html,/class="ai-composition"/);assert.match(result.document.html,/data-uds-autoplay/);
 const restored=JSON.parse(JSON.stringify(result.snapshot));
 assert.equal(primaryDesignDocument(restored,result.snapshot.projectId).html,result.document.html);
 assert.equal(primaryDesignDocument(restored,'another-project'),null);
});
test('offline, aborted, stale and rejected responses never produce a ready draft',async()=>{
 const controller=new AbortController();controller.abort();let calls=0;
 const fetch=async()=>{calls++;throw Error('must not fetch');};
 assert.equal((await generatePrimaryComposition(raw,{fetch})).status,'offline');
 assert.equal((await generatePrimaryComposition(raw,{endpoint,fetch,signal:controller.signal})).status,'cancelled');
 assert.equal((await generatePrimaryComposition(raw,{endpoint,fetch,isCurrent:()=>false})).status,'stale');
 assert.equal(calls,0);
 let active=true;
 const result=await generatePrimaryComposition(raw,{endpoint,isCurrent:()=>active,fetch:async(_,init)=>{active=false;return response(JSON.parse(init.body));}});
 assert.equal(result.status,'stale');assert.equal(result.snapshot,undefined);
 const unavailable=await generatePrimaryComposition(raw,{endpoint,fetch:async()=>new Response('{}',{status:502})});
 assert.equal(unavailable.status,'unavailable');assert.equal(unavailable.snapshot,undefined);
});
test('restoration revalidates structure and ignores injected provider HTML',async()=>{
 const result=await generatePrimaryComposition(raw,{endpoint,fetch:async(_,init)=>response(JSON.parse(init.body))});
 assert.equal(result.status,'ready');
 const draft={...result.snapshot,html:'<script>INJECTED</script>'};
 assert.doesNotMatch(primaryDesignDocument(draft,draft.projectId).html,/INJECTED/);
 assert.equal(primaryDesignDocument({...draft,composition:{sections:[]}},draft.projectId),null);
 assert.equal(primaryDesignDocument({...draft,content:{...draft.content,cta:{href:'javascript:alert(1)',label:'Contact'}}},draft.projectId),null);
});

test('normal engine uses persisted AI composition, including canonical export and stale fallback',async()=>{
 const {generate}=await import('../src/engine/index.js');
 const result=await generatePrimaryComposition(raw,{endpoint,fetch:async(_,init)=>response(JSON.parse(init.body))});
 assert.equal(result.status,'ready');
 const {content,...snapshot}=result.snapshot;
 const active=generate({...raw,aiPrimaryDraft:snapshot});
 assert.equal(active.primary.status,'ready');
 assert.match(active.html,/class="ai-composition"/);
 const restored=generate(JSON.parse(JSON.stringify(active.exported)));
 assert.equal(restored.primary.status,'ready');
 assert.equal(restored.html,active.html);
 const edited=generate({...active.exported,title:'Changed'});
 assert.equal(edited.primary.status,'stale');
 assert.doesNotMatch(edited.html,/class="ai-composition"/);
 assert.ok(edited.exported.aiPrimaryDraft);
 const invalid=generate({...active.exported,aiPrimaryDraft:{...snapshot,composition:{sections:[]}}});
 assert.equal(invalid.primary.status,'invalid');
 assert.doesNotMatch(invalid.html,/class="ai-composition"/);
});
