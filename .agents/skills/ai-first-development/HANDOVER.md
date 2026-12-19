# Handover

At session start read DEVELOPMENT_STATE.md, roadmap and live GitHub state. At end record branch, commit SHA, PR, changed files, acceptance criteria, actual test results, CI/deployment state, blockers, failed approaches and next action. Reconcile stale entries instead of blindly repeating tasks. Keep handover in version control; do not include credentials. Other agents should coordinate independent branches and preserve unrelated work.

## Continuation after #476

Read the queue in DEVELOPMENT_STATE.md and reconcile it using RELEASE_CHECKS.md. For a fresh clone use `npm ci --cache /tmp/uds-cache` if the default home cache is read-only. For a shallow clone with no tracking ref, pass the pushed branch explicitly to `gh pr create --head BRANCH --base main`. Keep signed artifact download URLs out of logs and handovers. When artifact access fails, use the job logs for step timings and mark unavailable measurements.

For the 2026-12-19 batch, #479 automatically deployed via deploy-worker.yml on the worker/index.js change. Changes limited to shared src/engine modules may not trigger that workflow. Validate the running revision before any live smoke test. The browser suite can be checked without provider charges using the existing mocks. In the 3D player compare compact and full quality with the same camera and material, and separate software WebGL observations from mobile hardware performance.
