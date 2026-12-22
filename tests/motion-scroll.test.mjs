import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {generate} from '../src/engine/index.js';

const {html} = generate({brand:'Studio', niche:'yoga', title:'Yoga', architecture:'minimal', revealEffect:'clip-left'});
const runtime = html.match(/\(function bindScrollReveal\(highlight\)[\s\S]*?\}\)\(false\)/)[0];

function setup(fail = false) {
  const classes = new Set();
  const classList = {
    add: name => classes.add(name), remove: name => classes.delete(name),
    toggle: (name, value) => value ? classes.add(name) : classes.delete(name)
  };
  let box = {width:100,height:40,top:900,bottom:940,left:0,right:100};
  const element = {parentElement:{}, style:{setProperty() {}}, closest:()=>null, classList,getBoundingClientRect:()=>box};
  const callbacks = new Map(), frames = new Map(), timers = new Map();
  let nextFrame = 0;
  const window = {innerHeight:800,innerWidth:1000,addEventListener:(type,fn)=>callbacks.set(type,fn),
    removeEventListener:(type)=>callbacks.delete(type),requestAnimationFrame:fn=>{frames.set(++nextFrame,fn);return nextFrame;},
    cancelAnimationFrame:id=>frames.delete(id),setInterval:fn=>{timers.set(++nextFrame,fn);return nextFrame;},clearInterval:id=>timers.delete(id)};
  const flush = ()=>{const work=[...frames.values()];frames.clear();work.forEach(fn=>fn());};
  const document = {documentElement:{classList}, querySelectorAll: selector => selector === '[data-reveal]' ? [element] : []};
  const media = {matches:false, addEventListener(type, cb) { this.sync = cb; }};
  const observers = [];
  class IntersectionObserver {
    constructor(callback, options) { Object.assign(this,{callback,options}); observers.push(this); }
    observe(target) { if (fail) throw new Error('observe failed'); this.target = target; }
    disconnect() { this.closed = true; }
    intersect(isIntersecting) { this.callback([{target:this.target,isIntersecting}],this); }
  }
  runInNewContext(runtime,{document,window,matchMedia:()=>media,IntersectionObserver});
  return {classes,media,observers,callbacks,frames,timers,document,flush,place:(top)=>{box={...box,top,bottom:top+40};}};
}

test('reveal responds to motion preference changes and ignores stale callbacks',()=>{
  const {classes,media,observers} = setup();
  assert.ok(classes.has('js-reveal'));
  assert.equal(observers[0].options.threshold,0);
  assert.equal(observers[0].options.rootMargin,'64px 0px 64px 0px');
  observers[0].intersect(true);
  assert.ok(classes.has('is-in'));
  media.matches = true;
  media.sync();
  assert.ok(observers[0].closed);
  assert.ok(!classes.has('js-reveal'));
  media.matches = false;
  media.sync();
  observers[0].intersect(false);
  assert.ok(classes.has('is-in'));
  observers[1].intersect(false);
  assert.ok(!classes.has('is-in'));
});

test('observer failure leaves content visible and keyboard focus bypasses reveal delays',()=>{
  const {classes,observers} = setup(true);
  assert.ok(!classes.has('js-reveal'));
  assert.ok(observers[0].closed);
  assert.match(html,/html\.js-reveal \[data-reveal\]:focus-within\{opacity:1;transform:none;filter:none;clip-path:none;transition:none\}/);
});

test('footer reveals as one group rather than observing flex items separately',()=>{
  const classes=new Set(), marked=[];
  const classList={add:n=>classes.add(n),remove:n=>classes.delete(n)};
  const item={matches:()=>false,querySelector:()=>null,setAttribute:()=>marked.push('item')};
  const box={matches:()=>false,querySelector:()=>null,children:[item],parentElement:{},
    setAttribute:()=>marked.push('box'),style:{setProperty(){}},closest:()=>null,classList};
  const footer={dataset:{},matches:s=>s==='.foot',querySelector:()=>box};
  const document={documentElement:{classList},querySelectorAll:s=>s==='[data-motion-section]'?[footer]:marked.includes('box')?[box]:[]};
  const observed=[];
  class IntersectionObserver {observe(el){observed.push(el);}disconnect(){}}
  const window={addEventListener(){},removeEventListener(){},requestAnimationFrame:()=>1,cancelAnimationFrame(){},setInterval:()=>1,clearInterval(){}};
  runInNewContext(runtime,{document,window,matchMedia:()=>({matches:false,addEventListener(){}}),IntersectionObserver});
  assert.deepEqual(marked,['box']);
  assert.deepEqual(observed,[box]);
  assert.ok(classes.has('js-reveal'));
});

test('viewport recovery reveals a target even if the native observer misses an intersection',()=>{
  const {classes,media,observers,callbacks,frames,flush,place}=setup();
  flush();
  assert.ok(!classes.has('is-in'));
  place(300);
  callbacks.get('scroll')();
  callbacks.get('scroll')();
  assert.equal(frames.size,1);
  flush();
  assert.ok(classes.has('is-in'));
  observers[0].intersect(false);
  assert.ok(classes.has('is-in'),'false callback must not hide a visible box');
  place(900);
  callbacks.get('scroll')();
  flush();
  assert.ok(!classes.has('is-in'),'offscreen recovered blocks remain reversible even without another callback');
  place(400);
  callbacks.get('resize')();
  media.matches=true;
  media.sync();
  assert.equal(frames.size,0);
  assert.equal(callbacks.size,0);
  assert.ok(!classes.has('js-reveal'));
});


test('quiet layout changes recover missed observer entries and stop polling for reduced motion',()=>{
  const {classes,media,observers,frames,timers,document,flush,place}=setup();
  flush();
  observers[0].intersect(false);
  assert.ok(!classes.has('is-in'));
  place(300); // Late font/image layout, no scroll or resize event.
  assert.equal(timers.size,1);
  const tick=[...timers.values()][0];
  document.hidden=true;
  tick();
  assert.equal(frames.size,0);
  document.hidden=false;
  tick();tick();
  assert.equal(frames.size,1);
  flush();
  assert.ok(classes.has('is-in'));
  place(900);
  tick();flush();
  assert.ok(!classes.has('is-in'));
  media.matches=true;media.sync();
  assert.equal(timers.size,0);
  assert.equal(frames.size,0);
});
