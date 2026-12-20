import test from 'node:test';
import assert from 'node:assert/strict';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
const scene={background:'#ffffff',camera:[0,0,5],objects:[{geometry:'sphere',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#123456',roughness:0.4,metalness:0.2}]};
test('projects scene to safe static SVG',()=>{assert.match(renderSceneFallback(scene),/<circle cx="240" cy="160"/);assert.doesNotMatch(renderSceneFallback({...scene,camera:[0,5,0]}),/NaN|Infinity/);});
test('rejects invalid scene',()=>assert.throws(()=>renderSceneFallback({...scene,background:'<script>'})));
