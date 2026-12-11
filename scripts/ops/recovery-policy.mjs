// Pure policy: never executes network requests or production mutations.
export function recoveryDecision(label, attempts = 0) {
  if (!Number.isSafeInteger(attempts) || attempts < 0) return { action: 'manual-review', reason: 'invalid-attempt-count' };
  if (!['Studio Pages', 'AI Worker /health'].includes(label)) return { action: 'manual-review', reason: 'not-allowlisted' };
  if (attempts >= 2) return { action: 'manual-review', reason: 'retry-limit' };
  return { action: 'recheck-health', delayMs: 1000 * (attempts + 1), mutatesProduction: false };
}
