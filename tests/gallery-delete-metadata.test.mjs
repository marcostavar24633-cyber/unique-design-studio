import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const source = readFileSync(new URL('../studio/studio.js', import.meta.url), 'utf8');
const remove = vm.runInNewContext('('+source.slice(source.indexOf('function removeIndexedEntry('),source.indexOf('function reorderIndexedEntries('))+')');
test('gallery deletion shifts crop and mobile indices',()=>{
 const array=['a','b','c']; remove(array,1); assert.deepEqual(array,['a','c']);
 const object={0:'a',2:'c',4:'e',mode:'custom'}; remove(object,1); assert.deepEqual(object,{0:'a',1:'c',3:'e',mode:'custom'});
 remove(object,-1); assert.deepEqual(object,{0:'a',1:'c',3:'e',mode:'custom'});
});
