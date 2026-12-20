import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/engine/index.js';
import {full} from './helpers.mjs';

test('canonical metadata uses explicit HTTPS page URL', () => {
  const result = generate({...full, canonicalUrl:'https://example.com/services/'});
  assert.ok(result.html.includes('<link rel="canonical" href="https://example.com/services/">'));
  assert.ok(result.html.includes('<meta property="og:url" content="https://example.com/services/">'));
  assert.equal(result.exported.canonicalUrl,'https://example.com/services/');
});
test('canonical metadata is omitted for absent or unsafe URLs', () => {
  for (const canonicalUrl of [undefined,'javascript:alert(1)','https://user:pass@example.com/','https://example.com/#fragment','https://example.com/?draft=1','/relative']) {
    const {html}=generate({...full,canonicalUrl});
    assert.ok(!html.includes('<link rel="canonical"'));
    assert.ok(!html.includes('<meta property="og:url"'));
  }
});
