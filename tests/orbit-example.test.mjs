import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {orbitExample} from '../studio/orbit-example.js';
import {importSceneProject} from '../src/engine/ai-scene-project.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';

test('downloadable Orbit scene matches editable geometry and keeps its cutout',()=>{
 const file=readFileSync(new URL('../studio/showcase/orbit.json',import.meta.url),'utf8');
 const project=importSceneProject(file);
 assert.ok(project.valid);
 assert.deepEqual(project.scene,JSON.parse(JSON.stringify(orbitExample())));
 assert.match(renderSceneFallback(project.scene),/fill-rule="evenodd"/);
 assert.equal(project.scene.objects[0].holes.length,1);
});
