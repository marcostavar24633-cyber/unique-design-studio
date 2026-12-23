import {detailProfile} from './mobile-photo-focus.js';

// Local, bounded evidence only. No semantic, aesthetic or provenance verdict.
// A single 32 x 32 sample is enough to identify an effectively blank asset.
export const PHOTO_SAMPLE_SIZE = 32;
export const MAX_PHOTO_SAMPLES = 24;
const raster = /^data:image\/(png|jpe?g|webp|gif|avif)[;,]/i;

export function summarizePhotoPixels(pixels) {
  if (!pixels?.length || pixels.length % 4) return null;
  let visible = 0;
  const min = [255,255,255], max = [0,0,0], buckets = new Map();
  for (let i=0;i<pixels.length;i+=4) {
    if (pixels[i+3] < 16) continue;
    visible++;
    const rgb = [pixels[i],pixels[i+1],pixels[i+2]];
    const key = rgb.map(v=>v>>5).join(',');
    const entry = buckets.get(key)||{count:0,sum:[0,0,0]};
    entry.count++;
    for (let j=0;j<3;j++) {
      min[j]=Math.min(min[j],rgb[j]); max[j]=Math.max(max[j],rgb[j]);
      entry.sum[j]+=rgb[j];
    }
    buckets.set(key,entry);
  }
  const fraction = visible/(pixels.length/4);
  const dominant = [...buckets.values()].sort((a,b)=>b.count-a.count)[0];
  const dominantColor = dominant ? '#'+dominant.sum.map(v=>Math.round(v/dominant.count).toString(16).padStart(2,'0')).join('') : null;
  const range = visible ? Math.max(...max.map((v,j)=>v-min[j])) : 0;
  const status = fraction<.02 ? 'transparent' : fraction>=.95&&range<=3 ? 'uniform' : 'sampled';
  return {status,visibleFraction:fraction,dominantColor,channelRange:range};
}

export function sampleEmbeddedPhoto(node,doc,{focus=false}={}) {
  // Never draw external URLs or SVGs, including when a browser happens to cache them.
  if (!raster.test(node?.currentSrc||node?.getAttribute('src')||'') || !node.naturalWidth || !node.naturalHeight) return null;
  try {
    const canvas=doc.createElement('canvas');
    canvas.width=canvas.height=PHOTO_SAMPLE_SIZE;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});
    if(!ctx)return null;
    ctx.drawImage(node,0,0,canvas.width,canvas.height);
    const pixels=ctx.getImageData(0,0,canvas.width,canvas.height).data;
    const evidence=summarizePhotoPixels(pixels);
    if(focus && evidence?.status==='sampled' && evidence.visibleFraction===1)
      evidence.profile=detailProfile(pixels,PHOTO_SAMPLE_SIZE);
    return evidence;
  } catch { return null; }
}

export function photoPixelWarning(evidence) {
  if (evidence?.status==='transparent') return 'почти полностью прозрачный кадр; проверьте исходное фото';
  if (evidence?.status==='uniform') return 'почти однородный кадр; проверьте, что это не пустая заглушка';
  return null;
}
