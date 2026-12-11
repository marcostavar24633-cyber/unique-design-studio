// Diagnostic only: no network requests, credentials or production mutations.
export function buildRepairPlan(failures = []) {
  const labels = new Set(failures.map(item => item.label));
  const upstream = labels.has('AI Worker /health') || labels.has('Workers AI binding');
  const steps = [];
  if (labels.has('Studio Pages')) steps.push({ service: 'pages', action: 'inspect-deployment' });
  if (labels.has('AI Worker /health')) steps.push({ service: 'worker', action: 'inspect-health-and-version' });
  if (labels.has('Workers AI binding')) steps.push({ service: 'binding', action: 'inspect-binding-configuration' });
  if (labels.has('Workers AI inference') && !upstream) {
    const message = String(failures.find(item => item.label === 'Workers AI inference')?.message || '');
    const action = /HTTP 429\b/.test(message) ? 'inspect-quota' : /HTTP (401|403)\b/.test(message) ? 'inspect-access' : 'inspect-inference-diagnostics';
    steps.push({ service: 'inference', action });
  }
  if (failures.some(item => !['Studio Pages','AI Worker /health','Workers AI binding','Workers AI inference'].includes(item.label))) steps.push({ service: 'unknown', action: 'manual-triage' });
  return { mode: 'read-only', autoApplied: false, inferenceDeferred: upstream, steps };
}

 // Compare consecutive observations without storing raw diagnostic messages.
export function classifyRecurrence(current = [], previous = []) {
  const prior = new Set(previous.map(item => item.label));
  return [...new Set(current.map(item => item.label))].map(label => ({
    label,
    status: prior.has(label) ? 'repeated' : 'first-observation',
    autoApplied: false,
  }));
}
