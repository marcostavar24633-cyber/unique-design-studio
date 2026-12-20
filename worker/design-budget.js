import { usageOf } from './ai-utils.js';

// One request, including retries, additional variants and parallel assets.
// Count each dispatch from this Worker. A gateway's own retries are opaque.
export function designBudget(limit, signal) {
  const usage = [];
  let blocked = false;

  function reserve(minimum) {
    signal?.throwIfAborted();
    if (limit - usage.length < minimum) {
      blocked = true;
      throw new Error('Insufficient design call budget');
    }
  }

  function forStage(stage, outputTokenLimit) {
    return {
      signal,
      async invoke(provider, model, run) {
        // Do not start a variant that cannot reach the UI stage.
        reserve(stage === 'creative' ? 3 : stage === 'ux' ? 2 : 1);
        const entry = { stage, provider, model, usage: null };
        if(Number.isSafeInteger(outputTokenLimit))entry.outputTokenLimit=outputTokenLimit;
        usage.push(entry);
        // Some AI bindings do not accept a signal. Stop waiting on disconnect,
        // but keep the started call in the budget even if its answer is lost.
        let onAbort;
        const cancelled = new Promise((_, reject) => {
          onAbort = () => reject(signal.reason);
          signal?.addEventListener('abort', onAbort, { once: true });
        });
        try {
          const answer = await Promise.race([run(), cancelled]);
          signal?.throwIfAborted();
          entry.provider = answer.provider;
          entry.model = answer.model;
          entry.usage = usageOf(answer.result);
          return answer;
        } finally {
          signal?.removeEventListener('abort', onAbort);
        }
      },
    };
  }

  return {
    usage,
    forStage,
    snapshot: () => ({ limit, used: usage.length, remaining: limit - usage.length, blocked }),
  };
}
