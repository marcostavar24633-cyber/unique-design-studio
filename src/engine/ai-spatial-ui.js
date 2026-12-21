// Bounded procedural spatial styling for semantic HTML. No provider CSS, markup,
// scripts, external assets or animation code enter this contract.
import {validateSpatialContour,spatialContourImage} from './ai-spatial-contour.js';
import {contrast,mix,normalizeHex} from './color.js';
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

export function validateSpatialStyle(input,role){
 if(input===null||input===undefined)return {};
 if(typeof input!=='object'||Array.isArray(input))return null;
 const {type,depth}=input;
 if(!['surface','extrusion'].includes(type)||!integer(depth,1,12))return null;
 if(type==='extrusion'&&!['heading','metric'].includes(role))return null;
 const fields=type==='extrusion'?['type','depth','lightAngle','gloss','finish']:
  ['type','depth','lightAngle','gloss','radius','contour',...(role==='action'?['tiltX','tiltY']:[])];
 if(Object.keys(input).some(key=>!fields.includes(key)))return null;
 const out={type,depth,lightAngle:135,gloss:35};
 const limits=[['lightAngle',0,359],['gloss',0,100]];
 if(type==='extrusion'&&Object.hasOwn(input,'finish')){
  if(!['raised','engraved','satin'].includes(input.finish))return null;
  out.finish=input.finish;
 }
 if(type==='surface'){
  out.radius=12;limits.push(['radius',0,32]);
  if(Object.hasOwn(input,'contour')){
   const contour=validateSpatialContour(input.contour);
   if(!contour)return null;
   out.contour=contour;
  }
  if(role==='action'){out.tiltX=0;out.tiltY=0;limits.push(['tiltX',-8,8],['tiltY',-8,8]);}
 }
 for(const [key,min,max] of limits){
  if(Object.hasOwn(input,key)){
   if(!integer(input[key],min,max))return null;
   out[key]=input[key];
  }
 }
 return out;
}

const px=value=>(Math.round(value*100)/100||0)+'px';

// Keep every opaque side layer readable next to the original glyph. Unlike
// translucent black layers, these cannot accumulate into a dark halo.
function textRelief(palette,s,x,y,depth,travel=.11){
 const background=normalizeHex(palette?.background??'#ffffff');
 const foreground=normalizeHex(palette?.foreground??'#111111');
 if(!background||!foreground||contrast(background,foreground)<4.5)return 'none';
 const shade=(target,strength)=>{
  for(let i=8;i>0;i--){
   const color=mix(background,target,strength*i/8);
   if(contrast(color,foreground)>=4.5)return color;
  }
  return background;
 };
 // Bound total travel relative to the rendered font, including fluid sizes.
 const offset=(v,i)=>'calc('+Math.round(v*i*100)/100+' * min(1px, '+(travel/depth).toFixed(4)+'em))';
 const layers=[];
 if(s.finish==='engraved'){x=-x;y=-y;}
 if(s.gloss)layers.push(px(-x)+' '+px(-y)+' 0 '+shade('#ffffff',s.gloss*(s.finish==='satin'?.0025:.005)));
 for(let i=1;i<=depth;i++){
  const side=shade(foreground,s.finish==='satin'?.12+.14*i/depth:.16+.24*i/depth);
  layers.push(offset(x,i)+' '+offset(y,i)+' 0 '+side);
 }
 return layers.join(',');
}

// Output only fixed CSS identifiers and arithmetic on validated numbers.
export function spatialStyleAttributes(style,role,palette){
 const s=validateSpatialStyle(style,role);
 if(!s||!s.type)return {attribute:'',variables:''};
 const radians=s.lightAngle*Math.PI/180;
 const x=-Math.cos(radians),y=-Math.sin(radians);
 let contourAttribute='';
 const variables=[
  '--sp-depth:'+px(s.depth),
  '--sp-x:'+px(x*s.depth),
  '--sp-y:'+px(y*s.depth),
  '--sp-light-x:'+px(-x),
  '--sp-light-y:'+px(-y),
  '--sp-gloss:'+(s.gloss/100),
 ];
 if(s.type==='extrusion'){
  variables.push('--sp-text-shadow:'+textRelief(palette,s,x,y,s.depth),
   '--sp-text-shadow-mobile:'+textRelief(palette,s,x,y,Math.ceil(s.depth/2),.065));
 }else{
  variables.push('--sp-radius:'+px(s.radius));
  if(s.contour){
   const image=spatialContourImage(s,palette);
   if(image){variables.push('--sp-contour-image:'+image);contourAttribute=' data-ai-spatial-contour="true"';}
  }
  if(role==='section'&&!s.contour){
   // A local vector bevel follows the validated light angle, no provider markup.
   const rim=`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100" preserveAspectRatio="none"><path d="M2 96V2H96" fill="none" stroke="white" stroke-opacity="${.10+s.gloss*.002}" stroke-width="1" vector-effect="non-scaling-stroke" transform="rotate(${s.lightAngle-135} 50 50)"/><path d="M98 4V98H4" fill="none" stroke="black" stroke-opacity=".12" stroke-width="1" vector-effect="non-scaling-stroke" transform="rotate(${s.lightAngle-135} 50 50)"/></svg>`;
   variables.push('--sp-facet-image:url(data:image/svg+xml,'+encodeURIComponent(rim).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase())+')');
  }
  if(role==='action')variables.push('--sp-tilt-x:'+s.tiltX+'deg','--sp-tilt-y:'+s.tiltY+'deg');
 }
 return {attribute:' data-ai-spatial-ui="'+s.type+'"'+contourAttribute,variables:variables.join(';')};
}

// These styles never replace foreground/background colors. The composition's
// original high-contrast color pair, actual text, links and reading order remain.
export const spatialUiCss=`
.ai-composition{--sp-scale:1}
.ai-section[data-ai-spatial-ui="surface"],.ai-element[data-ai-spatial-ui="surface"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{
 box-sizing:border-box;min-width:0;background-color:var(--sp-section-bg,#fff);border:1px solid currentColor;border-radius:var(--sp-radius);box-shadow:calc(var(--sp-x)*var(--sp-scale)) calc(var(--sp-y)*var(--sp-scale)) calc(var(--sp-depth)*1.25*var(--sp-scale)) rgba(0,0,0,.24),inset var(--sp-light-x) var(--sp-light-y) 0 rgba(255,255,255,calc(.14 + var(--sp-gloss)*.24)),inset calc(-1*var(--sp-light-x)) calc(-1*var(--sp-light-y)) 0 rgba(0,0,0,.16)
}
.ai-section[data-ai-spatial-ui="surface"]{margin-block:calc(var(--sp-depth)*var(--sp-scale))}
.ai-section[data-ai-spatial-ui="surface"]:not([data-ai-spatial-contour]):not([style*="background-image:"]){background-image:var(--sp-facet-image,none);background-size:100% 100%;background-repeat:no-repeat}
.ai-section[data-ai-spatial-ui="surface"]:not([data-ai-spatial-contour]){
 box-shadow:inset var(--sp-light-x) var(--sp-light-y) 2px rgb(255 255 255/.24),calc(var(--sp-x)*var(--sp-scale)) calc(var(--sp-y)*var(--sp-scale)) 0 color-mix(in srgb,var(--sp-section-bg,#fff) 84%,#000),calc(var(--sp-x)*var(--sp-scale)) calc(var(--sp-y)*var(--sp-scale)*1.5) calc(var(--sp-depth)*2*var(--sp-scale)) #0003
}
.ai-element[data-ai-spatial-ui="surface"]:is([data-ai-spatial-role="text"],[data-ai-spatial-role="list"]):not([data-ai-spatial-contour]){
 border-color:color-mix(in srgb,currentColor 22%,transparent);border-inline-start:2px solid color-mix(in srgb,currentColor 36%,transparent);box-shadow:inset 1px 1px 1px #fff3,0 calc(var(--sp-depth)*var(--sp-scale)) calc(var(--sp-depth)*2*var(--sp-scale)) #0002
}
.ai-element[data-ai-spatial-ui="surface"]:is([data-ai-spatial-role="text"],[data-ai-spatial-role="list"])>p{margin-block:0;overflow-wrap:anywhere}
.ai-element[data-ai-spatial-ui="surface"]:not([data-ai-spatial-role="action"]){padding:clamp(8px,2vw,16px)}
.ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{padding:10px 18px;min-height:44px;max-width:100%;overflow-wrap:anywhere}
.ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:var(--sp-text-shadow)}
/* SVG geometry is painted behind the actual HTML; no clip-path or canvas hit areas. */
.ai-section[data-ai-spatial-contour="true"],.ai-element[data-ai-spatial-contour="true"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-contour="true"][data-ai-spatial-role="action"]>a{
 background-image:var(--sp-contour-image);background-repeat:no-repeat;background-size:100% 100%;background-position:center;border-color:transparent;border-radius:0;box-shadow:none
}

@media(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{transition:transform .16s ease}
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a:hover:not(:focus-visible){transform:perspective(600px) rotateX(var(--sp-tilt-x)) rotateY(var(--sp-tilt-y)) translateY(-1px)}
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a:active:not(:focus-visible){transform:translateY(2px)}
}
/* Painted side wall, bevel and cast shadow share the same light vector. */
.ai-element[data-ai-spatial-ui="surface"]:is([data-ai-spatial-role="action"],[data-ai-spatial-role="image"]):not([data-ai-spatial-contour]){
 --dx:calc(var(--sp-x)*var(--sp-scale));--dy:calc(var(--sp-y)*var(--sp-scale));
 --lift:calc(var(--sp-depth)*var(--sp-scale));
 --rim:inset var(--sp-light-x) var(--sp-light-y) 2px rgb(255 255 255 / var(--sp-gloss)),inset calc(-1*var(--sp-light-x)) calc(-1*var(--sp-light-y)) 2px #0003;
 --wall:var(--rim),calc(.5*var(--dx)) calc(.5*var(--dy)) 0 var(--face),var(--dx) var(--dy) 0 color-mix(in srgb,var(--face) 68%,#000),calc(1.5*var(--dx)) calc(1.8*var(--dy)) calc(1.8*var(--lift)) #0004;
 margin-block:var(--lift)
}
.ai-element[data-ai-spatial-role="action"]:not([data-ai-spatial-contour]){
 --face:var(--sp-section-fg,#111)
}
.ai-element[data-ai-spatial-role="action"]:not([data-ai-spatial-contour])>a{
 color:var(--sp-section-bg,#fff);background-color:var(--face);border-color:transparent;
 box-shadow:var(--wall);text-decoration:none;font-weight:600;justify-content:center;
 background-image:var(--ai-material,linear-gradient(180deg,rgb(255 255 255 / calc(.36*var(--sp-gloss))),transparent 22%,transparent 80%,#0002))
}
.ai-element[data-ai-spatial-role="action"]>a:focus-visible{outline:3px solid currentColor;outline-offset:-5px;text-decoration:underline}
.ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="image"]:not([data-ai-spatial-contour]){
 --face:var(--sp-section-bg,#fff);border-color:transparent;box-shadow:var(--wall);
 padding:clamp(4px,calc(var(--lift) + 3px),12px);align-self:start;
 background-image:linear-gradient(145deg,#fff3,transparent 50%,#0001)
}
.ai-element[data-ai-spatial-role="image"]:not([data-ai-spatial-contour])>img{
 display:block;border-radius:var(--ai-image-radius,max(0px,calc(var(--sp-radius) - var(--lift))));outline:1px solid #0002;outline-offset:-1px
}
@media(hover:hover) and (pointer:fine) and (min-width:701px) and (prefers-reduced-motion:no-preference){
 .ai-element[data-ai-spatial-role="image"]:not([data-ai-spatial-contour]){transition:transform .23s ease}
 .ai-element[data-ai-spatial-role="image"]:not([data-ai-spatial-contour]):hover{
  transform:perspective(950px) rotateX(3deg) rotateY(-2deg) translateY(-3px)
 }
}
@media(prefers-reduced-motion:no-preference){
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]:not([data-ai-spatial-contour])>a:active{
  transform:translate(calc(.7*var(--dx)),calc(.7*var(--dy)));box-shadow:var(--rim),0 1px 3px #0004
 }
}
@media(forced-colors:active),(prefers-contrast:more){
 .ai-element[data-ai-spatial-role="action"]>a,.ai-element[data-ai-spatial-role="image"]{
  box-shadow:none!important;background-image:none!important;transform:none!important;border-color:currentColor!important
 }
 .ai-element[data-ai-spatial-role="action"]>a{text-decoration:underline}
}
.ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p)::selection{text-shadow:none}
@media print{
 .ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:none!important}
}
@media(max-width:700px){
 .ai-composition{--sp-scale:.5}
 .ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:var(--sp-text-shadow-mobile)}
}
@media(prefers-reduced-motion:reduce){
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{transform:none;transition:none}
}
@media(forced-colors:active),(prefers-contrast:more){
 .ai-section[data-ai-spatial-ui="surface"],.ai-element[data-ai-spatial-ui="surface"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{box-shadow:none!important;background-image:none!important}
 .ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:none}
 .ai-section[data-ai-spatial-contour="true"],.ai-element[data-ai-spatial-contour="true"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-contour="true"][data-ai-spatial-role="action"]>a{background-image:none;border-color:currentColor;border-radius:var(--sp-radius)}

}
`;
