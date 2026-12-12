const escapeXml = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
function publicOrigin(value) {
  try {
    const u = new URL(value);
    if (u.protocol !== 'https:' || u.username || u.password || u.search || u.hash || u.pathname !== '/') return null;
    return u.origin;
  } catch { return null; }
}
function safePath(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return null;
  if (/[?#<>"]/u.test(value) || value.includes('\\\\') || /\\s/u.test(value)) return null;
  if (value.split('/').some(part => part === '.' || part === '..')) return null;
  return value;
}
export function createSeoArtifacts({ origin, paths = ['/'], disallow = [], sitemapPath = '/sitemap.xml' } = {}) {
  const base = publicOrigin(origin);
  if (!base) throw new TypeError('Для SEO-файлов нужен публичный HTTPS origin без пути и параметров');
  if (!Array.isArray(paths) || !Array.isArray(disallow) || paths.length > 500 || disallow.length > 100) {
    throw new TypeError('Превышен допустимый размер списка URL');
  }
  const normalized = [...new Set(paths.map(safePath))];
  if (!normalized.length || normalized.some(path => path === null)) throw new TypeError('Каждый URL должен быть безопасным абсолютным путём');
  const blocked = [...new Set(disallow.map(safePath))];
  if (blocked.some(path => path === null)) throw new TypeError('Некорректный путь Disallow');
  const safeSitemapPath = safePath(sitemapPath);
  if (!safeSitemapPath) throw new TypeError('Некорректный путь sitemap');
  const mapUrl = base + safeSitemapPath;
  const urls = normalized.map(path => `  <url><loc>${escapeXml(base + path)}</loc></url>`).join('\\n');
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>\\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\\n${urls}\\n</urlset>\\n`;
  const robots = ['User-agent: *', ...blocked.map(path => `Disallow: ${path}`), `Sitemap: ${mapUrl}`].join('\\n') + '\\n';
  return { files: { 'sitemap.xml': sitemap, 'robots.txt': robots }, urls: normalized.map(path => base + path) };
}
