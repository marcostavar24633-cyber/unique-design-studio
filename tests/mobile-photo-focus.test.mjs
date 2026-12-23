import test from 'node:test';
import assert from 'node:assert/strict';
import {detailProfile,mobileCrop,recordMobileCrop,proposeMobileCrops} from '../studio/mobile-photo-focus.js';
import {correctTypography,improvesLayout} from '../studio/ai-layout-review.js';
import {validateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';

function sample(draw){
 const pixels=new Uint8ClampedArray(32*32*4);
 for(let y=0;y<32;y++)for(let x=0;x<32;x++){
  const value=draw(x,y);
  pixels.set([value,value,value,255],4*(y*32+x));
 }
 return detailProfile(pixels,32);
}
const right=sample((x,y)=>x>23&&x<30&&y>=10&&y<22?200:20);
const crop=(point='50% 50%')=>mobileCrop(right,16/9,3/4,point);
const widths=[320,375,390];
const key=JSON.stringify(['hero',0]);
const entry={role:'image',contentKey:'hero',column:1,span:12,row:1,mobileOrder:1};
const input=(style,role='image')=>({sections:[{id:'hero',purpose:'Detail',elements:[{...entry,role,style}]}]});
test('a strong isolated detail is recovered on the cropped axis, even at 0%',()=>{
 const x=crop();
 assert.deepEqual(x.fix,{mobileFocalX:100});
 assert.equal(x.current,0);
 assert.equal(crop('100% 50%').current,1);
 const top=sample((x,y)=>y>=2&&y<=6&&x>9&&x<23?255:18);
 assert.deepEqual(mobileCrop(top,.75,1.8,'50% 50%').fix,{mobileFocalY:0});
 assert.equal(mobileCrop(top,.75,1.8,'50% 0%').fix,null);
});
test('do not pan for blank photos, noise, opposing details, tiny or moderate crops',()=>{
 assert.equal(sample(()=>24),null);
 assert.equal(sample(x=>x*5),null);
 assert.equal(sample((x,y)=>x===19&&y===4?255:0),null);
 const split=sample((x,y)=>(x<6||x>25)&&y>=10&&y<22?225:10);
 assert.equal(mobileCrop(split,2,.75,'50% 50%').fix,null);
 assert.equal(mobileCrop(right,2,1.2,'50% 50%'),null);
 assert.equal(mobileCrop(right,8,.35,'50% 50%'),null);
 assert.equal(crop('35% 50%').fix,null);
 assert.equal(crop('left top'),null);
 assert.equal(mobileCrop(null,2,.75,'50% 50%'),null);
});
test('framing needs agreement across widths, measured improvement and no new issues',()=>{
 const before=[];
 for(const w of widths.slice(0,2))recordMobileCrop(before,key,w,crop());
 proposeMobileCrops(before,widths);
 assert.equal(before.length,0);
 recordMobileCrop(before,key,390,crop());
 proposeMobileCrops(before,widths);
 assert.equal(before.length,1);
 const after=[];
 for(const w of widths.slice(0,2))recordMobileCrop(after,key,w,crop('100% 50%'));
 assert.equal(improvesLayout(before,after),false);
 recordMobileCrop(after,key,390,crop());
 assert.equal(improvesLayout(before,after),false);
 recordMobileCrop(after,key,390,crop('100% 50%'));
 assert.equal(improvesLayout(before,after),true);
 after.push({code:'clip',width:320});
 assert.equal(improvesLayout(before,after),false);
});
test('only bounded numerical phone focal values survive validation and export',()=>{
 for(const bad of [-1,101,12.5,'100','0%;color:red',null]){
  assert.equal(validateAiComposition(input({mobileFocalX:bad})).valid,false);
 }
 assert.equal(validateAiComposition(input({mobileFocalY:40},'heading')).valid,false);
 const original=input({imageRatio:'16/9',mobileImageRatio:'3/4',focalY:41});
 const edited=correctTypography(original,[{sectionId:'hero',elementIndex:0,fix:{mobileFocalX:0}}]);
 assert.equal(original.sections[0].elements[0].style.mobileFocalX,undefined);
 const {html}=renderAiComposition(edited,{hero:{src:'https://example.test/hero.webp',alt:'Detail'}});
 assert.match(html,/--ai-mobile-position:0% 41%/);
 assert.match(html,/--ai-image-position:50% 41%/);
});
