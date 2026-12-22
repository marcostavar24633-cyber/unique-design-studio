import test from 'node:test';
import assert from 'node:assert/strict';
import { generate } from '../src/engine/index.js';
import { longProject, aiFixture } from './performance-fixtures.mjs';
import { measureExport, budgetFindings, labFindings, LAB_BUDGET } from './performance-budget.mjs';

test('content-rich original design is not rejected for its raw HTML length',()=>{
 const r=generate(longProject());
 assert.deepEqual(r.audit.errors,[]);
 assert.ok(r.html.length>60_000,'fixture must exceed former character limit');
 const metrics=measureExport(r.html);
 assert.equal(metrics.utf8,Buffer.byteLength(r.html));
 assert.deepEqual(budgetFindings(metrics),[]);
 const ai=aiFixture();
 assert.deepEqual(budgetFindings(measureExport(ai)),[]);
 assert.match(ai,/id="ai-details"/);
 assert.match(ai,/href="#ai-details"/);
 assert.doesNotMatch(ai,/mailto:/);
});
test('excessive compressed CSS and JavaScript fail independently; JSON-LD is not executable JS',()=>{
 // Deterministic incompressible-ish fixture data, not a real script.
 let v=7171;const noise=Array.from({length:150000},()=>{v=(Math.imul(v,1664525)+1013904223)>>>0;return String.fromCharCode(33+v%90)}).join('');
 const css=measureExport('<style>'+noise+'</style>');
 const js=measureExport('<script>'+noise+'</script>');
 assert.ok(budgetFindings(css).some(f=>f.key==='style'));
 assert.ok(budgetFindings(js).some(f=>f.key==='script'));
 assert.ok(measureExport('<script type="application/ld+json">'+noise+'</script>').script<100);
 assert.ok(budgetFindings({}).length===3);
});
test('laboratory median suppresses one noisy runner, does not waive missing or repeated bad measurements',()=>{
 const good={lcpMs:1000,cls:.02,blockingMs:80,interactionMs:50,loadMs:1700};
 assert.deepEqual(labFindings([good,good,{...good,lcpMs:9000}]),[]);
 assert.ok(labFindings([good,{...good,cls:.7},{...good,cls:.9}]).some(f=>f.key==='cls'));
 assert.ok(labFindings([good,good,{...good,lcpMs:null}]).some(f=>f.key==='lcpMs'));
 assert.equal(labFindings([]).length,Object.keys(LAB_BUDGET).length);
});
