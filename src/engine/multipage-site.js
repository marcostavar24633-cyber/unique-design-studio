import { generate } from './index.js';
import { createSeoArtifacts } from './seo-artifacts.js';

// Explicit page briefs; never invent public domains or business content.
export function generateMultipageSite({origin,pages,sharedProject = {}} = {}, options = {}) {
  if (!Array.isArray(pages) || !pages.length || pages.length > 30) throw new TypeError('Expected 1–30 page briefs');
  if (!sharedProject || typeof sharedProject !== 'object' || Array.isArray(sharedProject)) throw new TypeError('Invalid shared project');
  const sharedKeys = ['brand','lang','palette','accent','brandProfile','fonts','tier','navStyle','buttonStyle','sectionLayout','motionStyle','imageMask','artDirectionPreset'];
  const shared = Object.fromEntries(sharedKeys.filter(key=>Object.hasOwn(sharedProject,key)).map(key=>[key,sharedProject[key]]));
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
  const escape = value => String(value).replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  for (const [index,page] of pages.entries()) {
    const commonSite = sharedProject.site || {};
    const pageSite = page.project.site || {};
    const site = {...commonSite,...pageSite};
    for (const key of ['contacts','header','footer','settings','fieldStates']) {
      site[key] = {...commonSite[key],...pageSite[key]};
    }
    const generated = generate({...shared,...page.project,site,canonicalUrl:seo?.urls[index] || ''},options);
    const filename = page.path.slice(1) + 'index.html';
    const depth = page.path.split('/').filter(Boolean).length;
    const prefix = '../'.repeat(depth);
    const links = pages.map(target => {
      const href = prefix + target.path.slice(1) + 'index.html';
      const label = String(target.label || target.project.title || target.path).slice(0,80);
      return '<a href="' + escape(href) + '"' + (target.path === page.path ? ' aria-current="page"' : '') + '>' + escape(label) + '</a>';
    }).join(' · ');
    files[filename] = generated.html.replace('</header>', '<nav aria-label="Pages" style="padding:12px;display:flex;flex-wrap:wrap;gap:12px">' + links + '</nav></header>');
    reports.push({path:page.path,filename,audit:generated.audit});
  }
  return {files,pages:reports,ok:reports.every(page=>page.audit.ok)};
}
