# Handover

At session start read DEVELOPMENT_STATE.md, roadmap and live GitHub state. At end record branch, commit SHA, PR, changed files, acceptance criteria, actual test results, CI/deployment state, blockers, failed approaches and next action. Reconcile stale entries instead of blindly repeating tasks. Keep handover in version control; do not include credentials. Other agents should coordinate independent branches and preserve unrelated work.

## Continuation after #476

Read the queue in DEVELOPMENT_STATE.md and reconcile it using RELEASE_CHECKS.md. For a fresh clone use `npm ci --cache /tmp/uds-cache` if the default home cache is read-only. For a shallow clone with no tracking ref, pass the pushed branch explicitly to `gh pr create --head BRANCH --base main`. Keep signed artifact download URLs out of logs and handovers. When artifact access fails, use the job logs for step timings and mark unavailable measurements.

For the 2026-12-19 batch, #479 automatically deployed via deploy-worker.yml on the worker/index.js change. Changes limited to shared src/engine modules may not trigger that workflow. Validate the running revision before any live smoke test. The browser suite can be checked without provider charges using the existing mocks. In the 3D player compare compact and full quality with the same camera and material, and separate software WebGL observations from mobile hardware performance.

The follow-up batch is based on 2c89f1e. Check #486 Worker deploy independently of Pages. Keep outputTokenLimit separate from usage.totalTokens. A local repair may cost no dispatch when only order changed. The 45-call ceiling applies to the whole design pipeline and the direct composition endpoint is limited to two.

Older open branches #376, #377, #378 and #381 overlap existing knot geometry, physical materials, environment lighting and graphics direction. Compare remaining behavioral differences before reusing them. #451 targets the merge engine path. The successful Pages deployment for #485 demonstrates the normal push path only. No old PRs were closed.

For the c60561d follow-up, verify the Worker deployment that includes both #493 and #495 before testing the hosted generation path. Typography refinement applies only when refinement is enabled and the score is below target. Whole-page findings use the existing complete review route. Local edits and imported drafts retain their original spatial styling. When checking offline scenes, verify the file URL test in Actions because managed Chromium blocks local file navigation.

Check 3D in the downloaded page from the same route the user took. Standard generate/renderSite, AI composition preview and standalone scene downloads have separate renderers. For a standard interactive photo stage, verify immersive architecture, visible gallery, four distinct sources and cinematic mode (spatial also works for photography niches). Check keyboard rotation, WebGL-disabled fallback and absence in soft/off modes. A CSS depth selector or a passing standalone scene test alone cannot establish that the main export contains an interactive gallery.
