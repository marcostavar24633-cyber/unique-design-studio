// Conservative bounding envelope, not a pixel or artistic quality score.
// Paths use the convex hull of all control/end points; transformed rectangles
// overestimate curved outlines. A stroke envelope includes the default miter limit.
function points(s) {
  switch (s.type) {
    case 'circle': return [[s.cx-s.r,s.cy-s.r],[s.cx+s.r,s.cy+s.r]];
    case 'ellipse': return [[s.cx-s.rx,s.cy-s.ry],[s.cx+s.rx,s.cy+s.ry]];
    case 'rect': return [[s.x,s.y],[s.x+s.width,s.y+s.height]];
    case 'line': return [[s.x1,s.y1],[s.x2,s.y2]];
    case 'polygon': case 'polyline': return s.points;
    case 'path': return s.commands.flatMap(([command,...coordinates]) =>
      command==='Z'?[]:coordinates.filter((_,i)=>i%2===0).map((x,i)=>[x,coordinates[i*2+1]]));
    default: return [];
  }
}
function bounds(pts) {
  if(!pts.length)return null;
  const xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]);
  return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
}
function paintedBounds(s,gradients) {
  if(s.opacity===0)return null;
  const paint=(color,index)=>index===undefined
    ?typeof color==='string'&&color.toLowerCase()!=='none'
    :gradients[index].stops.some(stop=>(stop.opacity??1)>0);
  const stroke=(s.strokeWidth??1)>0&&paint(s.stroke,s.strokeGradient);
  const fill=s.type!=='line'&&paint(s.fill,s.fillGradient);
  if(!stroke&&!fill)return null;
  const b=bounds(points(s));
  if(!b)return null;
  const [x0,y0,x1,y1]=b,pad=stroke?(s.strokeWidth??1)*2:0;
  // Skip degenerate fill-only geometry, without claiming exact path coverage.
  if(!stroke&&(x0===x1||y0===y1))return null;
  const {translate:[tx,ty]=[0,0],scale:[sx,sy]=[1,1],rotate=0,origin:[ox,oy]=[0,0]}=s.transform??{};
  const a=rotate*Math.PI/180,c=Math.cos(a),q=Math.sin(a);
  const corners=[x0-pad,x1+pad].flatMap(x=>[y0-pad,y1+pad].map(y=>
    [tx+sx*(ox+(x-ox)*c-(y-oy)*q),ty+sy*(oy+(x-ox)*q+(y-oy)*c)]));
  return bounds(corners);
}
function union(scene) {
  const b=scene.shapes.map(s=>paintedBounds(s,scene.gradients??[])).filter(Boolean);
  return bounds(b.flatMap(([x,y,r,d])=>[[x,y],[r,d]]));
}
function outside([x,y,r,d],w,h){return r<=0||d<=0||x>=w||y>=h;}

/** Propose one common translation for an entirely off-canvas, already validated
 * AI motif. No rescaling, paint substitution, cropping or artwork rewriting.
 * Only bounded local gradients are supported; uncertain scenes stay as authored.
 * The caller must validate/render both original and proposed scene. */
export function proposeSvgFraming(scene) {
  if(scene.masks?.length||scene.shapes.some(s=>s.mask!==undefined)||
     scene.gradients?.some(g=>g.space==='scene'))return null;
  const box=union(scene);
  if(!box||!outside(box,scene.width,scene.height))return null;
  const [x,y,r,d]=box,w=r-x,h=d-y;
  // Plenty of margin is required; very large art may intentionally bleed.
  if(w<=0||h<=0||w>scene.width*.9||h>scene.height*.9)return null;
  const dx=(scene.width-w)/2-x,dy=(scene.height-h)/2-y;
  const shapes=scene.shapes.map(s=>{
    const [tx,ty]=s.transform?.translate??[0,0];
    return {...s,transform:{...s.transform,translate:[tx+dx,ty+dy]}};
  });
  if(shapes.some(s=>s.transform.translate.some(n=>!Number.isFinite(n)||Math.abs(n)>4096)))return null;
  const candidate={...scene,shapes},after=union(candidate);
  if(!after||after[0]<0||after[1]<0||after[2]>scene.width||after[3]>scene.height)return null;
  return candidate;
}
