import {renderPageStyle as pageStyleCss,sectionFrame,SECTION_FRAME_CSS} from './ai-art-layout.js';
import { validateAiComposition } from './ai-composition.js';
import { safeUrl } from './util.js';
import {spatialStyleAttributes,spatialUiCss} from './ai-spatial-ui.js';
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// A single candidate in srcset must not contain whitespace or terminate in a comma.
function mobileImageSource(value){
 const url=safeUrl(value,{image:true});
 return url&&!/\s|,$/.test(url)?url:'';
}
export function renderAiComposition(input, content) {
  const result = validateAiComposition(input);
  if (!result.valid) throw new Error(result.errors.join('; '));
  const data = content || {};
  let heading = false, hasSpatial = false;
  // Read hasSpatial after the section walk so authored surfaces retain their own contour.
  const renderPageStyle = style => pageStyleCss(style, data.title || data.heading || '', hasSpatial);
  // One lighting direction per page; legacy pages without materials retain their own lights.
  const globalLight=result.composition.lighting?.angle??result.composition.sections.flatMap(s=>[s.style.material,...s.elements.map(e=>e.style.material)]).find(m=>m&&m.intensity>0)?.angle;
  const lit=style=>style&&globalLight!==undefined?{...style,lightAngle:globalLight}:style;
  const sections = result.composition.sections.map((section,index) => {
    const palette={background:section.style.background||'#ffffff',foreground:section.style.foreground||'#111111'};
    const materialLayer=m=>{
      if(!m||!m.intensity)return '';
      const alpha=Math.round(m.intensity*2.55).toString(16).padStart(2,'0');
      const shine=Math.round(m.intensity*m.reflectivity*0.0255).toString(16).padStart(2,'0');
      const spread=10+Math.round(m.roughness*0.35);
      return 'linear-gradient('+(globalLight??m.angle)+'deg,'+m.tint+alpha+',transparent '+(50-spread)+'%,#ffffff'+shine+' 50%,transparent '+(50+spread)+'%,'+m.tint+alpha+')';
    };
    const elements = section.elements.map(e => {
      if (!Object.hasOwn(data,e.contentKey)) throw new Error('Missing content: '+e.contentKey);
      const value = data[e.contentKey];
      if (['heading','text','metric'].includes(e.role) && typeof value !== 'string' && typeof value !== 'number') throw new Error('Expected scalar content');
      let html;
      switch(e.role) {
        case 'heading': { const tag = heading ? 'h2' : 'h1'; heading=true; html='<'+tag+'>'+esc(value)+'</'+tag+'>'; break; }
        case 'image': { const url=safeUrl(value?.src, {image:true}); if (!url) throw new Error('Invalid image URL'); html='<img src="'+esc(url)+'" alt="'+esc(value?.alt)+'" loading="lazy">';
          const mobile=mobileImageSource(value?.mobileSrc);
          if(mobile&&mobile!==url)html='<picture><source media="(max-width:700px)" srcset="'+esc(mobile)+'">'+html+'</picture>';
          break; }
        case 'action': { const url=safeUrl(value?.href); if (!url) throw new Error('Invalid action URL'); html='<a href="'+esc(url)+'">'+esc(value?.label)+'</a>'; break; }
        case 'list': { if (!Array.isArray(value)) throw new Error('Expected list'); html='<ul>'+value.map(v=>'<li>'+esc(v)+'</li>').join('')+'</ul>'; break; }
        default: html='<p>'+esc(value)+'</p>';
      }
      const t=e.style;
      const spatial=spatialStyleAttributes(lit(t.spatial),e.role,palette);
      if(spatial.attribute)hasSpatial=true;
      const imageStyle=e.role==='image'?[t.mobileOffsetX!==undefined && '--ai-mobile-offset-x:'+t.mobileOffsetX+'px',t.mobileOffsetY!==undefined && '--ai-mobile-offset-y:'+t.mobileOffsetY+'px',t.offsetX!==undefined && '--ai-offset-x:'+t.offsetX+'px',t.offsetY!==undefined && '--ai-offset-y:'+t.offsetY+'px',t.imageFade && '--ai-image-fade:linear-gradient('+t.imageFade.angle+'deg,#000 '+t.imageFade.start+'%,transparent 100%)',t.mobileImageFade && '--ai-mobile-image-fade:linear-gradient('+t.mobileImageFade.angle+'deg,#000 '+t.mobileImageFade.start+'%,transparent 100%)',t.imageRatio && '--ai-image-ratio:'+t.imageRatio,t.mobileImageRatio && '--ai-mobile-image-ratio:'+t.mobileImageRatio,t.imageFit && '--ai-image-fit:'+t.imageFit,t.imageRadius!==undefined && '--ai-image-radius:'+t.imageRadius+'px',(t.mobileFocalX!==undefined||t.mobileFocalY!==undefined)&&'--ai-mobile-position:'+(t.mobileFocalX??t.focalX??50)+'% '+(t.mobileFocalY??t.focalY??50)+'%','--ai-image-position:'+(t.focalX??50)+'% '+(t.focalY??50)+'%'].filter(Boolean).join(';'):'';
      const typography=[t.mobileFontWeight!==undefined && '--ai-mobile-weight:'+t.mobileFontWeight,t.mobileLineHeight!==undefined && '--ai-mobile-leading:'+(t.mobileLineHeight/100),t.mobileLetterSpacing!==undefined && '--ai-mobile-tracking:'+t.mobileLetterSpacing+'px',t.mobileSpan!==undefined && '--ai-mobile-span:'+t.mobileSpan,t.rowSpan!==undefined && '--ai-row-span:'+t.rowSpan,t.mobileFontSize!==undefined && '--ai-mobile-size:'+t.mobileFontSize+'px',t.fontSize!==undefined && '--ai-font:'+t.fontSize+'px',t.fontWeight!==undefined && 'font-weight:'+t.fontWeight,t.lineHeight!==undefined && 'line-height:'+(t.lineHeight/100),t.letterSpacing!==undefined && 'letter-spacing:'+t.letterSpacing+'px',t.align && 'text-align:'+t.align].filter(Boolean).join(';');
      return '<div class="ai-element"'+spatial.attribute+(spatial.attribute?' data-ai-spatial-role="'+e.role+'"':'')+' style="--col:'+e.column+';--span:'+e.span+';--row:'+e.row+';--mobile:'+e.mobileOrder+';'+typography+';'+imageStyle+(e.role==='action'&&t.material?';--ai-material:'+materialLayer(t.material):'')+(spatial.variables?';'+spatial.variables:'')+'">'+html+'</div>';
    }).join('');
    const s = section.style;
    const frame=sectionFrame(s);
    const spatial=spatialStyleAttributes(lit(s.spatial),'section',palette);
    const usesSpatial=Boolean(spatial.attribute)||section.elements.some(e=>e.style.spatial);
    if(usesSpatial)hasSpatial=true;
    const t=s.transition;
    const target=result.composition.sections[index+1]?.style.background||'#ffffff';
    const base=palette.background;
    const light=Math.round((t?.light??0)*0.9).toString(16).padStart(2,'0');
    const linear=(angle)=>'linear-gradient('+angle+'deg,'+base+','+target+')';
    const transition=t&&index<result.composition.sections.length-1?{
      atmosphere:linear(180),
      diagonal:linear(t.angle),
      mesh:'radial-gradient(ellipse at 20% 30%,#ffffff'+light+',transparent 65%),radial-gradient(ellipse at 80% 65%,'+target+',transparent 75%),'+linear(180),
      horizon:'radial-gradient(ellipse at 50% 50%,#ffffff'+light+',transparent 65%),'+linear(180),
      immersion:'linear-gradient(180deg,'+base+',color-mix(in srgb,'+base+' '+(100-Math.round(t.depth/2))+'%,#000000 '+Math.round(t.depth/2)+'%),'+target+')'
    }[t.kind]:'';
    const geometryAttributes=t?.geometry?' data-ai-transition-geometry="'+esc(JSON.stringify(t.geometry))+'" data-ai-transition-from="'+esc(base)+'" data-ai-transition-to="'+esc(target)+'" data-ai-transition-light="'+(globalLight??t.angle)+'"':'';
    const transitionHtml=transition?'<div class="ai-transition" aria-hidden="true"'+geometryAttributes+' style="--ai-transition-height:'+t.height+'px;--ai-transition-mobile:'+t.mobileHeight+'px;background:'+esc('linear-gradient(to bottom,'+base+' 0%,transparent 24%,transparent 76%,'+target+' 100%),'+transition)+'"></div>':'';
    const edge=s.edge;
    const nextBackground=result.composition.sections[index+1]?.style.background||'#ffffff';
    const edgeStyle=edge&&!s.spatial&&!transition?'--ai-edge-height:'+Math.max(...edge)+'px;--ai-edge-shape:polygon(0 0,100% 0,'+edge.map((n,i)=>[100*i/(edge.length-1),n]).reverse().map(([x,y])=>x+'% '+y+'px').join(',')+');--ai-edge-color:'+palette.background+';--ai-edge-next:'+nextBackground:'';
    const a=s.atmosphere;
    const atmosphere=a?'background-image:radial-gradient(ellipse '+a.size+'% '+a.size+'% at '+a.x+'% '+a.y+'%,'+a.color+Math.round(a.opacity*2.55).toString(16).padStart(2,'0')+',transparent 100%)':'';
    const style = [frame.variables,s.mobileColumns!==undefined && '--ai-mobile-columns:'+s.mobileColumns,s.columns!==undefined && '--ai-columns:'+s.columns,s.background && (s.spatial?'background-color:':'background:')+s.background,s.foreground && 'color:'+s.foreground,s.gap!==undefined && '--ai-gap:'+s.gap+'px',s.padding!==undefined && '--ai-padding:'+s.padding+'px',s.radius!==undefined && !spatial.attribute && 'border-radius:'+s.radius+'px',usesSpatial && '--sp-section-fg:'+palette.foreground,usesSpatial && '--sp-section-bg:'+(s.background||'#ffffff'),spatial.variables,[atmosphere.replace(/^background-image:/,''),materialLayer(s.material)].filter(Boolean).length?'background-image:'+ [atmosphere.replace(/^background-image:/,''),materialLayer(s.material)].filter(Boolean).join(','):'',edgeStyle].filter(Boolean).join(';');
    return '<section'+spatial.attribute+frame.attribute+' style="'+esc(style)+'" class="ai-section" id="ai-'+esc(section.id)+'" aria-label="'+esc(section.purpose)+'">'+elements+'</section>'+transitionHtml;
  }).join('');
  return {html:'<main class="ai-composition">'+sections+'</main>',css:'.ai-transition{height:var(--ai-transition-height);pointer-events:none}@media(max-width:700px){.ai-transition{height:var(--ai-transition-mobile)}}.ai-composition{max-width:1440px;margin:auto;padding:clamp(16px,4vw,64px)}.ai-section{background:#ffffff;color:#111111;display:grid;grid-template-columns:repeat(var(--ai-columns,12),minmax(0,1fr));gap:var(--ai-gap,clamp(12px,2vw,32px));padding:var(--ai-padding,clamp(24px,6vw,96px))}.ai-section[style*="--ai-edge-shape:"]{position:relative;margin-bottom:var(--ai-edge-height)}.ai-section[style*="--ai-edge-shape:"]::after{content:"";position:absolute;top:100%;left:0;right:0;height:var(--ai-edge-height);background:linear-gradient(to bottom,var(--ai-edge-color),var(--ai-edge-next,var(--ai-edge-color)));clip-path:var(--ai-edge-shape);mask-image:linear-gradient(to bottom,#000 0%,transparent 100%);pointer-events:none}.ai-element{grid-column:var(--col)/span var(--span);grid-row:var(--row)/span var(--ai-row-span,1);min-width:0;overflow-wrap:anywhere}.ai-element h1,.ai-element h2,.ai-element p,.ai-element a,.ai-element ul{font-size:var(--ai-font,revert);font-weight:inherit;line-height:inherit;letter-spacing:inherit}.ai-element a{background-image:var(--ai-material,none);display:inline-flex;align-items:center;min-height:44px;min-width:min(44px,100%);max-width:100%;color:inherit;text-decoration:underline}.ai-element a:focus-visible{outline:3px solid currentColor;outline-offset:3px}.ai-element picture{display:block}.ai-element img{display:block;max-width:100%;width:100%;height:auto;aspect-ratio:var(--ai-image-ratio,auto);mask-image:var(--ai-image-fade,none);object-fit:var(--ai-image-fit,cover);object-position:var(--ai-image-position,50% 50%);border-radius:var(--ai-image-radius,0px)}@media(min-width:701px){.ai-element img{translate:var(--ai-offset-x,0px) var(--ai-offset-y,0px)}}@media(max-width:700px){.ai-element h1,.ai-element h2,.ai-element p,.ai-element a,.ai-element ul{font-weight:var(--ai-mobile-weight,inherit);line-height:var(--ai-mobile-leading,inherit);letter-spacing:var(--ai-mobile-tracking,inherit)}.ai-element picture img{aspect-ratio:var(--ai-mobile-image-ratio,auto)}.ai-element img{object-position:var(--ai-mobile-position,var(--ai-image-position,50% 50%));aspect-ratio:var(--ai-mobile-image-ratio,var(--ai-image-ratio,auto));mask-image:var(--ai-mobile-image-fade,var(--ai-image-fade,none));translate:var(--ai-mobile-offset-x,0px) var(--ai-mobile-offset-y,0px)}.ai-section{display:grid;grid-template-columns:repeat(var(--ai-mobile-columns,1),minmax(0,1fr));padding:min(var(--ai-padding,24px),24px);gap:min(var(--ai-gap,16px),24px)}.ai-element{grid-column:auto/span var(--ai-mobile-span,var(--ai-mobile-columns,1));grid-row:auto;order:var(--mobile);--ai-mobile-font:var(--ai-mobile-size,min(var(--ai-font,48px),48px))}.ai-element:is([style*="--ai-font:"],[style*="--ai-mobile-size:"]) :is(h1,h2,p,a,ul){font-size:var(--ai-mobile-font)}}'+(hasSpatial?spatialUiCss:'')+(result.composition.sections.some(section=>sectionFrame(section.style).attribute)?SECTION_FRAME_CSS:'')+renderPageStyle(result.composition.pageStyle)};
}
