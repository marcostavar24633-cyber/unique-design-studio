import {mobileCrop,recordMobileCrop,proposeMobileCrops,verifiedMobileCrops} from './mobile-photo-focus.js';
import { photoWarnings } from './ai-directions.js';
import { MAX_PHOTO_SAMPLES, sampleEmbeddedPhoto, photoPixelWarning } from './photo-pixel-quality.js';
import { validateAiComposition } from '../src/engine/ai-composition.js';
import { renderAiComposition } from '../src/engine/ai-composition-render.js';
import { renderEnrichment } from '../src/engine/ai-enrichment-render.js';

// 44 CSS px is a comfort recommendation, not a WCAG conformance verdict.
export function smallTouchTarget(rect) {
  return rect.width < 44 || rect.height < 44;
}

export function leadingFix(width) {
  return width <= 700 ? {mobileLineHeight:150} : {lineHeight:150};
}

export function clippedContent(box, style) {
  const clips = value => value === 'hidden' || value === 'clip';
  return box.scrollWidth > box.clientWidth + 1 ||
    (clips(style.overflowY) && box.scrollHeight > box.clientHeight + 1);
}

export const widths = [320, 375, 390, 768, 1024, 1280, 1440];

export function renderDraft(draft, options) {
  const base = renderAiComposition(draft.composition, draft.content);
  return draft.assets ? renderEnrichment(base, draft.composition, draft.assets,options) : base;
}

// All values come from the validated renderer. Never load a supplied HTML document.
const phoneWidths=widths.filter(w=>w<=700);
export function inspectPrimaryLayout(draft, measure) {
  return inspectLayout(draft,measure,{focus:true});
}

export async function inspectLayout(draft, measure, {focus=false}={}) {
  const {html, css} = renderDraft(draft);
  const frame = document.createElement('iframe');
  frame.setAttribute('sandbox', 'allow-same-origin');
  frame.setAttribute('aria-hidden', 'true');
  frame.tabIndex = -1;
  frame.style.cssText = 'position:fixed;left:-10000px;top:0;visibility:hidden;pointer-events:none;border:0;height:800px;max-width:none';
  const issues = [];
  const photoSamples = new Map(), photoReported = new Set(), photoIds = new Map();
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Layout timeout')), 5000);
      frame.onload = () => { clearTimeout(timer); resolve(); };
      frame.srcdoc = `<!doctype html><html lang="ru"><meta charset="utf-8">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
        <style>body{margin:0}${css}*{animation:none!important}</style><body>${html.replaceAll('loading="lazy"', 'loading="eager"')}</body></html>`;
      document.body.append(frame);
    });
    const doc = frame.contentDocument;
    const sections = [...doc.querySelectorAll('.ai-section')];
    if (sections.length !== draft.composition.sections.length) throw new Error('Invalid layout');
    for (const width of widths) {
      frame.style.width = width + 'px';
      frame.getBoundingClientRect();
      if (doc.documentElement.clientWidth !== width) throw new Error('Unexpected viewport');
      if (doc.documentElement.scrollWidth > width + 1) {
        issues.push({width, code:'overflow', message:'Страница шире экрана'});
      }
      // A responsive <picture> can select a different resource after a resize.
      // Let the browser update selection and decode only inline variants, no network.
      const responsive=[...doc.querySelectorAll('.ai-element picture img')];
      if(responsive.length){
        await new Promise(resolve=>{
          let tick;
          const timer=setTimeout(()=>{cancelAnimationFrame(tick);resolve();},250);
          tick=requestAnimationFrame(()=>{tick=requestAnimationFrame(()=>{clearTimeout(timer);resolve();});});
        });
        let timer;
        try{
          await Promise.race([
            Promise.all(responsive.filter(node=>/^data:image\//i.test(node.currentSrc)).map(node=>node.decode().catch(()=>{}))),
            new Promise(resolve=>{timer=setTimeout(resolve,1000);})
          ]);
        }finally{clearTimeout(timer);}

      }
      sections.forEach((section, index) => {
        const {id, elements} = draft.composition.sections[index];
        section.querySelectorAll('.ai-element').forEach((box, elementIndex) => {
          const element = elements[elementIndex];
          const node = element.role === 'image' ? box.querySelector('img') : box.firstElementChild;
          const style = frame.contentWindow.getComputedStyle(node);
          const size = parseFloat(style.fontSize);
          const add = (code, message, fix, cropFix) => issues.push({
            width, code, sectionId:id, elementIndex, message:element.contentKey + ' · ' + message, fix, cropFix
          });
          const mobile = width <= 700;
          if (element.role === 'image') {
            if (width === widths[0] && !node.alt.trim()) add('alt','проверьте, нужно ли описание изображения');
            if (/^data:image\/(png|jpe?g|webp|gif|avif)[;,]/i.test(node.currentSrc||node.getAttribute('src'))) {
              const photoStyle=mobile&&(element.style.mobileImageRatio||node.closest('picture'))?{...element.style,imageRatio:element.style.mobileImageRatio}:element.style;
              const warnings = photoWarnings(node.naturalWidth,node.naturalHeight,node.getBoundingClientRect().width,photoStyle);
              for (const {message,cropFix} of warnings) add('photo',message,undefined,cropFix);
              const src=node.currentSrc||node.getAttribute('src');
              if (!photoSamples.has(src) && photoSamples.size < MAX_PHOTO_SAMPLES){
                photoIds.set(src,photoIds.size);
                photoSamples.set(src,sampleEmbeddedPhoto(node,doc,{focus:focus&&mobile}));
              }
              if (focus && mobile && style.objectFit==='cover' && !element.style.imageFade &&
                  !element.style.mobileImageFade && !box.hasAttribute('data-ai-spatial-contour') &&
                  element.style.focalX===undefined && element.style.focalY===undefined) {
                const crop=mobileCrop(photoSamples.get(src)?.profile,node.naturalWidth/node.naturalHeight,
                  node.clientWidth/node.clientHeight,style.objectPosition);
                if(crop){
                  if(element.style.mobileFocalX!==undefined || element.style.mobileFocalY!==undefined) crop.fix=null;
                  recordMobileCrop(issues,JSON.stringify([id,elementIndex]),width,crop);
                }
              }
              // One report per placement and actual resource, even when reused
              // on several widths. A distinct desktop source gets its own sample.
              const reportKey=JSON.stringify([id,elementIndex,photoIds.get(src)]);
              if(!photoReported.has(reportKey)&&photoSamples.has(src)){
                photoReported.add(reportKey);
                const evidence=photoSamples.get(src);
                const warning=photoPixelWarning(evidence);
                if(warning)issues.push({width,code:'photo-pixels',sectionId:id,elementIndex,
                  message:element.contentKey+' · '+warning,pixelEvidence:evidence});
              }
            }
          }
          if (['text','list'].includes(element.role) && parseFloat(style.lineHeight) < size * 1.3) {
            add('leading','слишком плотные строки',leadingFix(width));
          }
          if (['text','list','action'].includes(element.role) && size < 16) {
            add('small', 'шрифт ' + size + ' px', mobile ? {mobileFontSize:16} : {fontSize:16});
          }
          if (element.role === 'heading' && mobile && size > 28) {
            const range = doc.createRange();
            range.selectNodeContents(node);
            // Four lines can already occupy half a 568px phone screen.
            const lines = new Set([...range.getClientRects()].map(r => Math.round(r.top))).size;
            if (lines > 4 || (lines >= 4 && node.getBoundingClientRect().height > 284)) add('heading', 'слишком высокий заголовок (' + lines + ' стр.)', {mobileFontSize:28});
          }
          if (element.role === 'action' && mobile && smallTouchTarget(node.getBoundingClientRect())) {
            add('target', 'сенсорная область меньше 44 × 44 px');
          }
          if (clippedContent(box, frame.contentWindow.getComputedStyle(box))) add('clip', 'содержимое выходит за границы');
        });
      });
      if (measure) await measure(doc,width);
    }
    if(focus) proposeMobileCrops(issues,phoneWidths);
    return issues;
  } finally {
    frame.remove();
  }
}

export function correctTypography(input, issues) {
  const checked = validateAiComposition(input);
  if (!checked.valid) throw new Error('Invalid composition');
  for (const {sectionId, elementIndex, fix} of issues) {
    if (!fix) continue;
    const section = checked.composition.sections.find(s => s.id === sectionId);
    Object.assign(section.elements[elementIndex].style, fix);
  }
  return checked.composition;
}

export function improvesLayout(before, after) {
  const key = i => JSON.stringify([i.width, i.sectionId, i.elementIndex, i.code, ['photo','photo-pixels'].includes(i.code) ? i.message : '']);
  if (after.length >= before.length || !verifiedMobileCrops(before,after,phoneWidths)) return false;
  const existing = new Map();
  for (const issue of before) {
    const k = key(issue);
    existing.set(k, (existing.get(k) || 0) + 1);
  }
  return after.every(issue => {
    const k = key(issue);
    const count = existing.get(k) || 0;
    if (!count) return false;
    existing.set(k, count - 1);
    return true;
  });
}
