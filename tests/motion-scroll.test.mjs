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
  const element = {parentElement:{}, style:{setProperty() {}}, closest:()=>null, classList};
  const document = {documentElement:{classList}, querySelectorAll: selector => selector === '[data-reveal]' ? [element] : []};
  const media = {matches:false, addEventListener(type, cb) { this.sync = cb; }};
  const observers = [];
  class IntersectionObserver {
    constructor(callback, options) { Object.assign(this,{callback,options}); observers.push(this); }
    observe(target) { if (fail) throw new Error('observe failed'); this.target = target; }
    disconnect() { this.closed = true; }
    intersect(isIntersecting) { this.callback([{target:this.target,isIntersecting}],this); }
  }
  runInNewContext(runtime,{document,matchMedia:()=>media,IntersectionObserver});
  return {classes,media,observers};
}

test('reveal responds to motion preference changes and ignores stale callbacks',()=>{
  const {classes,media,observers} = setup();
  assert.ok(classes.has('js-reveal'));
  assert.equal(observers[0].options.threshold,0);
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
