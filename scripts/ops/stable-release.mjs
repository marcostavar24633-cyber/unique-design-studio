// Require independently verified deployedSha; workflow_run head_sha alone is not deployment provenance.
export function stableReleaseCandidates(runs, currentSha) {
  if (!Array.isArray(runs) || !/^[a-f0-9]{40}$/i.test(currentSha || '')) return [];
  const valid = run => run?.head_branch === 'main' && run.status === 'completed' && run.conclusion === 'success' && /^[a-f0-9]{40}$/i.test(run.head_sha || '');
  const ci = new Set(runs.filter(r => valid(r) && r.path === '.github/workflows/ci.yml').map(r => r.head_sha));
  const seen = new Set();
  return runs.filter(r => valid(r) && r.path === '.github/workflows/pages.yml' && r.deployedSha === r.head_sha && ci.has(r.head_sha) && r.head_sha !== currentSha)
    .sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')))
    .filter(r => { if (seen.has(r.head_sha)) return false; seen.add(r.head_sha); return true; })
    .map(r => ({ sha: r.head_sha, deploymentRunId: r.id, requiresApproval: true }));
}
