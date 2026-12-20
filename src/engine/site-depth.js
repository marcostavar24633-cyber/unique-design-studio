// Spatial UI for the standard renderer. Shared intensity contract for both render paths.
// Semantic HTML stays interactive; fixed CSS geometry, not WebGL or provider markup.
export const SURFACE_DEPTH_MODES = Object.freeze({
 off: Object.freeze({label:'Без объёма',edge:0,title:0,angle:0,ai:0}),
 soft: Object.freeze({label:'Мягкий рельеф',edge:4,title:2,angle:2,ai:3}),
 spatial: Object.freeze({label:'Выраженный 3D',edge:9,title:5,angle:5,ai:7}),
 cinematic: Object.freeze({label:'Глубокий 3D',edge:14,title:8,angle:8,ai:12})
});
export function resolveSurfaceDepth(value){
 if(value===false)return 'off';
 return typeof value==='string'&&Object.hasOwn(SURFACE_DEPTH_MODES,value)?value:'spatial';
}
const heading='.hero h1,.ds-section h2';
const card=':is(.items>.item,.adv--cards>li,.uds-pricing-card,.uds-team-card,.uds-case,.uds-testimonial,.uds-stat,.pricing-cards__item)';
const media=':is(.hero__figure,.gallery>li>figure)';
const shell='.ds-section>.ds-container>.sec__head';
const extruded=(size)=>Array.from({length:size},(_,i)=>
 `${Math.ceil((i+1)*.65)}px ${i+1}px 0 var(--uds-depth-ink)`).join(',');
export function siteDepthCss(project={}){
 const mode=resolveSurfaceDepth(project.surfaceDepth);
 if(mode==='off')return '';
 const {edge,title,angle}=SURFACE_DEPTH_MODES[mode];
 // Explicit side faces use real border geometry. Independent rotate avoids overriding
 // the renderer's transform-based entrance animations and user-controlled card effects.
 return `
 @media screen and (forced-colors:none) and (prefers-contrast:no-preference){
  :root{--uds-depth-mode:${mode};--uds-edge:${edge}px;--uds-depth-ink:color-mix(in srgb,var(--ds-text) 36%,var(--ds-bg));--uds-face-side:color-mix(in srgb,var(--ds-accent) 42%,var(--ds-bg));--uds-face-bottom:color-mix(in srgb,var(--ds-text) 30%,var(--ds-bg));--uds-facet-light:color-mix(in srgb,var(--ds-text) 30%,var(--ds-surface));--uds-heading-depth:${extruded(title)}}
  ${heading}{text-shadow:var(--uds-heading-depth);padding-block-end:${title}px}
  .ds-button,${card},${media}{
   box-sizing:border-box;min-width:0;max-width:100%;
   border-inline-end:var(--uds-edge) solid var(--uds-face-side);
   border-block-end:var(--uds-edge) solid var(--uds-face-bottom);
   border-block-start:1px solid var(--uds-facet-light);
   border-inline-start:1px solid var(--uds-facet-light);
   box-shadow:0 calc(var(--uds-edge)*1.5) calc(var(--uds-edge)*2.5) -5px rgb(0 0 0/.35);
  }
  .ds-button{--uds-edge:${Math.max(3,Math.round(edge*.7))}px;min-height:44px}
  .ds-button:active{border-block-end-color:var(--uds-face-side);box-shadow:none}
  ${media}{background-color:var(--ds-surface)}
  ${shell}{border-inline-start:var(--uds-edge) solid var(--uds-face-side);padding-inline-start:clamp(10px,2vw,24px);background-image:linear-gradient(105deg,color-mix(in srgb,var(--ds-accent) 9%,transparent),transparent 65%)}
  @media(min-width:901px){
   .hero:has(.hero__figure),.gallery:not(.gallery--fan):not(.gallery--filmstrip),.items,.adv--cards{perspective:1200px}
   .items>.item,.adv--cards>li{rotate:y -${Math.max(1,Math.floor(angle/2))}deg;translate:0 0 ${Math.round(edge/2)}px}
   .items>.item:nth-child(even),.adv--cards>li:nth-child(even){rotate:y ${Math.max(1,Math.floor(angle/2))}deg}
   .hero__figure{rotate:y -${angle}deg;translate:0 0 ${edge}px}
   .gallery:not(.gallery--fan):not(.gallery--filmstrip)>li>figure{rotate:y -${Math.max(1,Math.floor(angle/2))}deg}
   .gallery:not(.gallery--fan):not(.gallery--filmstrip)>li:nth-child(even)>figure{rotate:y ${Math.max(1,Math.floor(angle/2))}deg}
  }
  @media(max-width:700px){
   :root{--uds-edge:${Math.max(3,Math.ceil(edge*.55))}px;--uds-heading-depth:${extruded(Math.max(1,Math.ceil(title*.5)))}}
   ${heading}{padding-block-end:${Math.ceil(title*.5)}px}
   .ds-button{--uds-edge:${Math.max(3,Math.ceil(edge*.5))}px}
   ${media}{rotate:none;translate:none}
  }
 }
 @media screen and (forced-colors:none) and (prefers-contrast:no-preference) and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference){
  ${card}:hover{box-shadow:0 18px 30px -8px #0005}
 }
 @media(prefers-reduced-motion:reduce){.hero__figure,.gallery>li>figure,.items>.item,.adv--cards>li{rotate:none;translate:none}}
 `;
}
