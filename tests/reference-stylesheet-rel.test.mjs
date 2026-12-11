import test from 'node:test';
import assert from 'node:assert/strict';
import { stylesheetLinks } from '../src/engine/site-analysis.js';
test('reference CSS discovery recognizes exact relation tokens', () => {
  const html = '<link rel="notstylesheet" href="/wrong.css"><link rel="alternate stylesheet" href="/valid.css"><link rel="STYLESHEET" href="/valid.css"><link rel="preload" href="/preload.css">';
  assert.deepEqual(stylesheetLinks(html,'https://example.com/'),['https://example.com/valid.css']);
});
