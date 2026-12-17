// Keep the site's palette, masks, borders, hover animations and grid geometry.
// The relief layer adds no DOM nodes and needs neither JS nor WebGL.
export function siteDepthCss(project={}){
 if(project.surfaceDepth==='off')return '';
 const button='.ds-button';
 const card=':is(.items>.item,.adv--cards>li,.uds-pricing-card,.uds-team-card,.uds-case,.uds-testimonial,.uds-stat,.pricing-cards__item)';
 return `
 @media screen and (forced-colors:none) and (prefers-contrast:no-preference){
  ${button},${card}{
   --uds-drop:0 var(--uds-lift) 0 -1px rgb(0 0 0/.24),0 calc(var(--uds-lift)*2) calc(var(--uds-lift)*3) -3px rgb(0 0 0/.22);
   box-shadow:inset 0 1px 2px rgb(255 255 255/.58),inset 0 -2px 3px rgb(0 0 0/.15),var(--uds-drop)
  }
  ${button}{--uds-lift:4px}
  ${card}{--uds-lift:6px}
  ${button}:active{box-shadow:inset 0 3px 6px #0004,0 1px 2px #0002}
 }
 @media screen and (max-width:700px){${button},${card}{--uds-lift:3px}}
 @media screen and (prefers-reduced-motion:no-preference) and (forced-colors:none) and (prefers-contrast:no-preference){
  ${button}:active{translate:0 2px}
 }
 @media screen and (hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference) and (forced-colors:none) and (prefers-contrast:no-preference){
  ${card}:hover{box-shadow:inset 0 1px 2px #fffa,inset 0 -2px 3px #0002,var(--uds-drop),0 18px 30px -8px #0002}
 }
 `;
}
