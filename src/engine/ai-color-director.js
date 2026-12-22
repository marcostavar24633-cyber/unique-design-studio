const roles=['background','surface','text','muted','accent','onAccent'];
const hex=/^#[0-9a-f]{6}$/i;
function luminance(color){
 const rgb=color.slice(1).match(/../g).map(x=>parseInt(x,16)/255).map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return rgb[0]*0.2126+rgb[1]*0.7152+rgb[2]*0.0722;
}
export function contrast(a,b){
 if(!hex.test(a)||!hex.test(b))return 0;
 const x=luminance(a),y=luminance(b);
 return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05);
}
export function validateColorDirections(input){
 const palettes=[],seen=new Set();
 if(!Array.isArray(input))return palettes;
 for(const p of input.slice(0,30)){
  if(!p||typeof p.name!=='string'||!p.name.trim()||!roles.every(k=>typeof p[k]==='string'&&hex.test(p[k])))continue;
  const colors=Object.fromEntries(roles.map(k=>[k,p[k].toUpperCase()]));
  if(['background','surface'].some(bg=>contrast(colors.text,colors[bg])<4.5||contrast(colors.muted,colors[bg])<4.5||contrast(colors.accent,colors[bg])<3)||contrast(colors.onAccent,colors.accent)<4.5)continue;
  const key=JSON.stringify(colors);
  if(seen.has(key))continue;
  seen.add(key);
  palettes.push({name:p.name.trim().slice(0,80),...colors});
  if(palettes.length===10)break;
 }
 return palettes;
}
export const colorDirectionInstruction='Create exactly one project-specific color palette for this concept, not a catalog of alternatives. Respect supplied brand colors, image context and audience. Return colorPalettes as an array with one object: name, background, surface, text, muted, accent, onAccent (six-digit HEX). Text and muted contrast at least 4.5:1 on background and surface, accent at least 3:1 on both, onAccent at least 4.5:1 on accent. Select a dominant neutral, supporting surface and purposeful accent from the concept; reserve the strongest saturation for key actions. Avoid generic purple-blue gradients unless justified by the brief. Preserve explicit brand constraints and do not sacrifice contrast for variety.';

// Generation-only handoff. Explicit UI color choices take precedence, including
// a single explicit channel if the proposed counterpart would reduce contrast.
export function applyCreativePalette(composition,direction){
 const palette=validateColorDirections(direction?.colorPalettes)[0];
 if(!palette)return composition;
 function fill(style={},base){
  const background=style.background??base.background;
  const foreground=style.foreground??base.foreground;
  return contrast(background,foreground)>=4.5?{...style,background,foreground}:style;
 }
 const pageStyle=fill(composition.pageStyle,{background:palette.background,foreground:palette.text});
 const base=pageStyle.background&&pageStyle.foreground
  ?{background:pageStyle.background,foreground:pageStyle.foreground}
  :{background:palette.background,foreground:palette.text};
 const sections=composition.sections.map(section=>({...section,style:fill(section.style,base)}));
 return {...composition,pageStyle,sections};
}
