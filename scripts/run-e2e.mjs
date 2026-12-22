// Keep Playwright browsers in the repository's ignored node_modules cache.
// Codex and CI shells can use ephemeral default browser-cache paths.
import { spawn } from 'node:child_process';
import { appendFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.env.PLAYWRIGHT_BROWSERS_PATH ||= resolve(root, 'node_modules/.cache/pw-browsers');

const quick = process.argv.includes('--quick');
const suites = quick
  ? ['tests/e2e/generator-sections-quiz.mjs']
  : [
      // Start the two longest suites immediately so short suites can fill the tail.
      'tests/e2e/responsive.mjs', 'tests/e2e/editor-controls.mjs', 'tests/e2e/performance-budget.mjs',
      'tests/e2e/spatial-contour.mjs', 'tests/e2e/spatial-ui.mjs', 'tests/e2e/scroll-behavior.mjs', 'tests/e2e/templates.mjs',
      'tests/e2e/repo-editor.mjs', 'tests/e2e/studio-workflow.mjs', 'tests/e2e/prompt-manager.mjs',
      'tests/e2e/commerce-interactions.mjs', 'tests/e2e/project-history.mjs', 'tests/e2e/project-storage.mjs',
      'tests/e2e/ai-usage.mjs', 'tests/e2e/image-generation.mjs',
      'tests/e2e/generator-sections-quiz.mjs', 'tests/e2e/pwa-offline.mjs', 'tests/e2e/compound-scene.mjs', 'tests/e2e/scene-framing.mjs', 'tests/e2e/offline-scene.mjs',
    ];

// Keep suites isolated in child processes. Bound concurrency to avoid Chromium
// resource exhaustion; every suite runs even after another suite fails.
const concurrency = Math.min(4, Math.max(1, Number(process.env.UDS_E2E_JOBS) || 2));
const startedAt = Date.now();
const results = [];
let next = 0;
async function runSuite(suite) {
  const started = Date.now();
  return new Promise(resolveResult => {
    const child = spawn(process.execPath, [resolve(root, suite)], { cwd: root, env: process.env, stdio: ['ignore','pipe','pipe'] });
    let output = '', timedOut = false;
    child.stdout.on('data', chunk => { output += chunk; });
    child.stderr.on('data', chunk => { output += chunk; });
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 8 * 60 * 1000);
    let error = null;
    child.on('error', e => { error = e.message; });
    child.on('close', (status, signal) => {
      clearTimeout(timer);
      const passed = status === 0 && !error && !timedOut;
      console.log('\n=== ' + suite + ' : ' + (passed ? 'PASS' : 'FAIL') + ' ===\n' + output);
      resolveResult({suite, passed, status, signal, error, timedOut, durationMs: Date.now()-started});
    });
  });
}
await Promise.all(Array.from({length: Math.min(concurrency,suites.length)}, async () => {
  while (next < suites.length) {
    const index = next++;
    results[index] = await runSuite(suites[index]);
  }
}));
const failed = results.filter(r => !r.passed);
const report = {durationMs: Date.now()-startedAt, concurrency, total: results.length, passed: results.length-failed.length, failed: failed.length, results};
writeFileSync(resolve(root,'e2e-report.json'), JSON.stringify(report,null,2));
console.log('\nE2E summary: '+report.passed+'/'+report.total+' passed; '+report.failed+' failed');
for (const result of failed) console.error('FAIL '+result.suite);
// Suite names are fixed above. Never include captured browser output in Markdown.
if (process.env.GITHUB_STEP_SUMMARY) {
  const rows = [...results].sort((a,b) => b.durationMs-a.durationMs).map(r =>
    '| ' + r.suite + ' | ' + (r.passed ? 'PASS' : r.timedOut ? 'TIMEOUT' : 'FAIL') + ' | ' + (r.durationMs/1000).toFixed(1) + ' |');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
    '### Browser tests', '', report.passed + '/' + report.total + ' passed in ' + (report.durationMs/1000).toFixed(1) + ' s',
    '', '| Suite | Result | Seconds |', '|---|---|---:|', ...rows, ''
  ].join('\n'));
}
process.exitCode = failed.length ? 1 : 0;
