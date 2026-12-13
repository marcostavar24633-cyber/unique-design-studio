import test from 'node:test';
import assert from 'node:assert/strict';
import {createSiteZip} from '../src/engine/site-zip.js';
test('ZIP stores UTF-8 payload and valid CRC32 with central directory',()=>{
 const bytes=createSiteZip({'index.html':'123456789','pages/about.html':'Привет'});
 const v=new DataView(bytes.buffer);
 assert.equal(v.getUint32(0,true),0x04034b50);
 assert.equal(v.getUint32(14,true),0xcbf43926);
 assert.equal(new TextDecoder().decode(bytes.slice(40,49)),'123456789');
 const end=bytes.length-22;
 assert.equal(v.getUint32(end,true),0x06054b50);
 assert.equal(v.getUint16(end+10,true),2);
 assert.equal(v.getUint32(v.getUint32(end+16,true),true),0x02014b50);
});
test('rejects unsafe archive entries',()=>{
 for(const name of ['../secret','/absolute','a/../b','a//b','a:bad']) assert.throws(()=>createSiteZip({[name]:'x'}),TypeError);
 assert.throws(()=>createSiteZip({}),TypeError);
});

test('ZIP size limit includes headers and central directory',()=>{
 const limit=64*1024*1024;
 assert.throws(()=>createSiteZip({'a':new Uint8Array(limit-99)}),RangeError);
 assert.throws(()=>createSiteZip({'a':new Uint8Array(limit-101),'b':'x'}),RangeError);
});
