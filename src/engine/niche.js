import { GENERIC_NICHE, NICHES } from './data.js';

export function detectNiche(project) {
  const niche = project.niche.toLowerCase();
  const rest = `${project.brand} ${project.description} ${project.mainOffer}`.toLowerCase();
  let best = null;
  for (const profile of NICHES) {
    const hit = kw => text => (kw instanceof RegExp ? kw.test(text) : text.includes(kw));
    const matched = profile.kw.filter(kw => hit(kw)(niche));
    // A remark about renovation in a brief must not turn a different business into a contractor.
    if (!matched.length && niche.trim() && ['repair','construction'].includes(profile.id)) continue;
    const weak = profile.kw.filter(kw => !hit(kw)(niche) && hit(kw)(rest));
    const score = matched.length * 3 + weak.length;
    if (score > 0 && (!best || score > best.score)) best = { profile, score };
  }
  return best ? best.profile : GENERIC_NICHE;
}
