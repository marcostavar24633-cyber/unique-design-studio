import test from 'node:test';
import assert from 'node:assert/strict';
import {createComponentSession} from '../studio/ai-component-session.js';
const fixture=()=>({content:{title:'Original'},composition:{sections:[{id:'hero',purpose:'Hero',elements:[{role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1}]}]}});
test('apply one variant preserving content',async()=>{
 let draft=fixture(), count=0;
 const original=draft;
 const session=createComponentSession({getDraft:()=>draft,applyDraft:next=>{draft=next;count++;},request:async()=>({styles:[{fontSize:48}]})});
 assert.equal((await session.generate('hero',0,'')).variants.length,1);
 assert.equal(session.apply(0),true);
 assert.equal(session.apply(0),false);
 assert.equal(count,1);
 assert.equal(draft.content,original.content);
 assert.equal(draft.composition.sections[0].elements[0].style.fontSize,48);
});
test('project switch during request discards result',async()=>{
 let draft=fixture(), resolve;
 const session=createComponentSession({getDraft:()=>draft,applyDraft:()=>assert.fail('stale application'),request:()=>new Promise(r=>{resolve=r;})});
 const pending=session.generate('hero',0,'');
 draft=fixture();
 resolve({styles:[{fontSize:48}]});
 assert.equal((await pending).reason,'stale-draft');
 assert.equal(session.apply(0),false);
});
test('new request supersedes old request',async()=>{
 const draft=fixture(), pending=[];
 const session=createComponentSession({getDraft:()=>draft,applyDraft:()=>{},request:()=>new Promise(r=>pending.push(r))});
 const first=session.generate('hero',0,'first'), second=session.generate('hero',0,'second');
 pending[1]({styles:[{fontSize:48}]});
 assert.equal((await second).source,'ai');
 pending[0]({styles:[{fontSize:40}]});
 assert.equal((await first).reason,'stale-draft');
 assert.equal(session.apply(0),true);
});
