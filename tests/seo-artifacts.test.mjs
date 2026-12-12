import test from 'node:test';
import assert from 'node:assert/strict';
import {createSeoArtifacts} from '../src/engine/seo-artifacts.js';

test('creates escaped sitemap and robots.txt from canonical HTTPS origin',()=>{
 const result=createSeoArtifacts({origin:'https://example.com/',paths:['/','/services','/services'],disallow:['/admin']});
 assert.deepEqual(result.urls,['https://example.com/','https://example.com/services']);
 assert.match(result.files['sitemap.xml'],/<loc>https:\/\/example\.com\/services<\/loc>/);
 assert.match(result.files['robots.txt'],/Disallow: \/admin/);
 assert.match(result.files['robots.txt'],/Sitemap: https:\/\/example\.com\/sitemap\.xml/);
});
test('rejects unsafe origins and URL paths',()=>{
 assert.throws(()=>createSeoArtifacts({origin:'http://example.com'}),TypeError);
 assert.throws(()=>createSeoArtifacts({origin:'https://example.com/path'}),TypeError);
 assert.throws(()=>createSeoArtifacts({origin:'https://example.com',paths:['//evil.example']}),TypeError);
 assert.throws(()=>createSeoArtifacts({origin:'https://example.com',paths:['/../private']}),TypeError);
 assert.throws(()=>createSeoArtifacts({origin:'https://example.com',paths:['/search?q=x']}),TypeError);
});
test('escapes XML-sensitive path characters by rejecting them',()=>{
 assert.throws(()=>createSeoArtifacts({origin:'https://example.com',paths:['/<script>']}),TypeError);
});
