import {editSitePages} from './site-page-management.js';

// Keep page selection and unsaved editor content together.
export function createSitePageSession(initialPages, initialPath = '/') {
  let pages = structuredClone(initialPages);
  // Reuse the engine's validation without changing the stored labels.
  editSitePages(pages, {type:'label', path:'/', label:''});
  let activePath = initialPath;
  if (!pages.some(p => p.path === activePath)) throw new TypeError('Unknown active page');
  const snapshot = () => ({pages:structuredClone(pages), activePath});
  const withDraft = draft => {
    if (!draft || typeof draft !== 'object' || Array.isArray(draft)) throw new TypeError('Invalid draft');
    return pages.map(p => p.path === activePath ? {...p, project:structuredClone(draft)} : p);
  };
  return {
    snapshot,
    select(path, draft) {
      if (!pages.some(p => p.path === path)) throw new TypeError('Unknown page');
      pages = withDraft(draft);
      activePath = path;
      return snapshot();
    },
    edit(action, draft) {
      const next = editSitePages(withDraft(draft), action);
      if (action.path === activePath && action.type === 'rename') activePath = action.newPath;
      if (action.path === activePath && action.type === 'remove') activePath = '/';
      pages = next;
      return snapshot();
    }
  };
}
