import test from 'node:test';
import assert from 'node:assert/strict';
import {generatePrimaryComposition,primaryDesignDocument,MAXIMUM_DESIGN_OPTIONS} from '../studio/primary-ai-generation.js';
import {normalizeProject} from '../src/engine/project.js';

const raw={brand:'Atelier',niche:'Sculpture',title:'Original work',description:'Made to order',cta:'Contact',ctaUrl:'https://example.test/contact'};
const endpoint='https://worker.example/api/generate-landing';
const response=(body)=>{
 const elements=body.brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1}));
 return new Response(JSON.stringify({design:{source:'ai',composition:{sections:[{id:'intro',purpose:'Offer',elements}]}},budget:{limit:24,used:6,remaining:18,blocked:false}}),{status:200});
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

test('primary editor commits content and style to the same authoritative project, then restores from export',async()=>{
 const {generate}=await import('../src/engine/index.js');
 const {readPrimaryEditor,preparePrimaryEdit}=await import('../studio/primary-ai-editor.js');
 const {changeContent}=await import('../studio/ai-draft.js');
 const {editAiComposition}=await import('../src/engine/ai-composition-edit.js');
 const result=await generatePrimaryComposition(raw,{endpoint,fetch:async(_,init)=>response(JSON.parse(init.body))});
 const {content,...snapshot}=result.snapshot;
 const active=generate({...raw,aiPrimaryDraft:snapshot}).exported;
 const draft=readPrimaryEditor(active);
 assert.ok(draft);
 const changed=changeContent(draft,{contentKey:'title',role:'heading'},'Updated original work');
 const styled=editAiComposition(changed.composition,{type:'section-style',sectionId:'intro',style:{background:'#112233',foreground:'#ffffff'}});
 assert.equal(styled.valid,true);
 const next=preparePrimaryEdit(active,active.aiPrimaryDraft,{...changed,composition:styled.composition});
 assert.equal(next.title,'Updated original work');
 assert.equal(active.title,raw.title);
 assert.notEqual(next.aiPrimaryDraft.sourceKey,active.aiPrimaryDraft.sourceKey);
 assert.equal(next.aiPrimaryDraft.content,undefined);
 const rendered=generate(next);
 assert.match(rendered.html,/Updated original work/);
 assert.match(rendered.html,/#112233/);
 assert.equal(rendered.primary.status,'ready');
 assert.equal(generate(JSON.parse(JSON.stringify(rendered.exported))).html,rendered.html);
 const undone=preparePrimaryEdit(next,next.aiPrimaryDraft,draft);
 assert.equal(undone.title,active.title);
 assert.equal(generate(undone).html,generate(active).html);
 assert.throws(()=>preparePrimaryEdit({...active,title:'External edit'},active.aiPrimaryDraft,changed),/Проект изменился/);
 assert.throws(()=>preparePrimaryEdit(active,active.aiPrimaryDraft,{...draft,composition:{sections:[]}}),/проверку/);
 assert.throws(()=>preparePrimaryEdit(active,active.aiPrimaryDraft,{...draft,content:{...draft.content,cta:{href:'javascript:alert(1)',label:'bad'}}}),/Некорректный адрес/);
});

test('gallery is designed by AI in v2, without a duplicated stock grid; extras and v1 remain available',async()=>{
 const {generate}=await import('../src/engine/index.js');
 const {primarySourceKey,primaryDesignBrief,PRIMARY_GALLERY_LIMIT}=await import('../src/engine/primary-ai-output.js');
 const {readPrimaryEditor,preparePrimaryEdit}=await import('../studio/primary-ai-editor.js');
 const gallery=Array.from({length:10},(_,i)=>({src:'https://example.test/photo-'+i+'.jpg',caption:'Scene '+i,alt:'View '+i}));
 const input={...raw,gallery};
 const project=normalizeProject(input);
 const mock=body=>{
  const keys=body.brief.requiredKeys;
  const sections=[];
  for(let i=0;i<keys.length;i+=8)sections.push({id:'group-'+i,purpose:'Content '+i,elements:keys.slice(i,i+8).map((key,j)=>({role:key==='title'?'heading':key==='cta'?'action':key.endsWith('.image')?'image':'text',contentKey:key,column:1,span:12,row:j+1,mobileOrder:j+1}))});
  return {source:'ai',composition:{sections}};
 };
 let calls=0;
 const r=await generatePrimaryComposition(input,{endpoint,fetch:async(_,init)=>{
  calls++;const body=JSON.parse(init.body);
  assert.equal(body.brief.content['gallery.0.image'].role,'image');
  assert.equal(body.brief.content['gallery.0.image'].src,undefined);
  assert.equal(body.brief.content['gallery.0.caption'],'Scene 0');
  assert.equal(body.brief.content['gallery.8.image'],undefined);
  return new Response(JSON.stringify({design:mock(body)}));
 }});
 assert.equal(calls,1);assert.equal(r.status,'ready');assert.equal(r.snapshot.version,2);
 const {content,...snapshot}=r.snapshot;
 const active=generate({...input,aiPrimaryDraft:snapshot});
 assert.equal(active.primary.status,'ready');
 for(const item of gallery)assert.equal(active.html.split('src="'+item.src+'"').length,2);
 assert.match(active.html,/<section class="uds-primary-gallery"/);
 assert.equal(figureCount(active.html),2);
 function figureCount(html){return (html.match(/<figure>/g)||[]).length;}
 assert.equal(generate(JSON.parse(JSON.stringify(active.exported))).html,active.html);
 const draft=readPrimaryEditor(active.exported);
 const edit={...draft,content:{...draft.content,'gallery.0.caption':'New caption','gallery.0.image':{...draft.content['gallery.0.image'],alt:'New alt'}}};
 const next=preparePrimaryEdit(active.exported,active.exported.aiPrimaryDraft,edit);
 assert.equal(next.gallery[0].caption,'New caption');
 assert.equal(next.gallery[0].alt,'New alt');
 assert.equal(generate(next).primary.status,'ready');
 assert.match(generate(next).html,/New caption/);
 const legacyBrief=primaryDesignBrief(project,{complete:true});
 const legacy={version:1,projectId:project.id,sourceKey:primarySourceKey(project),composition:mock({brief:legacyBrief}).composition};
 const restored=generate({...input,aiPrimaryDraft:legacy});
 assert.equal(restored.primary.status,'ready');
 assert.equal(figureCount(restored.html),gallery.length);
 assert.equal(PRIMARY_GALLERY_LIMIT,8);
 assert.equal(generate({...next,gallery:next.gallery.slice(1)}).primary.status,'stale');
});

test('canonical mobile hero is used in primary preview/export without a new AI call or snapshot migration',async()=>{
 const {generate,renderAiComposition}=await import('../src/engine/index.js');
 const {primarySourceKey,primaryDesignBrief}=await import('../src/engine/primary-ai-output.js');
 const {readPrimaryEditor,preparePrimaryEdit}=await import('../studio/primary-ai-editor.js');
 const desktop='https://example.test/landscape.jpg', mobile='https://example.test/portrait.jpg';
 const input={...raw,images:{hero:desktop,heroMobile:mobile,heroAlt:'Sculpture'}};
 const withoutMobile=normalizeProject({...input,images:{hero:desktop,heroAlt:'Sculpture'}});
 const project=normalizeProject(input);
 let calls=0;
 const r=await generatePrimaryComposition(input,{endpoint,fetch:async(_,init)=>{
  calls++;
  const {brief}=JSON.parse(init.body);
  assert.deepEqual(brief.content.hero,{role:'image',alt:'Sculpture'});
  const elements=brief.requiredKeys.map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':key==='hero'?'image':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1,...(key==='hero'?{style:{imageRatio:'16/9',mobileImageRatio:'3/4'}}:{})}));
  return new Response(JSON.stringify({design:{source:'ai',composition:{sections:[{id:'intro',purpose:'Offer',elements}]}}}));
 }});
 assert.equal(calls,1);
 assert.equal(r.status,'ready');
 const picture='<picture><source media="(max-width:700px)" srcset="'+mobile+'"><img src="'+desktop+'" alt="Sculpture" loading="lazy"></picture>';
 assert.ok(r.document.html.includes(picture));
 assert.equal(r.snapshot.content.hero.mobileSrc,mobile);
 const {content,...snapshot}=r.snapshot;
 const active=generate({...input,aiPrimaryDraft:snapshot});
 assert.equal(active.primary.status,'ready');
 assert.ok(active.html.includes(picture));
 assert.equal(active.exported.aiPrimaryDraft.content,undefined);
 assert.equal(generate(JSON.parse(JSON.stringify(active.exported))).html,active.html);
 const changed=generate({...active.exported,images:{...input.images,heroMobile:'https://example.test/new-mobile.jpg'}});
 assert.equal(changed.primary.status,'ready');
 assert.match(changed.html,/srcset="https:\/\/example\.test\/new-mobile\.jpg"/);
 for(const version of [1,2]){
  assert.equal(primarySourceKey(project,version),primarySourceKey(withoutMobile,version));
  const legacy={...snapshot,version,sourceKey:primarySourceKey(withoutMobile,version)};
  assert.ok(generate({...input,aiPrimaryDraft:legacy}).html.includes(picture));
 }
 const edit=readPrimaryEditor(active.exported);
 assert.equal(edit.content.hero.mobileSrc,mobile);
 const edited=preparePrimaryEdit(active.exported,active.exported.aiPrimaryDraft,{...edit,content:{...edit.content,hero:{...edit.content.hero,alt:'Portrait of sculpture'}}});
 assert.match(generate(edited).html,/alt="Portrait of sculpture"/);
 assert.equal(edited.images.heroMobile,mobile);
 const brief=primaryDesignBrief(project,{version:2});
 for(const unsafe of ['javascript:alert(1)','https://example.test/valid.webp 1x, https://evil.test/image.webp 2x','https://example.test/bad.webp,']){
  const value={...brief.content,hero:{...brief.content.hero,mobileSrc:unsafe}};
  const rendered=renderAiComposition(snapshot.composition,value);
  assert.doesNotMatch(rendered.html,/<picture>/);
  assert.match(rendered.html,/src="https:\/\/example\.test\/landscape\.jpg"/);
 }
});
