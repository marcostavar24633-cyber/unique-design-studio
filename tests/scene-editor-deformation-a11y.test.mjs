import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
test('repeated deformation controls have distinct accessible names',()=>{
 const source=readFileSync(new URL('../studio/scene-editor.js',import.meta.url),'utf8');
 assert.ok(source.includes("slider.setAttribute('aria-label',\`${name}, эффект ${index+1}\`)".replaceAll('\\','')));
 assert.ok(source.includes("remove.setAttribute('aria-label',\`Удалить ${name}, эффект ${index+1}\`)".replaceAll('\\','')));
});
