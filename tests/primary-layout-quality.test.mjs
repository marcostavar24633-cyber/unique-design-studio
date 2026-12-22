import test from 'node:test';
import assert from 'node:assert/strict';
import {reviewPrimaryLayout} from '../studio/primary-layout-quality.js';

const fixture=()=>({version:1,projectId:'id',content:{title:'Offer',description:'Original text'},assets:{spatial:{source:'ai'}},composition:{sections:[{id:'intro',purpose:'Offer',elements:[{contentKey:'title',role:'heading',column:1,span:12,row:1,mobileOrder:1},{contentKey:'description',role:'text',column:1,span:12,row:2,mobileOrder:2,style:{fontSize:12,mobileFontSize:12}}]}]}});
const issue={sectionId:'intro',elementIndex:1,width:390,code:'small',fix:{mobileFontSize:16}};
test('auto review uses a single measured repair and preserves content, assets, order and original',async()=>{
 const raw=fixture(),doc={html:'original'},candidate={html:'corrected'};
 let calls=0;
 const r=await reviewPrimaryLayout(raw,doc,{inspect:async()=>++calls===1?[issue]:[],validate:()=>candidate});
 assert.equal(r.layoutQuality.status,'corrected');assert.equal(r.layoutQuality.before,1);assert.equal(r.layoutQuality.after,0);assert.equal(r.layoutQuality.widths.length,7);
 assert.equal(r.document,candidate);assert.equal(r.snapshot.content,raw.content);assert.equal(r.snapshot.assets,raw.assets);
 assert.equal(r.snapshot.composition.sections[0].elements[1].style.mobileFontSize,16);
 assert.equal(raw.composition.sections[0].elements[1].style.mobileFontSize,12);assert.equal(calls,2);
});
test('new defects, no improvement, invalid patch and audit errors preserve the initial result',async()=>{
 for(const next of [[{...issue,code:'clip'}],[issue],null]){
  const raw=fixture(),doc={html:'original'};let calls=0;
  const r=await reviewPrimaryLayout(raw,doc,{inspect:async()=>++calls===1?[issue]:next,validate:()=>({html:'candidate'})});
  assert.equal(r.snapshot,raw);assert.equal(r.document,doc);
 }
 const raw=fixture(),doc={html:'original'};
 assert.equal((await reviewPrimaryLayout(raw,doc,{inspect:async()=>[issue],validate:()=>null})).snapshot,raw);
 assert.equal((await reviewPrimaryLayout(raw,doc,{inspect:async()=>{throw Error('offline')}})).snapshot,raw);
});
test('stale or cancelled review cannot commit a repaired composition',async()=>{
 const raw=fixture(),doc={html:'original'};let current=true,calls=0;
 const r=await reviewPrimaryLayout(raw,doc,{isCurrent:()=>current,inspect:async()=>{if(++calls===2)current=false;return calls===1?[issue]:[]},validate:()=>({html:'candidate'})});
 assert.equal(r.layoutQuality.status,'cancelled');assert.equal(r.snapshot,raw);
 const controller=new AbortController();controller.abort();
 const cancelled=await reviewPrimaryLayout(raw,doc,{signal:controller.signal,inspect:async()=>{throw Error('must not dispatch')}});
 assert.equal(cancelled.layoutQuality.status,'cancelled');
});
