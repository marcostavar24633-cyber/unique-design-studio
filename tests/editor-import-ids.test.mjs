import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProject, exportProject } from '../src/engine/project.js';

test('long imported IDs remain unique and stable across export', () => {
  const prefix = 'a'.repeat(64);
  const ids = [prefix, prefix + 'x', prefix + 'y', prefix];
  const project = normalizeProject({
    services: ids.map(id => ({ id, title: 'Service' })),
    gallery: ids.map(id => ({ id, src: 'https://example.com/image.jpg' })),
  });
  const restored = normalizeProject(exportProject(project));
  for (const key of ['services', 'gallery']) {
    const actual = project[key].map(item => item.id);
    assert.equal(actual.length, ids.length);
    assert.equal(new Set(actual).size, ids.length);
    assert.ok(actual.every(id => id.length <= 64));
    assert.deepEqual(restored[key].map(item => item.id), actual);
  }
});
