import test from 'node:test';
import assert from 'node:assert/strict';
import {editSitePages} from '../src/engine/site-page-management.js';
const home=()=>[{path:'/',project:{title:'Home',services:[{title:'One'}]}}];
test('add, duplicate, rename, label and remove pages without mutating input',()=>{
 const original=home();
 let pages=editSitePages(original,{type:'add',newPath:'/about/',project:{title:'About'}});
 pages=editSitePages(pages,{type:'duplicate',path:'/',newPath:'/copy/'});
 pages[2].project.services[0].title='Changed';
 assert.equal(original[0].project.services[0].title,'One');
 pages=editSitePages(pages,{type:'rename',path:'/copy/',newPath:'/services/'});
 pages=editSitePages(pages,{type:'label',path:'/services/',label:'Services'});
 assert.equal(pages[2].label,'Services');
 pages=editSitePages(pages,{type:'remove',path:'/about/'});
 assert.deepEqual(pages.map(p=>p.path),['/','/services/']);
 assert.equal(original.length,1);
});
test('rejects unsafe routes, collisions and homepage deletion',()=>{
 for(const action of [{type:'remove',path:'/'},{type:'rename',path:'/',newPath:'/home/'},{type:'duplicate',path:'/',newPath:'/'},{type:'add',newPath:'/../',project:{}}]) assert.throws(()=>editSitePages(home(),action),TypeError);
});
