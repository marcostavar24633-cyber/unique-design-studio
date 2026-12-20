import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {effectsScript} from '../src/engine/effects.js';

function setup(effect) {
  const fine = Object.assign(new EventTarget(), {matches:true});
  const reduced = Object.assign(new EventTarget(), {matches:false});
  const card = new EventTarget(), window = new EventTarget();
  const values = new Map(), pending = new Map();
  let reads = 0, id = 0;
  card.style = {setProperty:(key,value)=>values.set(key,value), removeProperty:key=>values.delete(key)};
  card.getBoundingClientRect = () => {
    reads++;
    return {left:20,top:10,width:100,height:100};
  };
  runInNewContext(effectsScript({card:effect}), {
    window, document:{querySelectorAll:()=>[card]},
    matchMedia:query=>query.includes('hover') ? fine : reduced,
    requestAnimationFrame:cb=>{pending.set(id,cb);return id++;},
    cancelAnimationFrame:key=>pending.delete(key)
  });
  const move = (clientX = 120, pointerType = 'mouse') =>
    card.dispatchEvent(Object.assign(new Event('pointermove'), {clientX,clientY:10,pointerType}));
  const flush = () => {
    for (const [key,cb] of pending) {pending.delete(key);cb();}
    return reads;
  };
  return {move,flush,card,window,values,pending,fine,reduced};
}

test('pointer effects use latest coordinates and one layout read per frame',()=>{
  for (const [effect,key,value] of [
    ['spotlight','--mx','100%'],['border-glow','--my','0%'],['tilt-depth','--tilt-y','3.5deg'],
    ['inner-parallax','--hy','0.000'],['holo','--hx','1.000'],['magnetic','--mgx','4px']
  ]) {
    const {move,flush,values,card,pending} = setup(effect);
    move(20);move(200);
    assert.equal(pending.size,1);
    assert.equal(flush(),1);
    assert.equal(values.get(key),value);
    move();
    card.dispatchEvent(new Event('pointerleave'));
    assert.equal(flush(),1);
    assert.equal(values.size,0);
  }
});

test('touch, pointer cancellation, blur and changing input preferences clear effects',()=>{
  const {move,flush,values,card,window,pending,fine,reduced} = setup('tilt-depth');
  move(90,'touch');
  assert.equal(flush(),0);
  for (const [target,event] of [[card,'pointercancel'],[window,'blur']]) {
    move();flush();
    target.dispatchEvent(new Event(event));
    assert.equal(values.size,0);
  }
  for (const media of [fine,reduced]) {
    move();flush();
    assert.equal(values.size,2);
    move();
    media.matches = !media.matches;
    media.dispatchEvent(new Event('change'));
    move();
    assert.equal(pending.size,0);
    assert.equal(values.size,0);
    media.matches = !media.matches;
    media.dispatchEvent(new Event('change'));
  }
  move();flush();
  assert.equal(values.size,2);
});

test('export emits only the selected card formula',()=>{
  const glow = effectsScript({card:'spotlight'});
  assert.match(glow,/--mx/);
  assert.doesNotMatch(glow,/--tilt-x|--mgx|--hx/);
  assert.doesNotMatch(effectsScript({card:'magnetic'}),/--mx|--tilt-y/);
});
