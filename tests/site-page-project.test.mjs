import test from 'node:test';
import assert from 'node:assert/strict';
import {pageDraft,pageSession,projectFromPages} from '../studio/site-page-project.js';
import {exportProject} from '../src/engine/project.js';
import {generateMultipageSite} from '../src/engine/multipage-site.js';

test('editor persists the active route, local SEO and one shared site without nesting drafts',()=>{
  let raw = {id:'sample',title:'Главная',brand:'Light',canonicalUrl:'https://example.com/'};
  const session = pageSession(raw);
  session.edit({type:'duplicate',path:'/',newPath:'/team/'},pageDraft(raw));
  raw = projectFromPages(session.select('/team/',raw),raw);
  raw.title='Команда';
  raw.seoTitle='Люди студии';
  raw.site={footer:{note:'Общий подвал'}};
  raw.accent='#ff5500';
  raw=JSON.parse(JSON.stringify(exportProject(raw)));
  const restored=pageSession(raw);
  assert.equal(restored.snapshot().activePath,'/team/');
  const home=projectFromPages(restored.select('/',pageDraft(raw)),raw);
  assert.equal(home.title,'Главная');
  assert.equal(home.sitePages.pages[0].project,undefined);
  assert.equal(home.sitePages.pages[1].project.sitePages,undefined);
  assert.equal(home.sitePages.pages[1].project.site,undefined);
  const {pages}=pageSession(home).snapshot();
  assert.equal(pages[1].project.accent,home.accent);
  const {files}=generateMultipageSite({pages,origin:'https://example.com'});
  assert.match(files['team/index.html'],/Люди студии/);
  assert.match(files['team/index.html'],/https:\/\/example.com\/team\//);
  for(const name of ['index.html','team/index.html']) assert.match(files[name],/Общий подвал/);
});
test('reject invalid saved routes and recursive page data',()=>{
  for(const project of [null,{sitePages:{}}]) {
    assert.throws(()=>pageSession({sitePages:{activePath:'/',pages:[{path:'/'},{path:'/a/',project}]}}));
  }
  assert.throws(()=>pageSession({sitePages:{activePath:'/unknown/',pages:[{path:'/',project:{}}]}}));
});
