import { inspectLayout, correctTypography, improvesLayout } from './ai-layout-review.js';

// Count horizontal bands containing edges, ignoring solid background fills.
export function detailedBands(pixels, width, height) {
  let total = 0;
  for (let band = 0; band < 10; band++) {
    let edges = 0;
    for (let y = Math.floor(band*height/10); y < Math.floor((band+1)*height/10); y+=2) {
      for (let x = 1; x < width; x+=2) {
        const i = (y*width+x)*4;
        if (Math.abs(pixels[i]-pixels[i-4]) + Math.abs(pixels[i+1]-pixels[i-3]) +
            Math.abs(pixels[i+2]-pixels[i-2]) > 120) edges++;
      }
    }
    if (edges > width/16) total++;
  }
  return total;
}

// Rasterize only the validated sandbox document. Browsers can disallow canvas
// reads for foreignObject; in that case ranking uses layout measurements only.
async function snapshot(doc, width, height) {
  const root = doc.createElement('div');
  root.setAttribute('style','background:white;min-height:100%;display:flow-root');
  root.append(doc.querySelector('style').cloneNode(true),doc.querySelector('main').cloneNode(true));
  for (const img of root.querySelectorAll('img')) {
    if (!/^data:image\/(png|jpe?g|gif|webp|avif)[;,]/i.test(img.getAttribute('src'))) img.removeAttribute('src');
  }
  const body = new XMLSerializer().serializeToString(root);
  if (body.length > 8000000) return null;
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'"><foreignObject width="100%" height="100%">'+body+'</foreignObject></svg>';
  const image = new Image();
  image.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0);
  const bands = detailedBands(ctx.getImageData(0,0,width,height).data,width,height);
  return {canvas,bands};
}

export function rankDirections(results) {
  const pixels = results.every(r => r.views.length === 2 && r.views.every(v=>v.shot));
  const ranked = results.map(result => {
    const {issues,views} = result;
    const broken = issues.filter(i=>['overflow','clip','target'].includes(i.code)).length;
    const sparse = pixels ? views.filter(v=>v.shot.bands < 2).length : 0;
    const hidden = views.filter(v=>!v.heading).length;
    const actions = views.filter(v=>v.action).length;
    return {...result,broken,sparse,hidden,actions,pixels};
  });
  return ranked.sort((a,b)=>a.broken-b.broken || a.hidden-b.hidden ||
    a.issues.length-b.issues.length || a.sparse-b.sparse || b.actions-a.actions);
}

export function preservesFirstScreen(before, after) {
  return before.length === after.length && before.every((v,i) =>
    v.width === after[i].width && (!v.heading || after[i].heading) && (!v.action || after[i].action));
}

export async function compareDirections(draft, options, active, inspect = inspectLayout) {
  const results = [];
  for (const option of options) {
    if (!active()) return [];
    let candidate = {...draft,composition:option.composition};
    if (Object.hasOwn(option,'assets')) candidate.assets = option.assets;
    let views = [];
    async function measure(doc,width) {
      if (width !== 390 && width !== 1280) return;
      const height = 800;
      const visible = node => node && node.getBoundingClientRect().bottom <= height;
      views.push({width,heading:!!visible(doc.querySelector('h1')),
        action:[...doc.querySelectorAll('.ai-element a')].some(visible),
        shot:await snapshot(doc,width,height).catch(()=>null)});
    }
    let issues = await inspect(candidate,measure);
    const before = issues.length;
    if (active() && issues.some(i=>i.fix || i.cropFix)) {
      const fixes = issues.map(i=>i.cropFix ? {...i,fix:i.cropFix} : i);
      const revised = {...candidate,composition:correctTypography(candidate.composition,fixes)};
      const originalViews = views;
      views = [];
      const next = await inspect(revised,measure);
      if (improvesLayout(issues,next) && preservesFirstScreen(originalViews,views)) {
        candidate = revised;
        issues = next;
      } else views = originalViews;
    }
    results.push({option,candidate,issues,views,before});
  }
  return rankDirections(results);
}
