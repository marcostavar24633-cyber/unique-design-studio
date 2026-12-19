import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

test('CI запускается на PR в main и на push только в main без повторных прогонов', () => {
  const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  assert.match(workflow, /^  push:\n    branches: \[main\]$/m);
  assert.match(workflow, /^  pull_request:\n    branches: \[main\]$/m);
  assert.match(workflow, /^  group: ci-\$\{\{ github\.event\.pull_request\.number \|\| github\.ref \}\}$/m);
  assert.match(workflow, /^  cancel-in-progress: true$/m);
});


 test('explicit post-merge CI retains the successful CI gate for Pages', () => {
  const ci = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8');
  const pages = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');
  assert.match(ci, /^  workflow_dispatch:\s*$/m);
  assert.match(pages, /workflows: \[CI\]/);
  assert.match(pages, /github\.event\.workflow_run\.conclusion == 'success'/);
  assert.match(pages, /ref: \$\{\{ github\.event\.workflow_run\.head_sha \}\}/);
  assert.doesNotMatch(pages, /^  workflow_dispatch:/m);
});
