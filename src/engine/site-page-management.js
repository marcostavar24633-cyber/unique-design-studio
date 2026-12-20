const validRoute = path => typeof path === 'string' && path.length <= 200 && /^\/(?:[a-z0-9][a-z0-9-]*\/)*$/.test(path);
export function editSitePages(pages, action) {
  if (!Array.isArray(pages) || pages.length < 1 || pages.length > 30 || pages.some(p=>!p || !validRoute(p.path) || !p.project || typeof p.project !== 'object' || Array.isArray(p.project))) throw new TypeError('Invalid pages');
  const routes = new Set(pages.map(p=>p.path));
  if (routes.size !== pages.length || !routes.has('/')) throw new TypeError('Invalid page routes');
  if (!action || typeof action !== 'object') throw new TypeError('Invalid action');
  const index = pages.findIndex(p=>p.path === action.path);
  const next = pages.slice();
  const requireNewRoute = () => {
    if (!validRoute(action.newPath) || routes.has(action.newPath)) throw new TypeError('Invalid or occupied route');
  };
  switch (action.type) {
    case 'add':
      requireNewRoute();
      if (pages.length >= 30 || !action.project || typeof action.project !== 'object' || Array.isArray(action.project)) throw new TypeError('Invalid new page');
      next.push({path:action.newPath,label:String(action.label || '').slice(0,80),project:structuredClone(action.project)});
      break;
    case 'duplicate':
      requireNewRoute();
      if (index < 0 || pages.length >= 30) throw new TypeError('Cannot duplicate page');
      next.push({...structuredClone(pages[index]),path:action.newPath});
      break;
    case 'rename':
      requireNewRoute();
      if (index < 0 || action.path === '/') throw new TypeError('Cannot rename route');
      next[index] = {...pages[index],path:action.newPath};
      break;
    case 'label':
      if (index < 0 || typeof action.label !== 'string') throw new TypeError('Invalid label');
      next[index] = {...pages[index],label:action.label.trim().slice(0,80)};
      break;
    case 'remove':
      if (index < 0 || action.path === '/') throw new TypeError('Cannot remove homepage');
      next.splice(index,1);
      break;
    default: throw new TypeError('Unknown page action');
  }
  return next;
}
