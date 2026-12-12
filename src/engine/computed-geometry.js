import { stream } from './util.js';

// Each row fills twelve tracks. Keep DOM order and reserve space for longer labels.
export function planRows(items, width, seed) {
  const rand = stream(seed, 'row-width-' + width);
  const spans = [];
  while (spans.length < items.length) {
    const start = spans.length;
    const left = items.length - start;
    const short = item => item.title.length <= 18 && item.text.length <= 55 && item.price.length <= 10;
    if (width < 560) {
      const pair = left >= 2 && short(items[start]) && short(items[start+1]) && rand() < 0.65;
      spans.push(...(pair ? [6,6] : [12]));
      continue;
    }
    const trio = width >= 860 && left >= 3 && left !== 4 && (left === 3 || rand() < 0.5);
    const count = trio ? 3 : Math.min(left,2);
    const row = items.slice(start,start+count);
    const weights = row.map(item => 1 + rand() + Math.min(1,(item.title.length*3+item.text.length)/180));
    const sizes = row.map(()=>count===3 ? 3 : 4);
    for (let free = 12-sizes[0]*count; free>0; free--) {
      const needs = weights.map((weight,i)=>weight/sizes[i]);
      sizes[needs.indexOf(Math.max(...needs))]++;
    }
    spans.push(...sizes);
  }
  return spans;
}

export function computedGeometryCss(project, vs) {
  const options = project.passthrough;
  if (options?.geometryVersion !== 1 || options.designReferences?.length || project.brandProfile ||
      project.architecture?.mode === 'exact' || options.artDirectionPreset) return '';
  const rand = stream(vs.seed,'geometry');
  const radius = Math.round(8 + rand()*16);
  const corner = Math.round(radius*(0.5+rand()));
  let css = '';
  if (!options.buttonStyle && !['underline','pill'].includes(vs.button.id)) {
    const pad = Math.max(12, Math.round(20+rand()*12-project.cta.length/3));
    css += 'main .ds-button[data-cta="primary"]{border-radius:'+radius+'px '+corner+'px!important;padding-inline:'+pad+'px;min-height:44px;max-width:100%;white-space:normal;overflow-wrap:anywhere}';
  }
  const items = project.services;
  if (items.length < 2 || items.length > 12 || vs.commerce?.tools || vs.commerce?.cart ||
      options.itemsMechanic || options.cardEffect || !['none','expand'].includes(vs.variants.itemsMechanic) ||
      !['product','cards','menu'].includes(vs.variants.items)) return css;
  const list = '#items .items:not(:has(details[open]))';
  const gap = Math.round(10+rand()*10);
  css += list+'{container-type:inline-size;display:grid;grid-template-columns:repeat(12,minmax(0,1fr));grid-auto-flow:row;gap:'+gap+'px min(1.5%,'+gap+'px)}';
  css += list+'>.item{grid-column:span 12;grid-row:auto;min-width:0;overflow-wrap:anywhere;border-radius:'+corner+'px '+radius+'px}';
  for (const width of [320,560,860]) {
    const spans = planRows(items,width,vs.seed);
    css += '@container (min-width:'+width+'px){'+spans.map((span,i)=>
      list+'>.item:nth-child('+(i+1)+'){grid-column:span '+span+'}').join('')+'}';
  }
  if (vs.variants.items === 'menu') {
    css += '@container (max-width:559px){'+list+'>.item .item__body{display:flex;flex-direction:column;align-items:stretch}}';
  }
  return css;
}
