import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/engine/index.js';
import {exportDepthStatus} from '../studio/export-depth.js';

test('ordinary export distinguishes CSS relief from an interactive gallery',()=>{
 const p={brand:'Light',niche:'Фотограф',architecture:'immersive',title:'3D photo-view WebGLRenderer'};
 assert.match(exportDepthStatus(generate({...p,surfaceDepth:'off'}).html),/нет встроенной/);
 assert.match(exportDepthStatus(generate({...p,surfaceDepth:'spatial'}).html),/CSS-рельеф/);
 assert.match(exportDepthStatus('<div class="photo-view"></div><script>new T.WebGLRenderer({})</script>'),/вращаемая/);
});
