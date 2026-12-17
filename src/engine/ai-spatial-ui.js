// Bounded procedural spatial styling for semantic HTML. No provider CSS, markup,
// scripts, external assets or animation code enter this contract.
import {validateSpatialContour,spatialContourImage} from './ai-spatial-contour.js';
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

export function validateSpatialStyle(input,role){
 if(input===null||input===undefined)return {};
 if(typeof input!=='object'||Array.isArray(input))return null;
 const {type,depth}=input;
 if(!['surface','extrusion'].includes(type)||!integer(depth,1,12))return null;
 if(type==='extrusion'&&!['heading','metric'].includes(role))return null;
 const fields=type==='extrusion'?['type','depth','lightAngle','gloss']:
  ['type','depth','lightAngle','gloss','radius','contour',...(role==='action'?['tiltX','tiltY']:[])];
 if(Object.keys(input).some(key=>!fields.includes(key)))return null;
 const out={type,depth,lightAngle:135,gloss:35};
 const limits=[['lightAngle',0,359],['gloss',0,100]];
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
  const layers=depth=>[
   px(-x)+' '+px(-y)+' 0 rgba(255,255,255,'+(.10+s.gloss*.003).toFixed(2)+')',
   ...Array.from({length:depth},(_,i)=>px(x*(i+1))+' '+px(y*(i+1))+' 0 rgba(0,0,0,.23)')
  ].join(',');
  variables.push('--sp-text-shadow:'+layers(s.depth),'--sp-text-shadow-mobile:'+layers(Math.max(1,Math.ceil(s.depth/2))));
 }else{
  variables.push('--sp-radius:'+px(s.radius));
  if(s.contour){
   const image=spatialContourImage(s,palette);
   if(image){variables.push('--sp-contour-image:'+image);contourAttribute=' data-ai-spatial-contour="true"';}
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
@media(max-width:700px){
 .ai-composition{--sp-scale:.5}
 .ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:var(--sp-text-shadow-mobile)}
}
@media(prefers-reduced-motion:reduce){
 .ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{transform:none;transition:none}
}
@media(forced-colors:active),(prefers-contrast:more){
 .ai-section[data-ai-spatial-ui="surface"],.ai-element[data-ai-spatial-ui="surface"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-ui="surface"][data-ai-spatial-role="action"]>a{box-shadow:none}
 .ai-element[data-ai-spatial-ui="extrusion"]>:is(h1,h2,p){text-shadow:none}
 .ai-section[data-ai-spatial-contour="true"],.ai-element[data-ai-spatial-contour="true"]:not([data-ai-spatial-role="action"]),.ai-element[data-ai-spatial-contour="true"][data-ai-spatial-role="action"]>a{background-image:none;border-color:currentColor;border-radius:var(--sp-radius)}

}
`;
