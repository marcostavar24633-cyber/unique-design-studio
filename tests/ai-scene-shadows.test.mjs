import test from 'node:test';
import assert from 'node:assert/strict';
import {configureSceneShadows} from '../src/engine/ai-scene-shadows.js';
test('only key light casts bounded shadows outside economy',()=>{
 const renderer={shadowMap:{}},mesh={},mapSize={x:512,y:512,set(x,y){this.x=x;this.y=y;}};
 const key={shadow:{mapSize}},fill={shadow:{mapSize:{...mapSize}}};
 assert.equal(configureSceneShadows({PCFSoftShadowMap:2},renderer,[{},key,fill],[mesh],'balanced'),true);
 assert.equal(key.castShadow,true);assert.equal(fill.castShadow,false);assert.equal(mapSize.x,1024);assert.equal(mesh.receiveShadow,true);
 assert.equal(configureSceneShadows({},renderer,[{},key,fill],[mesh],'economy'),false);
 assert.equal(key.castShadow,false);assert.equal(mesh.receiveShadow,false);
});
