# Development state

2026-12-19 UTC. Recheck live heads at resume. All PRs target main in marcostavar24633-cyber/unique-design-studio.

## Baseline

- #471 spatial guard merged d0e7af26. #476 docs/ai-first-development-skill ddfc7ca merged 4c26067. GitHub accepted the merge before the E2E job ended. The PR run 50476925269 subsequently passed (E2E 3m48s).
- #474 SVG guard merged 4a1b28e and #475 locked npm CI merged cc02924. Both PRs passed. Superseded main runs for #476 and #474 were cancelled. Combined main CI 50477203560 passed in 5m01s with 18/18 E2E suites, npm ci 927ms and restored Chromium cache. No equivalent cold/warm npm speed comparison.

## Independent batches

| PR | Branch and head | CI run | Scope and local evidence | Merge |
|---|---|---|---|---|
| #477 | fix/pwa-offline-reliability 37b2723 | 50477274016 | studio/sw.js, offline.html, PWA shell and browser tests. Cache failure and original editor retry, 5 focused passes, offline Chromium pass | 99f9d09 |
| #478 | feat/ai-role-composition a3f9a82 | 50477293476 | ai-creative-direction.js, ai-ux-architecture.js, layout handoff tests. 21 focused passes. No extra inference calls | 16d73b1 |
| #479 | fix/section-local-recovery e3793c8 | 50477398558 | ai-composition.js, ai-design-pipeline.js, worker/index.js, section repair tests. 99 focused passes, including 7 replacement cases | ef6c36e |
| #480 | feat/spatial-bevel-mobile 4ba4019 | 50477400417 | Scene schema, geometry, player, SVG, editor and docs. 44 scene tests passed. WebGL checks at 390/768/1280 | a2eae37 |
| #481 | fix/respect-spatial-direction fc82bbf | 50477555622 | ai-spatial-depth.js and default-depth tests. 38 focused passes. Honor flat intent and shared light | b0c3840 |
| #482 | perf/e2e-schedule ea1db70 | 50477983327 | tests/e2e/layout-matrix.mjs. Two isolated motion pages, same waits and checks. 5 layout QA passes, local Chromium 470 browser checks | 4b34679 |
| #483 | perf/glass-quality e795937 | 50478002664 | ai-scene-interactive.js, scene-player.js, interactive tests. 140 scene tests passed and WebGL rotation at 390/768/1280. Depends on #480 | CI running |
| #484 | test/worker-section-budget 36b4bb6 | 50478110401 | tests/worker-ai.test.mjs. 79 tests passed including two missing sections in one 1024-token response and no dispatch when capped at three calls. Depends on #479 | CI running |

Initial local combined trial on c1002d7 with #477–481 and #482 at 8a920fa passed build and npm test (949 passed, 5 skipped, 0 failed). Mocked AI responses only. Local repair uses the existing second UI attempt when valid sections can be retained. Without a usable subset the full retry remains bounded. Check the separate Worker release before expecting live provider behavior.

## Release and next checks

Pages workflow 50477660956 successfully checked out and deployed cc02924. This covers #471 and #474–476. Check subsequent Pages runs for later PRs. Cloudflare Worker auto-deploy 50477830293 for ef6c36e (#479) passed both publish and post-deploy health checks. No live model inference was requested.

Run 50477576901 on #482 at 8a920fa passed responsive but failed editor-controls after a 100ms wheel delay. Follow-up ea1db70 waits for actual scrolling with the same assertion. Local Chromium editor controls and layout order passed. The E2E command took 131s in successful run 50477983327 versus 262s in 50477203560. These two observations do not establish a stable speedup. Inspect pending runs and merge only after complete checks. Next device check is measuring glass rendering on real mobile hardware. Do not spend provider credits without an authorized budget.

Queue snapshot at 10:51 UTC. #477–482 passed PR CI before merge. Main 50478316117 superseded 50478052512. Recheck #483–485 and the latest main and Pages runs on resume. The combined local build on b0c3840 plus #482–484 passed with 950 tests passed, 5 skipped and 0 failed.
