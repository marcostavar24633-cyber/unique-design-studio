import test from 'node:test';
import assert from 'node:assert/strict';
import { changeContent, createDraftHistory } from '../studio/ai-draft.js';

const draft={content:{title:'Title',cta:{label:'Go',href:'#start'},photo:{src:'image.png'},items:['A']}};
test('draft edits retain unrelated content, assets and the original snapshot',()=>{
 const edit=(role,contentKey,text,href)=>changeContent(draft,{role,contentKey},text,href).content;
 assert.equal(edit('heading','title','New').title,'New');
 assert.equal(draft.content.title,'Title');
 assert.deepEqual(edit('image','photo','Описание').photo,{src:'image.png',alt:'Описание'});
 assert.deepEqual(edit('list','items',' A\n\n B ').items,['A','B']);
 assert.deepEqual(edit('action','cta','Заказать','tel:+123456').cta,{label:'Заказать',href:'tel:+123456'});
 assert.throws(()=>edit('action','cta','Test','javascript:void(0)'));
 assert.throws(()=>edit('text','title','  '));
 assert.throws(()=>edit('text','unknown','value'));
});
test('draft history caps undo, resets redo on branch and clears between projects',()=>{
 const h=createDraftHistory();
 for(let i=0;i<35;i++)h.record(i);
 let value=35;
 while(h.canUndo)value=h.step(value,false);
 assert.equal(value,5);
 assert.equal(h.step(value,true),6);
 h.record(6);
 assert.equal(h.canRedo,false);
 h.clear();
 assert.equal(h.canUndo,false);
});
