import test from 'node:test';
import assert from 'node:assert/strict';
import {createSitePageSession} from '../src/engine/site-page-session.js';
const initial = () => [{path:'/',project:{title:'Home'}},{path:'/about/',project:{title:'About'}}];
test('switching pages preserves unsaved drafts and isolates snapshots',()=>{
 const source=initial(), session=createSitePageSession(source);
 const state=session.select('/about/',{title:'Edited home'});
 assert.equal(state.pages[0].project.title,'Edited home');
 assert.equal(state.activePath,'/about/');
 state.pages[0].project.title='External mutation';
 const back=session.select('/',{title:'Edited about'});
 assert.equal(back.pages[0].project.title,'Edited home');
 assert.equal(back.pages[1].project.title,'Edited about');
 assert.equal(source[0].project.title,'Home');
});
test('rename and remove active page preserve valid selection',()=>{
 const session=createSitePageSession(initial(),'/about/');
 assert.equal(session.edit({type:'rename',path:'/about/',newPath:'/team/'},{title:'Team'}).activePath,'/team/');
 assert.equal(session.edit({type:'remove',path:'/team/'},{title:'Team'}).activePath,'/');
});
test('invalid actions leave the session unchanged',()=>{
 const session=createSitePageSession(initial());
 const before=session.snapshot();
 assert.throws(()=>session.select('/missing/',{title:'Draft'}),TypeError);
 assert.throws(()=>session.edit({type:'remove',path:'/'},{title:'Draft'}),TypeError);
 assert.deepEqual(session.snapshot(),before);
});

test('adding a page preserves the current draft and rejects route collisions',()=>{
 const session=createSitePageSession(initial());
 const next=session.edit({type:'add',newPath:'/contact/',label:'Contact',project:{title:'Contact'}},{title:'Edited home'});
 assert.equal(next.pages.length,3);
 assert.equal(next.pages[0].project.title,'Edited home');
 assert.equal(next.pages[2].path,'/contact/');
 assert.equal(next.activePath,'/');
 assert.throws(()=>session.edit({type:'add',newPath:'/contact/',project:{}},{title:'Other'}),TypeError);
 assert.deepEqual(session.snapshot(),next);
});
