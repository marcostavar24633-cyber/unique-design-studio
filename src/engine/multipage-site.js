import { generate } from './index.js';
import { createSeoArtifacts } from './seo-artifacts.js';

import { MAX_HTML, parseHtml, walk } from './html-lite.js';
import { esc } from './util.js';

// Check final markup, including navigation injected after the per-page audit.
function checkLinks(files, reports, origin) {
  const base = origin ? new URL(origin).origin : 'https://offline.invalid';
  const anchors = new Map();
  const links = [];
  const issues = [];
  for (const {filename, path} of reports) {
    // Embedded photographs need not consume the HTML parser's input budget.
    const html = files[filename].replace(/data:image\/[\w+.-]+;base64,[a-z0-9+/=]+/gi, '');
    const ids = new Set();
    anchors.set('/' + filename, ids);
    if (html.length > MAX_HTML) {
      issues.push({path, href:'', reason:'page-too-large-to-check'});
      anchors.set('/' + filename, null);
      continue;
    }
    const hrefs = new Set();
    walk(parseHtml(html), ({tag, attrs}) => {
      if (attrs.id) ids.add(attrs.id);
      if (tag === 'a' && attrs.href) hrefs.add(attrs.href);
    });
    for (const href of hrefs) links.push({path, href});
  }
  for (const {path, href} of links) {
    try {
      const url = new URL(href, base + path);
      if (url.origin !== base) continue;
      const target = decodeURIComponent(url.pathname).replace(/\/$/, '/index.html');
      const ids = anchors.get(target);
      if (ids === undefined) issues.push({path, href, reason:'missing-page'});
      else if (ids && url.hash && !ids.has(decodeURIComponent(url.hash.slice(1)))) {
        issues.push({path, href, reason:'missing-anchor'});
      }
    } catch {
      issues.push({path, href, reason:'invalid-url'});
    }
  }
  return issues;
}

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
      return '<a href="' + esc(href) + '"' + (target.path === page.path ? ' aria-current="page"' : '') + '>' + esc(label) + '</a>';
    }).join('');
    const navLabel = generated.project.lang.startsWith('en') ? 'Pages' : 'Страницы сайта';
    const nav = '<nav aria-label="' + navLabel + '" style="padding:12px var(--ds-gutter,12px);display:flex;flex-wrap:wrap;gap:12px;overflow-wrap:anywhere;max-height:30vh;overflow:auto">' + links + '</nav>';
    // A replacement callback keeps literal $ sequences in user labels intact.
    files[filename] = generated.html.replace('</header>', () => nav + '</header>');
    reports.push({path:page.path,filename,audit:generated.audit});
  }
  const linkIssues = checkLinks(files, reports, origin);
  return {files,pages:reports,linkIssues,ok:!linkIssues.length && reports.every(page=>page.audit.ok)};
}
