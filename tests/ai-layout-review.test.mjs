import test from 'node:test';
import assert from 'node:assert/strict';
import {leadingFix, correctTypography, improvesLayout, renderDraft, smallTouchTarget, clippedContent} from '../studio/ai-layout-review.js';
const composition={sections:[{id:'intro',purpose:'Offer',elements:[
  {role:'heading',contentKey:'title',column:1,span:12,row:1,mobileOrder:1,style:{fontSize:64,mobileFontSize:56,lineHeight:120}}
]}]};
const issue={sectionId:'intro',elementIndex:0,width:320,code:'heading',fix:{mobileFontSize:28}};
test('responsive repair preserves the desktop size and original draft',()=>{
  const edited=correctTypography(composition,[issue]);
  assert.equal(composition.sections[0].elements[0].style.mobileFontSize,56);
  assert.deepEqual(edited.sections[0].elements[0].style,{fontSize:64,mobileFontSize:28,lineHeight:120});
  const {html}=renderDraft({composition:edited,content:{title:'Offer'}});
  assert.match(html,/line-height:1\.2;/);
  assert.match(html,/--ai-mobile-size:28px/);
});
test('a fix must reduce findings without introducing a different regression',()=>{
  const before=[issue,{...issue,width:390}];
  assert.ok(improvesLayout(before,[issue]));
  assert.ok(!improvesLayout(before,before));
  assert.ok(!improvesLayout(before,[{...issue,code:'clip'}]));
  assert.ok(!improvesLayout(before,[{...issue,width:768}]));
});

test('mobile target comfort checks both dimensions',()=>{
  assert.equal(smallTouchTarget({width:120,height:24}),true);
  assert.equal(smallTouchTarget({width:24,height:60}),true);
  assert.equal(smallTouchTarget({width:44,height:44}),false);
  assert.equal(smallTouchTarget({width:120,height:48}),false);
});

test('layout detects vertical clipping but permits vertical scrolling',()=>{
  const box={scrollWidth:100,clientWidth:100,scrollHeight:160,clientHeight:100};
  assert.equal(clippedContent(box,{overflowY:'hidden'}),true);
  assert.equal(clippedContent(box,{overflowY:'clip'}),true);
  assert.equal(clippedContent(box,{overflowY:'auto'}),false);
  assert.equal(clippedContent({...box,scrollWidth:120},{overflowY:'visible'}),true);
  assert.equal(clippedContent({...box,scrollHeight:101},{overflowY:'hidden'}),false);
});

test('refinement cannot increase repeated findings while reducing total count',()=>{
  const before=[issue,{...issue,width:390},{...issue,width:768}];
  assert.equal(improvesLayout(before,[issue,issue]),false);
  assert.equal(improvesLayout(before,[issue,{...issue,width:390}]),true);
  assert.equal(improvesLayout([issue,issue,{...issue,width:390}],[issue,issue]),true);
});

test('repair tight mobile leading without overwriting authored desktop typography',()=>{
  const draft=structuredClone(composition);
  const el=draft.sections[0].elements[0];
  Object.assign(el,{role:'text',contentKey:'body',style:{lineHeight:175,mobileLineHeight:105}});
  const edited=correctTypography(draft,[{...issue,code:'leading',fix:leadingFix(700)}]);
  assert.deepEqual(edited.sections[0].elements[0].style,{lineHeight:175,mobileLineHeight:150});
  assert.equal(el.style.mobileLineHeight,105);
  assert.deepEqual(leadingFix(701),{lineHeight:150});
  const {html}=renderDraft({composition:edited,content:{body:'Content'}});
  assert.match(html,/--ai-mobile-leading:1\.5/);
});

test('pixel evidence warning cannot be replaced with a different warning as a repair',()=>{
  const transparent={...issue,code:'photo-pixels',message:'transparent',fix:undefined};
  const uniform={...transparent,message:'uniform'};
  assert.equal(improvesLayout([issue,transparent],[uniform]),false);
});
