import test from 'node:test';
import assert from 'node:assert/strict';
import {createVisionProvider} from '../scripts/vision-provider.mjs';
test('sends two images to configured provider',async()=>{
 const request=createVisionProvider({endpoint:'https://example.test/v1/chat/completions',model:'vision',apiKey:'test',fetchImpl:async(url,options)=>{
 const body=JSON.parse(options.body);assert.equal(body.messages[0].content.filter(x=>x.type==='image_url').length,2);assert.equal(options.redirect,'error');
 return {ok:true,json:async()=>({choices:[{message:{content:'{"scores":{}}'}}]})};
 }});
 assert.deepEqual(await request({prompt:'Review',images:['desktop','mobile'].map(viewport=>({viewport,image:'data:image/png;base64,YQ=='}))}),{scores:{}});
});
test('rejects insecure provider endpoint',()=>assert.throws(()=>createVisionProvider({endpoint:'http://example.test',model:'vision',apiKey:'test'})));
