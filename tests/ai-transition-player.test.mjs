import test from 'node:test';
import assert from 'node:assert/strict';
import {appendTransitionPlayer} from '../src/engine/ai-transition-player.js';
import {sceneImportMap} from '../src/engine/scene-player.js';

test('flat pages remain unchanged',()=>{
 const html='<section>Flat</section>';
 assert.equal(appendTransitionPlayer(html),html);
});
test('spatial export includes one self-contained player and one import map',()=>{
 const html='<div data-ai-transition-geometry="{}"></div>';
 const output=appendTransitionPlayer(html);
 assert.equal(appendTransitionPlayer(output),output);
 assert.equal(output.split(sceneImportMap).length,2);
 assert.match(output,/function transitionMesh\(/);
 assert.match(output,/function mountPageTransitions\(/);
 assert.match(output,/pagehide/);
 const source=output.match(/<script type="module" data-uds-transition-player>([\s\S]*?)<\/script>/)[1];
 assert.doesNotThrow(()=>new Function(source.replace('import * as THREE from "three";','')));
});
test('existing scene import map is reused',()=>{
 const html=sceneImportMap+'<div data-ai-transition-geometry="{}"></div>';
 assert.equal(appendTransitionPlayer(html).split(sceneImportMap).length,2);
});
