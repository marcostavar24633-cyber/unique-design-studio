# Development state

## 21 December 2026 UTC · Tablet contact legibility

#554 passed CI 50837025657 (19/19 E2E, 470 responsive checks) and landed at f9638d2. The handoff bot advanced main to ab28896. Camera regression #555 needs owner review of the test dependency. #556 and #557 cover brief-driven 3D and vector contours. The combined local tree for #554–557 passed 1048 tests with 9 skipped and built successfully.

Separate Chromium checks found tablet split navigation could shrink the call label to 5.31 or 8.14 px at 768 px. Let the buttons wrap as a group and keep their CSS font. Tested 48 viewport transitions across eight layouts, 39 focused tests and build. Confirm CI on the PR and verify release.json independently.

## 21 December 2026 UTC · Reveal and release recovery

Merge Engine merged #553 at de74cad. Main CI 50828797894 failed on the second masonry photo in feature-grid/rounded-rect, also seen in 50826738156 and 50824677272. Chromium reported a zero-area intersection with the 100% inset. Keep a small intersection for all four clip effects and retain the real observer, original opacity check and geometry audit. Local unit tests passed 1044 with 9 skipped, build passed. Worker 50828802633 succeeded and /health returned ok. Pages release.json still reported 43a8a43 at intake. Verify the patch in CI and check release.json again after deployment.

## 21 December 2026 UTC · Default spatial design expansion

Candidate package from `4bfb88e`: expressive default relief across standard site elements and AI section/text/list surfaces; local directional SVG facet accents, material preservation and selective CSS. See docs/SPATIAL_DEFAULT_RU.md. Local npm test passed 1036, skipped 9, failed 0; build passed. Browser E2E expanded; local Chromium executable unavailable. PR CI and release must be checked separately. No live inference or production changes performed.

## 20 December 2026 UTC · Spatial release and framing

#544 merged as 0318d14 and deployed in CI 50594845233 and Worker 50594847089. #542 merged as e54f9f9 from 78b1b71. Main CI 50611996798 and Worker 50611998722 succeeded. The public release.json returned e54f9f9. #543 at 963e9bf passed PR CI 50593513883 and remained queued during the Pages handoff.

Recovered framing from remote 443151c. The exported player fits transformed bounds of each deformed mesh at activation, resize, and Home. Motion envelopes contribute to the distance calculation. The authored direction and target stay fixed. SVG thumbnails adapt their projection independently. Local regression passed 1021 tests, with 7 optional tests skipped, and the build succeeded. Offline in-memory Chromium WebGL confirmed the entire deformed object at 320, 390 and 1000 px. Follow-up review should measure mesh occlusion and rendered contrast from actual frames.

## 20 December 2026 UTC · AI First release queue

Started at 745c313. The open PR API returned 23 entries. See docs/PR_AUDIT_RU.md for the 12 superseded branches and old test results. No source branch was deleted during duplicate cleanup.

| PR | Head | PR CI | Scope |
| --- | --- | --- | --- |
| #509 | 5cb2d52 | 50573721093 | Delay individual motions by 0–3 seconds in the exported player |
| #532 | a234891 | 50573806776 | Mobile list width, action span, small labels and tight leading |
| #533 | 07704cd | 50573953489 | Gradient strokes in scene coordinates and dash offsets |
| #503 | 0d6c9d4 | 50573918261 | Select all six lighting profiles in the editor |
| #451 | bc0f8fa | 50574022520 | Recheck main immediately before Worker dispatch |
| #381 | 3efc303 | 50574512398 | Enforce reduced motion and constrain bloom in generated scenes |
| #331 | a0754bd | 50574175279 | Preserve section roles, content ownership and lighting during visual repair |
| #324 | 855697d | 50574286992 | Capture a selected lower section on both viewports |
| #330 | b517eb0 | 50574404497 | Validate mobileSequence and focalPoint against local keys |
| #315 | ea06a8a | 50574421350 | Recover omitted mobile positions from unambiguous sequences |
| #322 | f6decd1 | 50574560855 | Validate optional navigation destinations |
| #320 | 95d214a | 50574641261 | Swap occupied mobile positions atomically in the editor |
| #534 | af4aff4 | 50575039303 | Detect equivalent CSS ordering and pass bounded mobile rhythm to later concepts |

Main CI 50574107390 and Worker 50574108853 succeeded for bfc7056 (#509). Main CI 50574544128 and Worker 50574545485 succeeded for 733e293 (#532). Public release.json matched each revision in sequence. #533 merged as 026e23d. Worker 50574978912 succeeded. CI 50574977530 succeeded and release.json matched 026e23d. The owner review label was present on #451 before guarded dispatch 50575027742. #451 merged as 39b2688. CI 50575471594, Pages and Worker 50575473217 succeeded and release.json matched. #535 merged from d189a5d as fb257c9. Worker 50575858817 succeeded. Verify main CI 50575857427 and release.json separately.

Editor section review on ai-first/section-review-editor extends the 14 changes above. Chromium 156 confirmed that changing a neighboring section leaves both submitted PNGs identical. The selected section improved without mutating other sections. The editor E2E initially sampled an in-progress message. Waiting for the numeric score preserved the assertion of two comparisons and both editor-controls and layout-order passed. Combined build passed with 1019 tests, 0 failures and 0 skips. See docs/editor-section-review.md for the scope of the user-triggered check.

Integrated the first twelve heads in a disposable worktree based on 733e293 containing #509 and #532. Build passed with 1008 tests passing, 6 skipped, 0 failing. Chromium 156 on Linux passed 15 selected browser and ranking tests. At 320 and 390 px the repaired heading, list and link measured 22, 14 and 14 px. At 768 and 1280 px the same elements retained 32, 12 and 16 px. A horizontal SVG rule produced red and blue pixels at opposite ends. Managed Chromium blocked file URL navigation. The downloaded standalone HTML loaded in memory offline with daylight lighting, keyboard rotation, camera fit and reduced motion at 390 and 1000 px. Use CI for direct file navigation.

Adding af4aff4 and the measurement adapter 7070db6 to the same integration tree passed all 1018 tests with 0 failures and 0 skips. Build passed. Both UDS_BROWSER_MOTION_TEST and UDS_OFFLINE_TRANSITION_TEST were enabled with system Chromium 156. The exported 390 px scene changed after activation and reset to the original canvas when reduced motion was enabled. See docs/concept-measurements.md for the two fixed-budget series.

Provider tests used mocks. The mobile fixture used two provider requests before local correction and zero after. The production Worker health endpoint returned 200 and diagnostics confirmed Workers AI binding. No paid inference or artistic quality score was inferred from these checks. Next verify merged heads, then compare distinct concepts on fixed briefs under an agreed inference budget.

2026-12-19 UTC. Recheck live heads at resume. All PRs target main in marcostavar24633-cyber/unique-design-studio.

## AI First integration · 19 December 2026 UTC

Each revision below was verified against the public release.json at deployment. The PR head and main revision differ after squash. Earlier releases include #522 (e6c9b70), #521 (ffbacfc) and #520 (ad7f9e9, Pages 50537267294).

| PR | Head | Main | Successful main CI | Scope |
| --- | --- | --- | --- | --- |
| #510 | 09a61dd | 98399ae | 50537820009 | Camera framing, fit, zoom, pinch and reset |
| #529 | 7c01d4b | 83fe2de | 50538312920 | Owner-reviewed publication path for bot dispatch |
| #523 | cba611c | d8b3134 | 50538780279 | Project replacement and unload guards |
| #516 | 692b613 | d6bf0d2 | 50539321102 | Lighting profiles |
| #517 | 85be0f3 | 75be7d8 | 50540832604 | Object motion with current camera controls |
| #530 | 7b095a7 | 881644e | 50541352770 | Read-only startup and one retry for failed emergency reads |
| #519 | b9a8d43 | cff0552 | 50541932017 | UX decisions |
| #518 | 48344cd | 4e09c25 | 50542520694 | Optional visual selection hook |
| #524 | 979fb08 | aaa39d2 | 50543096159 | SVG subject, element motion and responsive scene slots |
| #525 | 7c6ac61 | f7e67aa | 50543647126 | Structural analysis and mobile corrections |
| #526 | 0c0701c | 236e327 | 50544164466 | Variant context and grid similarity |
| #527 | b3d70b5 | 641e312 | 50544687004 | Paired screenshot critique and composition regression guard |

#531 merged as 3a9049b from c2e78b2. Track main CI 50545195909 and Worker 50545197514 for deployment. In the two-layout mock with a 12-call cap, requests decreased from ten to six. Keep the explicit variant count in editor requests and test the legacy API separately. Integrated build with all feature heads passed 996 tests, 5 skipped, 0 failed.

At 22:01 UTC no schedule event after #522 appeared in GitHub history. The last observed scheduled event was 50520003429 at 17:53 UTC. All later observed Merge Engine invocations used workflow_dispatch. Check event history separately from successful publication.

Bot CI now calls Pages after successful tests and Worker builds on main. Check the publish-merge-engine build and deploy jobs inside CI. For user dispatch or push, inspect the separate Pages run and checkout. #517 initially failed the storage E2E on main. The later CI published successfully after the Merge Engine timeout. #530 reproduces interrupted reads and verifies the previous backup survives.

Chromium on Linux, 390/768/1280 × 800, reduced motion on/off. Element animation off under reduce, no horizontal overflow, interactive scene below mobile text and beside desktop text. With both stores unavailable, cancelling new project retained the brand and reload raised beforeunload. Direct file navigation was restricted locally. Offline exported HTML passed in memory at 390 and 1000 px. #510 passed GitHub E2E. No live model spend or provider latency measurements.

## Earlier baseline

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
| #483 | perf/glass-quality e795937 | 50478002664 | ai-scene-interactive.js, scene-player.js, interactive tests. 140 scene tests passed and WebGL rotation at 390/768/1280. Depends on #480 | 489709a |
| #484 | test/worker-section-budget 36b4bb6 | 50478110401 | tests/worker-ai.test.mjs. 79 tests passed including two missing sections in one 1024-token response and no dispatch when capped at three calls. Depends on #479 | 730f9ef |

Initial local combined trial on c1002d7 with #477–481 and #482 at 8a920fa passed build and npm test (949 passed, 5 skipped, 0 failed). Mocked AI responses only. Local repair uses the existing second UI attempt when valid sections can be retained. Without a usable subset the full retry remains bounded. Check the separate Worker release before expecting live provider behavior.

## Release and next checks

Pages workflow 50477660956 successfully checked out and deployed cc02924. This covers #471 and #474–476. Check subsequent Pages runs for later PRs. Cloudflare Worker auto-deploy 50477830293 for ef6c36e (#479) passed both publish and post-deploy health checks. No live model inference was requested.

Run 50477576901 on #482 at 8a920fa passed responsive but failed editor-controls after a 100ms wheel delay. Follow-up ea1db70 waits for actual scrolling with the same assertion. Local Chromium editor controls and layout order passed. The E2E command took 131s in successful run 50477983327 versus 262s in 50477203560. These two observations do not establish a stable speedup. Inspect pending runs and merge only after complete checks. Next device check is measuring glass rendering on real mobile hardware. Do not spend provider credits without an authorized budget.

#485 merged at 1448602. Combined main CI 50478665377 passed on Node 20 and 22 (950 passed, 5 skipped each) with all 18 browser suites. Pages run 50478947054 deployed 1448602. Only PROJECT_HANDOFF.md changed in 2c89f1e.

## Follow-up batch from 2c89f1e

| PR | Branch and head | CI run | Scope and evidence |
|---|---|---|---|
| #486 | fix/ai-order-and-ownership 284c57c | 50479990333 | AI composition and design pipeline, Worker metering. Restore exact permutations in one UI call, reject unrelated replacement keys. 103 focused passes. |
| #487 | fix/visual-review-regressions c6228bf | 50480001333 | Studio and CLI visual review. Reject typography, UX or mobile regressions. 17 focused passes with mock Vision. |
| #488 | feat/responsive-type-light db05d8f | 50480034275 | ai-spatial-ui.js. Palette-aware relief, responsive typography and print fallback. 952 passes, 5 skips. Chromium at 390, 768 and 1280. |
| #489 | fix/pwa-project-recovery e0cfe85 | 50480039274 | project-storage.js. Bounded backup delay, corrupt record recovery. Six focused tests and two Chromium suites passed. |
| #490 | fix/design-usage-coverage 634c69b | 50480089553 | Preview and studio usage. Preserve up to 45 calls, report incomplete totals. Five focused passes. |
| #491 | perf/e2e-long-first e5e7b7b | 50480261387 | E2E runner. Start two longest suites first and report sorted durations. Same suite inventory, quick browser smoke passed with system Chromium. |

Local integration 9c7f5ac combined the five heads #486–490 without conflicts. Build passed and 961 tests passed, 5 skipped, 0 failed. Chromium editor controls and layout order passed for #490. The local quick E2E command needed system Chromium because the Playwright-managed browser was absent. The runner summary was verified on both failure and success. No provider credits used in tests.

#486–490 passed PR CI and merged as c6d75da, a7e1033, 96de1d5, 3151bcc and 32f3e4c respectively. The resulting source, studio, Worker and test trees matched the local integration trial. Cloudflare workflow 50480357825 published c6d75da and passed the health check. The E2E command took 158s on #491 and 144s on #490. This comparison does not establish a speedup from ordering.

#491 merged at 15599e1 after all checks passed. Verify the newest main CI and Pages checkout after this handover PR. The next QA target is a real-device comparison across mobile font scaling settings, with no paid inference required.

## 2026-12-19 follow-up from c60561d

Previous release confirmed. Main CI 50481002797 passed on bb20fb7 (#492). Pages run 50481323471 built and deployed that revision.

| PR | Branch and head | CI run | Change and local verification |
|---|---|---|---|
| #493 | feat/scoped-ai-refinement b59c930 | 50510736106 | AI review and refinement, Worker temperature. Localize typography feedback, limit tokens and keep existing content, lighting and geometry. 87 targeted tests passed. |
| #494 | feat/scene-motion-controls 4dbfc1c | 50510818808 | Scene player, motion unit and offline browser tests. Opt-in single revolution and reduced-motion steps. 46 scene tests passed. |
| #495 | fix/flat-intent-local e71b616 | 50510837705 | Composition, pipeline and direct Worker endpoint. Validate before applying flat art direction. No change to imported drafts. 100 targeted tests passed. |
| #496 | fix/ai-preview-recovery 1c56e99 | 50510876358 | Studio and design-pipeline E2E. Ignore obsolete preview or restore responses after edits. 16 focused tests and isolated Chromium scenario passed. |

Local integration a56cbd5 exercised all four branches. A mocked Worker request corrected four undersized text elements in one refinement stage with a 1280-token ceiling, preserved the original 12-column spans and global lighting and omitted the clean section from the refinement prompt. The structural score improved from 88 to 100. No live provider inference or cost measurement.

#493, #494 and #495 passed CI and merged at feff0f1, de56828 and abfe756. Local combined build passed, 966 tests passed, 5 skipped, 0 failed on a56cbd5. The additional tests/worker-local-refinement.test.mjs fixture passed on abfe756. #496 initially failed in the subsequent publish settings test (editor-controls.mjs line 740) following a delayed brand change. Check the latest head and full editor suite before merging.

## Standard HTML and AI preview

#496 merged at bf983df after synchronizing the editor test with the persisted brand value (d91ae1b). #497 merged at 4ed50c0. Combined CI 50511756148 passed with 967 successful tests and five skips on each Node version, plus 18 browser suites. Pages run 50512117989 deployed that revision. Cloudflare run 50511268279 deployed abfe756.

#498 feat/immersive-photo-3d 8299ba8 (CI 50513756293) adds a rotatable projection using project pictures in normal renderSite output. The pinned Three.js bundle includes texture and plane exports. At 390 and 1280 pixels the ordinary export showed a WebGL canvas and keyboard input changed its rendered image. Local CSS fallback verified at 320 pixels. The two download controls and production report now identify the actual exported effect. No user photographs or exported pages belong in repository fixtures.
