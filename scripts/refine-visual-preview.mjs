import {improvesVisualReview} from '../src/engine/ai-visual-critic.js';
import {generateAiComposition} from '../src/engine/ai-composition.js';
import {renderAiComposition} from '../src/engine/ai-composition-render.js';
import {renderEnrichment} from '../src/engine/ai-enrichment-render.js';
import {reviewAiComposition} from '../src/engine/ai-composition-review.js';
import {reviewAiPreview} from './review-ai-preview.mjs';
import {auditPreviewMotion} from './audit-preview-motion.mjs';

const blocking = review => review.issues.some(issue => ['critical','high'].includes(issue.severity));
const unavailable = reason => ({source:'unavailable', reason, publicationApproved:false});

function gate(design, brief) {
  const {composition, architecture} = design;
  if (blocking(reviewAiComposition(composition, brief))) return 'structural gate';
  const planned = architecture?.sections;
  if (planned && (planned.length !== composition.sections.length || planned.some((section, index) => {
    const actual = composition.sections[index];
    return section.id !== actual.id || section.contentKeys.some(key => !actual.elements.some(e => e.contentKey === key));
  }))) return 'architecture drift';
}

// Count calls at the provider boundary. Failed requests consume budget, failed renders do not.
function createInspector(brief, content, options, maximum) {
  const {visionRequest, capture, motionAudit = auditPreviewMotion, signal, maxVisionRequests = 3} = options;
  const limit = Number.isInteger(maxVisionRequests) ? Math.min(maximum, maxVisionRequests) : 0;
  let calls = 0;
  const available = () => !signal?.aborted && calls < limit && typeof visionRequest === 'function';
  const seen = new Set();
  let conditions;
  async function inspect(design) {
    if (!available()) return unavailable('vision unavailable or budget exhausted');
    try {
      const reason = gate(design, brief);
      if (reason) return unavailable(reason);
      const base = renderAiComposition(design.composition, content);
      const rendered = design.assets ? renderEnrichment(base, design.composition, design.assets) : base;
      if (rendered.warnings?.length) return unavailable('invalid enrichment');
      const key = JSON.stringify([rendered.html, rendered.css]);
      if (seen.has(key)) return unavailable('duplicate render');
      seen.add(key);
      const visual = await reviewAiPreview(rendered, brief, {
        capture, motionAudit, signal, sectionId:options.sectionId,
        request(payload, context) {
          if (!available()) throw new Error('Vision unavailable');
          calls++;
          return visionRequest(payload, context);
        }
      });
      if (visual.source !== 'ai' || !visual.motionVerified || signal?.aborted) return unavailable('incomplete verification');
      const current = JSON.stringify([visual.viewports, [...visual.limitations].sort(), visual.motionAuditMethod]);
      conditions ??= current;
      if (conditions !== current) return unavailable('incomparable evidence');
      return visual;
    } catch {
      return unavailable('invalid preview');
    }
  }
  return {inspect, available, get calls() { return calls; }};
}

// Takes rankAiDesigns(...).candidates in structural preference order, including its optional fourth attempt.
export async function rankVisualPreviews(candidates, brief, content, options = {}) {
  const reviewer = createInspector(brief, content, options, 4);
  const results = [];
  for (const candidate of candidates.slice(0, 4)) {
    if (options.signal?.aborted) break;
    const visual = await reviewer.inspect(candidate.design);
    results.push({...candidate, visual});
  }
  const verified = results.filter(c => c.visual.source === 'ai');
  const eligible = verified.filter(c => !blocking(c.visual)).sort((a,b) => b.visual.score - a.visual.score);
  const cancelled = options.signal?.aborted;
  const recommended = !cancelled && verified.length >= 2 ? eligible[0] ?? null : null;
  return {source:cancelled ? 'cancelled' : recommended ? 'ai' : 'unavailable', method:'visual',
    recommended, candidates:results, visionRequests:reviewer.calls, publicationApproved:false};
}

// Layout may change, but a screenshot correction cannot rewrite the brief.
function contentSignature(composition) {
  return JSON.stringify([composition.lighting?.angle, composition.sections.map(section => [
    section.id, section.elements.map(e => JSON.stringify([e.contentKey, e.role])).sort()
  ])]);
}

export async function refineVisualPreview(design, brief, content, options = {}) {
  const {request, signal} = options;
  const reviewer = createInspector(brief, content, options, 3);
  let composition = design.composition;
  let visual = await reviewer.inspect(design);
  const history = [];
  for (let i=0; i<2 && reviewer.available() && visual.source === 'ai' && !visual.passed && typeof request === 'function'; i++) {
    let candidate;
    try {
      candidate = await generateAiComposition({...brief, creativeDirection:design.direction,
      uxArchitecture:design.architecture, previousComposition:composition, correction:visual.issues.map(x=>x.message).concat(history.length&&!history.at(-1).accepted?['Previous refinement was not accepted. Address the reported issues with a different targeted change while preserving the original content, architecture and visual identity.']:[])},
      {request:prompt => request(prompt, {stage:'refine', signal})});
    } catch {
      history.push({accepted:false, reason:signal?.aborted?'cancelled':'composition generation failed'});
      break;
    }
    if (signal?.aborted) break;
    if (candidate.source !== 'ai') {
      history.push({accepted:false, reason:'composition generation unavailable'});
      break;
    }
    if (contentSignature(candidate.composition) !== contentSignature(composition)) {
      history.push({accepted:false, reason:'architecture drift'});
      continue;
    }
    const next = await reviewer.inspect({...design, composition:candidate.composition});
    const accepted = next.source === 'ai' && !signal?.aborted && improvesVisualReview(visual, next);
    history.push({accepted, score:next.score, reason:next.reason ?? (accepted ? undefined : 'visual quality gate')});
    if (accepted) {
      composition = candidate.composition;
      visual = next;
    }
  }
  return {...design, composition, visual, history, cancelled:Boolean(signal?.aborted), visionRequests:reviewer.calls, publicationApproved:false};
}

// Adapter for generateEnrichedDesign's optional selector. Never approve publication.
export function createVisualSelector(brief, content, options = {}) {
  return async (candidates, {signal} = {}) => {
    const result = await rankVisualPreviews(candidates, brief, content, {...options, signal:signal ?? options.signal});
    return result.source === 'ai' ? result.recommended?.variant : undefined;
  };
}
