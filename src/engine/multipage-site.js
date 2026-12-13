import { generate } from './index.js';
import { createSeoArtifacts } from './seo-artifacts.js';

// Explicit page briefs; never invent public domains or business content.
export function generateMultipageSite({origin,pages} = {}, options = {}) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 30) throw new TypeError('Expected 1–30 page briefs');
  const seen = new Set();
  for (const page of pages) {
    if (!page || typeof page.path !== 'string' || !/^\/(?:[a-z0-9][a-z0-9-]*\/)*$/.test(page.path) || seen.has(page.path)) throw new TypeError('Invalid or duplicate page route');
    if (!page.project || typeof page.project !== 'object' || Array.isArray(page.project)) throw new TypeError('Missing page brief');
    seen.add(page.path);
  }
  if (!seen.has('/')) throw new TypeError('Homepage route is required');
  const seo = origin === undefined ? null : createSeoArtifacts({origin,paths:[...seen]});
  const files = Object.assign(Object.create(null),seo?.files);
  const reports = [];
  for (const [index,page] of pages.entries()) {
    const generated = generate({...page.project,canonicalUrl:seo?.urls[index] || ''},options);
    const filename = page.path.slice(1) + 'index.html';
    files[filename] = generated.html;
    reports.push({path:page.path,filename,audit:generated.audit});
  }
  return {files,pages:reports,ok:reports.every(page=>page.audit.ok)};
}
