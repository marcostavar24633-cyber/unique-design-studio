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
