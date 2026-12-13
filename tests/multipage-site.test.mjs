import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMultipageSite} from '../src/engine/multipage-site.js';
import {full} from './helpers.mjs';
test('exports homepage and nested pages with matching canonical URLs',()=>{
 const result=generateMultipageSite({origin:'https://example.com',pages:[{path:'/',project:full},{path:'/services/',project:{...full,title:'Services'}}]});
 assert.ok(result.files['index.html'].includes('href="https://example.com/"'));
 assert.ok(result.files['services/index.html'].includes('href="https://example.com/services/"'));
 assert.ok(result.files['sitemap.xml'].includes('https://example.com/services/'));
 assert.equal(result.pages.length,2);
});
test('rejects duplicate, unsafe and missing homepage routes',()=>{
 for(const paths of [['/','/'],['/','/../'],['/services/']]) assert.throws(()=>generateMultipageSite({pages:paths.map(path=>({path,project:full}))}),TypeError);
});
test('offline export does not invent a public origin',()=>{
 const result=generateMultipageSite({pages:[{path:'/',project:full}]});
 assert.ok(!result.files['sitemap.xml']);
 assert.ok(!result.files['index.html'].includes('rel="canonical"'));
});
