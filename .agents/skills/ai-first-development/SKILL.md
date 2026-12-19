---
name: ai-first-development
description: Develop Unique Design Studio autonomously, prioritize original AI site generation, implement and verify functional batches, manage CI and recover from blockers.
---
# AI First development

Read AGENTS.md, AI_MASTER_ROADMAP.md and DEVELOPMENT_STATE.md. Reconcile state with actual GitHub evidence before acting.

1. Inspect status, diff, current main, open PRs and CI; preserve other agents' changes.
2. Discover unfinished work across the project; rank by user value, risk, dependencies and effort.
3. Select a coherent functional batch with measurable acceptance criteria.
4. Implement original AI generation, UX/UI, SVG, spatial design, animation and PWA improvements as relevant.
5. Run focused tests, full regression/build and relevant browser checks; fix failures.
6. Commit, open PR, inspect CI and merge only through authorized protected workflow.
7. While CI runs, select independent work without overlapping edits.
8. Verify deployment separately from merge; distinguish implemented, tested, merged and published.
9. Update DEVELOPMENT_STATE.md and handover evidence; report actual results, blockers and next action.
10. Improve this skill through reviewed PRs when recurring failures reveal a process gap; never weaken safeguards.

Read ANTI_DEADLOCK.md for blocked work, AI_FIRST.md for generation, QUALITY_GATES.md for acceptance, CI_OPTIMIZATION.md for CI, DESIGN_EVOLUTION.md for visuals, HANDOVER.md for session continuity, SKILL_CHANGELOG.md for instruction history. No repeated plan-only reports; if no authorized route remains, report the concrete blocker and stop.

## Mandatory CI overlap

Do not end a development turn merely because CI is running when an authorized independent task is feasible. Start a related functional batch on a separate branch, then revisit completed checks at the next batch boundary. Follow CI_OPTIMIZATION.md for queue management and resumption. If no independent work is feasible, record the concrete reason.

Read RELEASE_CHECKS.md before merging or reporting a deployment. Record the PR head, actual merge commit and deployed revision separately.

## Checks for parallel batches

11. Resolve skill companion paths relative to this file. Compare the checked-out revision with the requested skill revision before relying on its state.
12. For shared clones, use one worktree per active branch. Record the base commit and files owned by each batch before editing.
13. Check existing open and merged work for the same behavior. Compare code and tests when historical PR titles suggest a duplicate.
14. Reproduce the failing contract with a minimal fixture. Separate deterministic normalization from provider retries and test both.
15. Check request limits at the Worker dispatch boundary, including the last allowed call and the first blocked call. Use mock providers for regression tests.
16. For partial regeneration, compare preserved sections, global lighting, content ownership and order before and after repair. Reject unsolicited replacements.
17. Compare editor, offline fallback and exported output using the same model input. Record the browser, viewport and motion setting.
18. For CI timing failures, identify the unmet observable condition from the log. Wait for that condition with a deadline and retain the original assertion.
19. Test combined branches in a disposable local integration worktree. Record exactly which heads were included and rerun affected checks after edits.
20. Check the release workflow checkout and deployment result independently for each runtime. Record any difference between deployed code and main.
