import {createSitePageSession} from '../src/engine/site-page-session.js';

// The active draft lives only at the root so legacy saves and undo stay current.
const commonKeys = ['id','brand','lang','site','palette','paletteLocked','accent','accentLocked',
  'fonts','tier','brandProfile','navStyle','buttonStyle','typeStyle','motionStyle','sectionLayout'];

export function pageDraft({sitePages, ...draft}) { return draft; }

export function pageSession(raw) {
  const draft = pageDraft(raw);
  if (!Object.hasOwn(raw,'sitePages')) {
    return createSitePageSession([{path:'/',label:'Главная',project:draft}]);
  }
  const {activePath,pages} = raw.sitePages;
  if (!Array.isArray(pages) || pages.length > 30) throw new TypeError('Некорректный список страниц');
  return createSitePageSession(pages.map(page => {
    if (page.path === activePath) return {...page,project:draft};
    if (!page.project || typeof page.project !== 'object' || Array.isArray(page.project) || Object.hasOwn(page.project,'sitePages'))
      throw new TypeError('Повреждён черновик страницы');
    return {...page,project:{...page.project,...sharedFields(raw)}};
  }),activePath);
}

function sharedFields(raw) {
  return Object.fromEntries(commonKeys.map(key => [key,raw[key]]));
}

export function projectFromPages({pages,activePath}, raw) {
  const current = pages.find(page => page.path === activePath);
  const sitePages = {activePath,pages:pages.map(({path,label,project}) => {
    if (path === activePath) return {path,label};
    const local = pageDraft(project);
    for (const key of commonKeys) delete local[key];
    return {path,label,project:local};
  })};
  return {...current.project,...sharedFields(raw),sitePages};
}
