import test from 'node:test';
import assert from 'node:assert/strict';
import { detailedBands, preservesFirstScreen, rankDirections, compareDirections } from '../studio/ai-ranking.js';

const view = {width:390,heading:true,action:true,shot:{bands:4}};
const option = (name, issues=[], first=view) => ({name,issues,views:[first,{...view,width:1280}]});

test('overflow takes priority over photo hints and ties retain niche order',()=>{
  const results = [option('overflow',[{code:'overflow'}]),option('photo',[{code:'photo'},{code:'photo'}]),option('a'),option('b')];
  assert.deepEqual(rankDirections(results).map(r=>r.name),['a','b','photo','overflow']);
});
test('image detail only breaks ties if every rasterization succeeded',()=>{
  const sparse = option('sparse',[],{...view,shot:{bands:1}});
  assert.equal(rankDirections([sparse,option('rich')])[0].name,'rich');
  assert.equal(rankDirections([sparse,option('rich'),option('missing',[],{...view,shot:null})])[0].name,'sparse');
});
test('solid fills and repeated edges differ',()=>{
  const bytes = new Uint8ClampedArray(40*100*4);
  assert.equal(detailedBands(bytes,40,100),0);
  for(let i=0;i<bytes.length;i+=8) bytes[i]=255;
  assert.equal(detailedBands(bytes,40,100),10);
});
test('correction cannot push visible content below the fold',()=>{
  for (const field of ['heading','action']) {
    assert.equal(preservesFirstScreen([view],[{...view,[field]:false}]),false);
  }
  assert.ok(preservesFirstScreen([view],[view]));
});
test('crop fix is isolated and rejected when it causes clipping',async()=>{
  const composition={sections:[{id:'hero',purpose:'Фото',elements:[
    {role:'image',contentKey:'photo',row:1,column:1,span:12,mobileOrder:1,style:{imageFit:'cover'}}
  ]}]};
  const crop={sectionId:'hero',elementIndex:0,code:'photo',cropFix:{imageFit:'contain'}};
  for (const clip of [false,true]) {
    const [result]=await compareDirections({},[{composition}],()=>true, async draft =>
      draft.composition.sections[0].elements[0].style.imageFit==='cover' ? [crop,crop] : clip ? [{code:'clip'}] : []);
    assert.equal(result.candidate.composition.sections[0].elements[0].style.imageFit,clip?'cover':'contain');
    assert.equal(composition.sections[0].elements[0].style.imageFit,'cover');
  }
});
