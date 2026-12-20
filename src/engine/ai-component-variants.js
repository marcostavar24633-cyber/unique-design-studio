import { editAiComposition } from './ai-composition-edit.js';

// Model proposals may change style only, never content keys or placement.
export function componentVariants(composition, sectionId, elementIndex, proposals) {
  if (!Array.isArray(proposals)) return [];
  const variants = [], seen = new Set();
  const baseline = editAiComposition(composition, {type:'element-style', sectionId, elementIndex, style:{}});
  if (!baseline.valid) return variants;
  const getStyle = result => result.composition.sections.find(s => s.id === sectionId).elements[elementIndex].style;
  const fingerprint = style => JSON.stringify(Object.entries(style || {}).sort(([a],[b]) => a.localeCompare(b)));
  seen.add(fingerprint(getStyle(baseline)));
  for (const proposal of proposals.slice(0,30)) {
    if (!proposal || typeof proposal !== 'object' || Array.isArray(proposal)) continue;
    const result = editAiComposition(composition, {type:'element-style', sectionId, elementIndex, style:proposal});
    if (!result.valid) continue;
    const key = fingerprint(getStyle(result));
    if (seen.has(key)) continue;
    seen.add(key);
    variants.push(result.composition);
    if (variants.length === 10) break;
  }
  return variants;
}
