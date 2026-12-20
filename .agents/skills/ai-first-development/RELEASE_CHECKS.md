# Release evidence

1. Read the PR state, base, head, review decision, labels and check rollup together. For example, run `gh pr view NUMBER --json state,baseRefName,headRefOid,reviewDecision,labels,mergeStateStatus,statusCheckRollup`.
2. Match the recorded SHA to the current head. Wait for the complete CI workflow including E2E. A green label job, a mergeable preview commit and a successful merge API call cannot establish test success. If pending, continue an independent batch and check again at its boundary.
3. Respect holds and reviews. Use the existing Merge Engine or an authorized ordinary GitHub merge pinned to that SHA. Never use an administrator override. If the head changes, repeat the review and checks.
4. Record the actual merged SHA from the merged PR. Check `gh run list -w ci.yml -b main --event push`. Rapid merges can supersede earlier runs. Confirm the later tested commit contains each change before attributing coverage to it.
5. Check `gh run list -w pages.yml` and the successful build checkout in its logs. This workflow checks out the triggering CI revision, which may differ from the workflow run head after an automatic handoff commit. Confirm the Pages deployment separately. Worker releases are a separate operation. Never publish a Worker or spend provider credits based solely on Pages success.
