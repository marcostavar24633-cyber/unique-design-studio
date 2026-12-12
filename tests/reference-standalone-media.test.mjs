import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePage } from '../src/engine/site-analysis.js';
test('standalone media contributes to block visual analysis', () => {
  const page = analyzePage({html:'<html><body><main><h1>Studio</h1><img src="photo.jpg"><video src="intro.mp4"></video></main></body></html>',url:'https://example.com/'});
  assert.ok(page.structure.blocks.some(b=>b.images===1));
  assert.ok(page.structure.blocks.some(b=>b.video===true));
});

test('responsive picture counts as one image', () => {
  const page = analyzePage({html:'<html><body><main><section class="hero"><h1>Studio furniture</h1><picture><source srcset="wide.webp"><img src="photo.jpg"></picture></section></main></body></html>',url:'https://example.com/'});
  assert.equal(page.structure.hero.images,1);
});
