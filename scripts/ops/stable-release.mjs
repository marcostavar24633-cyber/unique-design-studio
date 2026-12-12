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

 // A published commit is not a verified release until its exact main CI succeeds.
export function classifyPublishedRelease(commit, runs) {
  if (typeof commit !== 'string' || !/^[a-f0-9]{40}$/i.test(commit) || !Array.isArray(runs)) return 'unverified';
  const matching = runs.filter(r => r?.head_branch === 'main' && r.path === '.github/workflows/ci.yml' && r.head_sha === commit);
  if (!matching.length) return 'unverified';
  const latest = [...matching].sort((a,b) => String(b.created_at || '').localeCompare(String(a.created_at || '')) || Number(b.id || 0) - Number(a.id || 0))[0];
  if (latest.status !== 'completed') return 'pending';
  return latest.conclusion === 'success' ? 'verified' : 'not-passed';
}
