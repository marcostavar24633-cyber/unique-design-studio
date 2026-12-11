import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzePage } from '../src/engine/site-analysis.js';

test('short standalone H1 is recognized as hero', () => {
  const page = analyzePage({ html: '<html><body><main><h1>Studio</h1><p>Interior design services for private homes.</p></main></body></html>' });
  assert.ok(page.structure.order.includes('hero'));
});
