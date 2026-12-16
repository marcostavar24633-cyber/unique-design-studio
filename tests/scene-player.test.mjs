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
