// Project local contrast onto each axis of the already decoded 32 × 32 sample.
// This measures visible detail, not the identity or importance of a subject.
export function detailProfile(pixels, size) {
  if (!Number.isInteger(size) || size < 8 || size > 64 || pixels?.length !== size*size*4) return null;
  const x = new Float64Array(size), y = new Float64Array(size);
  let total = 0, count = 0;
  for (let row=1; row<size-1; row++) {
    for (let col=1; col<size-1; col++) {
      const i = (row*size+col)*4;
      if (pixels[i+3] < 240) return null;
      let edge = 0;
      for (let k=i; k<i+3; k++) {
        edge = Math.max(edge,Math.abs(pixels[k+4]-pixels[k-4]),Math.abs(pixels[k+4*size]-pixels[k-4*size]));
      }
      // Ignore smooth light gradients, limit the weight of very bright edges.
      const weight = Math.min(96,Math.max(0,edge-24));
      if (!weight) continue;
      x[col]+=weight; y[row]+=weight; total+=weight; count++;
    }
  }
  return count>=20 && total>=800 ? {x,y,total} : null;
}

// For object-fit:cover, object-position is the fraction of the *overflow*
// removed at the leading edge, not a coordinate in the source image.
export function mobileCrop(profile, sourceRatio, frameRatio, position) {
  if (!profile || ![sourceRatio,frameRatio].every(n=>Number.isFinite(n)&&n>0)) return null;
  const horizontal = sourceRatio>frameRatio;
  const extent = horizontal ? frameRatio/sourceRatio : sourceRatio/frameRatio;
  if (extent>=.6 || extent<.2) return null;
  const coords = /^(\d+(?:\.\d+)?)% (\d+(?:\.\d+)?)%$/.exec(position);
  if (!coords) return null;
  const offset = Number(coords[horizontal ? 1 : 2]);
  if (offset>100) return null;
  const histogram = horizontal ? profile.x : profile.y;
  const visible = percent => {
    const start = (1-extent)*percent/100*histogram.length;
    const end = start+extent*histogram.length;
    let sum = 0;
    for (let i=Math.floor(start); i<Math.min(end,histogram.length); i++) {
      sum+=histogram[i]*(Math.min(i+1,end)-Math.max(i,start));
    }
    return sum/profile.total;
  };
  const current=visible(offset);
  let center=0;
  for (let i=0;i<histogram.length;i++) center+=(i+.5)*histogram[i];
  center/=profile.total*histogram.length;
  const target=Math.round(100*Math.max(0,Math.min(1,(center-extent/2)/(1-extent))));
  const projected=visible(target);
  const field=horizontal?'mobileFocalX':'mobileFocalY';
  const fix=offset===50 && current<=.5 && projected>=.85 && projected-current>=.4 ? {[field]:target} : null;
  return {current,projected,field,offset,fix};
}

// Only accept a change measured on the same axis at every phone width.
// Keep evidence out of serialized drafts and issue reports.
const measurements = new WeakMap();
export function recordMobileCrop(issues, key, width, crop) {
  if (!crop) return;
  if (!measurements.has(issues)) measurements.set(issues,new Map());
  const byKey=measurements.get(issues);
  if (!byKey.has(key)) byKey.set(key,new Map());
  byKey.get(key).set(width,crop);
}

export function proposeMobileCrops(issues, phoneWidths) {
  for (const [key,views] of measurements.get(issues)??[]) {
    const first=views.get(phoneWidths[0]);
    if (!first?.fix) continue;
    const field=first.field, value=first.fix[field];
    if (!phoneWidths.every(w=>views.get(w)?.fix?.[field]===value)) continue;
    const [sectionId,elementIndex]=JSON.parse(key);
    issues.push({code:'photo-focus',sectionId,elementIndex,width:phoneWidths[0],
      message:'При кадрировании на телефоне теряются контрастные детали',fix:first.fix});
  }
}

export function verifiedMobileCrops(before, after, phoneWidths) {
  return before.every(issue=>{
    if (issue.code!=='photo-focus') return true;
    const key=JSON.stringify([issue.sectionId,issue.elementIndex]);
    return phoneWidths.every(width=>{
      const a=measurements.get(before)?.get(key)?.get(width);
      const b=measurements.get(after)?.get(key)?.get(width);
      return a?.fix && b && a.field===b.field && b.offset===a.fix[a.field] &&
        b.current>=.85 && b.current-a.current>=.4;
    });
  });
}
