const collator = new Intl.Collator('ru', { numeric: true, sensitivity: 'base' });
const fold = value => String(value || '').toLowerCase().replaceAll('ё', 'е');

export function selectProjects(library, query, favoritesOnly, order) {
  const words = fold(query).trim().split(/\s+/);
  const items = library.map(({raw, favorite}, index) => ({raw, favorite, index}))
    .filter(({raw, favorite}) => {
      if (favoritesOnly && !favorite) return false;
      const text = fold([raw.brand, raw.niche, raw.title, raw.city].join(' '));
      return words.every(word => text.includes(word));
    });
  // Saving replaces an entry and moves it to the end of the registry.
  if (order === 'recent') items.reverse();
  if (order === 'name') items.sort((a,b) => collator.compare(
    a.raw.brand || a.raw.niche || '', b.raw.brand || b.raw.niche || ''));
  return items;
}

export function previewDocument(html) {
  // The static preview cannot run scripts, send forms or navigate through links.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script,iframe,object,embed,base,meta[http-equiv]').forEach(node => node.remove());
  doc.querySelectorAll('a,area').forEach(node => node.removeAttribute('href'));
  const style = doc.createElement('style');
  style.textContent = '*{animation:none!important;transition:none!important} body{pointer-events:none}';
  doc.head.append(style);
  return '<!doctype html>' + doc.documentElement.outerHTML;
}
