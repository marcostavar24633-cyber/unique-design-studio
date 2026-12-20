import test from 'node:test';
import assert from 'node:assert/strict';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
const base={html:'<main><section id="ai-intro"></section></main>',css:''},composition={sections:[{id:'intro'}]};
test('renders only validated SVG and reduced-motion-aware CSS',()=>{
 const result=renderEnrichment(base,composition,{graphic:{source:'ai',svg:'<script>bad</script>',scene:{width:100,height:100,shapes:[{type:'circle',cx:50,cy:50,r:20}]}},animation:{source:'ai',effects:[{sectionId:'intro',trigger:'enter',duration:400,delay:0,translateY:12,opacity:0.5,scale:1}]}});
 assert.match(result.html,/<circle/);assert.doesNotMatch(result.html,/<script/);assert.match(result.css,/prefers-reduced-motion:no-preference/);
});
test('invalid optional assets preserve base design',()=>{
 const result=renderEnrichment(base,composition,{graphic:{source:'ai',scene:{}},animation:{source:'ai',effects:[{sectionId:'unknown'}]}});
 assert.equal(result.html,base.html);assert.equal(result.warnings.length,2);
});
test('element effects stay inside validated section children',()=>{
 const effect={sectionId:'intro',trigger:'enter',duration:400,delay:0,translateY:12,opacity:0.5,scale:1};
 const result=renderEnrichment(base,{sections:[{id:'intro',elements:[{}]}]},{animation:{source:'ai',effects:[effect,{...effect,elementIndex:0},{...effect,elementIndex:1}]}});
 assert.match(result.css,/#ai-intro > .ai-element:nth-child\(1\)/);
 assert.doesNotMatch(result.css,/nth-child\(2\)/);
});
