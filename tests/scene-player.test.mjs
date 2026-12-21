import test from 'node:test';
import assert from 'node:assert/strict';
import {scenePlayerMarkup} from '../src/engine/scene-player.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import {orbitExample} from '../studio/orbit-example.js';

test('export validates scene again, drops untrusted fields and embeds no remote script by default',()=>{
 const scene=orbitExample();
 scene.objects[0].custom='</script><img src=x onerror=alert(1)>';
 const spatial={source:'project',scene};
 const base={html:'<main></main>',css:''};
 const preview=renderEnrichment(base,{},{spatial});
 assert.doesNotMatch(preview.html,/script|onerror/);
 const exported=renderEnrichment(base,{},{spatial},{interactive:true});
 assert.match(exported.html,/data-uds-player/);
 assert.match(exported.html,/fill-rule="evenodd"/);
 assert.doesNotMatch(exported.html,/onerror|alert\(1\)/);
 assert.ok(exported.html.endsWith('</main>'));
 scene.objects[0].color='</script>';
 assert.throws(()=>scenePlayerMarkup(scene));
 assert.deepEqual(renderEnrichment(base,{},{spatial},{interactive:true}).warnings,['Invalid spatial scene']);
});

import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
import {validateScene} from '../src/engine/ai-scene.js';

test('named parts survive history and JSON, support grouping and reject markup',()=>{
 const session=createSceneEditorSession(orbitExample());
 for(const i of [0,1]){
  session.select(i);
  assert.ok(session.update({part:'  Обивка  '}));
 }
 const copy=validateScene(JSON.parse(JSON.stringify(session.snapshot().scene))).scene;
 assert.equal(copy.objects.filter(o=>o.part==='Обивка').length,2);
 assert.match(scenePlayerMarkup(copy),/"part":"Обивка"/);
 for(const part of ['</script>',42,'a'.repeat(65),'\u202e'])assert.equal(session.update({part}),false);
 assert.ok(session.update({part:''}));
 assert.equal(session.snapshot().scene.objects[1].part,undefined);
 session.undo();
 assert.equal(session.snapshot().scene.objects[1].part,'Обивка');
 session.redo();
 assert.equal(session.snapshot().scene.objects[1].part,undefined);
});

test('scene look persists through history and HTML with strict lighting and numeric limits',()=>{
 const session=createSceneEditorSession(orbitExample());
 const look={lighting:'cinematic',exposure:1.75,bloom:.45};
 assert.ok(session.setLook(look));
 session.select(0);
 session.update({color:'#123456'});
 const scene=session.snapshot().scene;
 assert.deepEqual(scene.look,look);
 assert.match(scenePlayerMarkup(scene),/"ambient":0.65/);
 assert.match(scenePlayerMarkup(orbitExample()),/"ambient":1.6/);
 for(const patch of [{lighting:'constructor'},{lighting:'</script>'},{exposure:0},{exposure:3.1},{bloom:-1},{bloom:1.1},{bloom:'1'}]){
  assert.equal(session.setLook({...look,...patch}),false);
 }
 session.undo();
 session.undo();
 assert.equal(session.snapshot().scene.look,undefined);
 session.redo();
 assert.deepEqual(session.snapshot().scene.look,look);
});

test('visitor HTML opts into autoplay while manual standalone exports retain their controls',()=>{
 const scene=orbitExample();
 assert.doesNotMatch(scenePlayerMarkup(scene),/<section data-uds-player data-uds-autoplay/);
 const exported=renderEnrichment({html:'<main></main>',css:''},{},{spatial:{source:'project',scene}},{interactive:true});
 assert.match(exported.html,/<section data-uds-player data-uds-autoplay/);
 assert.match(exported.html,/<button type="button" hidden style="display:none;/);
 assert.match(exported.html,/<svg /);
});
