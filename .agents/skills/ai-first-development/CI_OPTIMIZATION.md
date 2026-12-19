# CI optimization

Measure baseline job and step durations. Compare equivalent cold and warm runs. Cache dependencies with lockfile-aware keys, use reproducible installs, parallelize independent jobs, cancel superseded runs only when safe. Preserve required checks, test coverage and deployment protections. Avoid concurrent edits to the same workflow. Record actual measured improvement, cache hits and regressions; do not infer speedup merely from configuration changes.

## Continuous parallel development

CI pending or running is not a blocker. Maintain a queue of active PRs with head SHA, run ID, owned files, dependencies and next action. After opening a PR, immediately select a related but independently mergeable task from current main, use a separate branch, and implement/test it while CI runs. Avoid overlapping files or dependent changes unless explicitly sequenced. Recheck outstanding CI at each batch boundary and session start. On completion, prioritize failed checks for diagnosis and repair, or finish authorized merge for successful checks, then resume the parallel queue. Never push unrelated changes into a running PR merely to keep busy. Limit concurrency to available capacity and avoid redundant polling or CI churn. Report waiting and active work separately.
