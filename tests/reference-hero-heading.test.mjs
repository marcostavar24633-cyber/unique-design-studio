import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePage } from '../src/engine/site-analysis.js';
test('primary heading takes precedence over generic product class', () => {
  const page = analyzePage({html:'<html><body><main><section class="product"><h1>Studio furniture</h1><p>Furniture made for your home.</p></section><section class="services"><h2>Services</h2><p>Design and delivery services.</p></section></main></body></html>',url:'https://example.com/'});
  assert.equal(page.structure.order[0],'hero');
  assert.equal(page.structure.hero.heading,'Studio furniture');
});
