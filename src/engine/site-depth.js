// Spatial UI for the standard renderer. Shared intensity contract for both render paths.
// Semantic HTML stays interactive; fixed CSS geometry, not WebGL or provider markup.
export const SURFACE_DEPTH_MODES = Object.freeze({
 off: Object.freeze({label:'Без объёма',edge:0,title:0,angle:0,ai:0}),
 soft: Object.freeze({label:'Мягкий рельеф',edge:4,title:2,angle:2,ai:3}),
 spatial: Object.freeze({label:'Выраженный 3D',edge:9,title:6,angle:6,ai:9}),
 cinematic: Object.freeze({label:'Глубокий 3D',edge:14,title:8,angle:8,ai:12})
});
export function resolveSurfaceDepth(value){
 if(value===false)return 'off';
 return typeof value==='string'&&Object.hasOwn(SURFACE_DEPTH_MODES,value)?value:'spatial';
}
const heading='.hero h1,.ds-section h2';
const cardRules=[['.items>.item','items'],['.adv--cards>li','advantages'],['.uds-pricing-card','pricing'],['.uds-team-card','team'],['.uds-case','cases'],['.uds-testimonial','testimonials'],['.uds-stat','stats'],['.pricing-cards__item','hero:pricing-cards'],['.feature-grid__item','hero:feature-grid'],['.spotlight','hero:product-first'],['.tool','hero:split-utility'],['.local-presence__card','hero:local-presence'],['.appointment-first__form','hero:appointment-first'],['.quick-form__panel','hero:quick-form'],['.faq details','faq'],['.faq-first__list','hero:faq-first']];
const mediaRules=[['.hero__figure'],['.gallery>li>figure','gallery'],['.brand-manifesto__visual','hero:brand-manifesto'],['.local-presence__visual','hero:local-presence'],['.feature-grid__visual','hero:feature-grid'],['.pricing-cards__visual','hero:pricing-cards']];
const insetRules=[['.hero__note'],['.hero__aside'],['.about__text','about'],['.sec__intro'],['.form'],['.uds-quiz','quiz'],['.item__media','items'],['.uds-team-card>img','team'],['.uds-case img','cases'],['.spotlight__media','hero:product-first'],['.nav__brand'],['.nav__links a'],['.foot__links a'],['.ds-theme-toggle'],['.gallery-carousel__button','gallery']];

const shell='.ds-section>.ds-container>.sec__head';
const extruded=(size)=>Array.from({length:size},(_,i)=>
 `${Math.ceil((i+1)*.65)}px ${i+1}px 0 var(--uds-depth-ink)`).join(',');
export function siteDepthCss(project={},used=null,archetype=null){
 const mode=resolveSurfaceDepth(project.surfaceDepth);
 if(mode==='off')return '';
 const {edge,title,angle}=SURFACE_DEPTH_MODES[mode];
 const rich=mode!=='soft';
 const select=rules=>':is('+rules.filter(([,scope])=>!used||!scope||(scope.startsWith('hero:')?scope==='hero:'+archetype:used.includes(scope))).map(([selector])=>selector).concat(rules===cardRules?['.ds-card']:[]).join(',')+')';
 const card=select(cardRules),media=select(mediaRules),inset=select(insetRules);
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
   box-shadow:${rich?'var(--uds-rim),':''}0 calc(var(--uds-edge)*1.5) calc(var(--uds-edge)*2.5) -5px #0005;
  }
  .ds-button{--uds-edge:${Math.max(3,Math.round(edge*.7))}px;min-height:44px}
  .ds-button:active{border-block-end-color:var(--uds-face-side);box-shadow:inset 0 2px 4px #0003}
  ${media}{background-color:var(--ds-surface)}
  ${shell}{border-inline-start:var(--uds-edge) solid var(--uds-face-side);padding-inline-start:clamp(10px,2vw,24px);background-image:linear-gradient(105deg,color-mix(in srgb,var(--ds-accent) 9%,transparent),transparent 65%)}
  ${rich?`
  :root{--uds-rim:inset 1px 1px 1px #fff4,inset -1px -1px 2px #0002;--uds-lift:0 6px 12px -5px #0005}
  :is(.site-head,.foot,.ds-section){box-shadow:inset 0 1px 0 var(--uds-facet-light),inset 0 -3px 0 var(--uds-face-side)}
  ${inset}{box-shadow:var(--uds-rim),var(--uds-lift)}
  :is(.ds-field,.uds-metric__track){box-shadow:inset 0 2px 5px #0003,inset 0 -1px 0 #fff3}
  :is(.price,.uds-pricing-card__price,.uds-stat>strong){text-shadow:1px 1px 0 var(--uds-depth-ink)}
  .motif .motif__geometry{filter:drop-shadow(2px 3px 1px #0004) drop-shadow(0 10px 12px #0002)}.motif .motif__rim{opacity:.55}
  `:''}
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
