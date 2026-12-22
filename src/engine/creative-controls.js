// Creative controls are renderer-owned materials, not AI-supplied CSS. A single
// selection is shared by the CTA, secondary actions and dimensional menu.
const ink=n=>`color-mix(in srgb,currentColor ${n}%,transparent)`;
const shade=(n)=>`inset 0 1px 0 ${ink(n)}`;
const line=(n)=>`0 0 0 1px ${ink(n)}`;
const wash=(angle,a,b)=>`linear-gradient(${angle}deg,${ink(a)},transparent ${b}%)`;
const materials=Object.freeze({
 'liquid-glass':['жидкое стекло','28px',wash(135,15,62),`${shade(28)},0 7px 22px #0002`,'translateY(-2px)','scale(.97)'],
 'tactile-3d':['тактильный объём','18px',wash(180,8,90),`0 4px 0 ${ink(28)},${shade(20)}`,'translateY(-1px)','translateY(3px)'],
 orbital:['орбитальный контур','999px',`conic-gradient(from 220deg,transparent,${ink(12)},transparent 45%,${ink(10)},transparent)`,`${line(20)},0 0 0 4px ${ink(7)}`,'rotate(-1deg)','scale(.95)'],
 'organic-morph':['органическая пластика','25px 48px 27px 43px',wash(125,12,80),`0 5px 16px ${ink(12)}`,'rotate(1deg)','scale(.96)'],
 layered:['многослойная пластина','17px',wash(155,12,75),`2px 3px 0 ${ink(23)},5px 6px 0 ${ink(9)}`,'translate(-1px,-1px)','translate(3px,3px)'],
 'kinetic-outline':['подвижный двойной контур','21px',wash(110,6,40),`inset 0 0 0 3px ${ink(9)},${line(30)}`,'translateY(-2px)','scale(.96)'],
 'split-capsule':['разделённая капсула','999px',`linear-gradient(90deg,transparent 72%,${ink(12)} 72%)`,shade(24),'translateX(1px)','scale(.97)'],
 magnetic:['магнитное притяжение при наведении','24px',`radial-gradient(ellipse at 70% 20%,${ink(14)},transparent 70%)`,`0 5px 18px ${ink(13)}`,'translate(2px,-2px)','scale(.96)'],
 'light-edge':['световая кромка','18px',wash(100,16,50),`inset 2px 0 0 ${ink(65)},0 4px 18px ${ink(12)}`,'translateY(-2px)','scale(.98)'],
 'ripple-aura':['волновая аура','32px',`radial-gradient(ellipse,${ink(13)},transparent 72%)`,`0 0 0 3px ${ink(10)},0 0 0 6px ${ink(5)}`,'scale(1.015)','scale(.95)'],
 'editorial-motion':['редакционная пластина','16px 30px 16px 30px',wash(45,8,50),`inset 0 -2px 0 ${ink(65)}`,'translateX(2px)','scale(.98)'],
 'inset-3d':['глубокое углубление','20px',wash(0,8,80),`inset 0 3px 7px ${ink(20)},inset 0 -1px 0 ${ink(30)}`,'translateY(-1px)','scale(.97)'],
 titanium:['матовый титан','15px',`linear-gradient(155deg,${ink(19)},transparent 42%,${ink(8)} 82%)`,`${shade(50)},0 3px 0 ${ink(23)}`,'translateY(-1px)','translateY(2px)'],
 crystal:['кристаллическая грань','16px 28px',`linear-gradient(125deg,${ink(22)},transparent 36%,${ink(10)} 37%,transparent 80%)`,`${shade(40)},inset -1px -1px 0 ${ink(24)}`,'rotate(-1deg)','scale(.97)'],
 'luxury-engraved':['гравированная оправа','17px',wash(140,5,55),`inset 0 0 0 3px ${ink(13)},inset 0 0 0 4px ${ink(25)}`,'translateY(-1px)','scale(.98)'],
 levitation:['парящая поверхность','26px',wash(150,12,75),`0 9px 16px -4px ${ink(30)}`,'translateY(-3px)','translateY(2px)'],
 'soft-ceramic':['мягкая керамика','22px 32px',wash(145,10,85),`${shade(22)},0 4px 10px ${ink(14)}`,'translateY(-2px)','scale(.97)'],
});
export const CREATIVE_CONTROL_IDS=Object.freeze(Object.keys(materials));
export const CREATIVE_CONTROL_LABELS=Object.freeze(Object.fromEntries(CREATIVE_CONTROL_IDS.map(id=>[id,materials[id][0]])));
export const isCreativeControl=id=>typeof id==='string'&&Object.hasOwn(materials,id);
export function creativeControlPool({primary,tier,direction}={}){
 if(tier==='luxury')return ['titanium','luxury-engraved','crystal','soft-ceramic','editorial-motion','inset-3d'];
 if(primary==='brutalist')return ['tactile-3d','layered','titanium','split-capsule'];
 if(['editorial','storytelling','minimal'].includes(primary))return ['editorial-motion','luxury-engraved','kinetic-outline','organic-morph','soft-ceramic'];
 if(['immersive','cinematic','experimental'].includes(primary)||/dark|night|noir/.test(direction||''))return ['orbital','levitation','light-edge','liquid-glass','crystal','ripple-aura'];
 return CREATIVE_CONTROL_IDS;
}
export function defaultCreativeControl(seed=''){
 let h=0;for(const c of String(seed))h=(Math.imul(h,31)+c.codePointAt(0))>>>0;
 return CREATIVE_CONTROL_IDS[h%CREATIVE_CONTROL_IDS.length];
}
export function creativeControlCss(id,ai=false,hasSpatial=false){
 if(!isCreativeControl(id))return '';
 const [,radius,surface,shadow,hover,press]=materials[id];
 // No overlays intercept pointer events or reduce the text contrast. Both modes
 // retain their contextual foreground/background pair, even without color-mix.
 // Respect validated AI-authored 3D surfaces, including their contour, material and geometry.
 const action=hasSpatial?'.ai-element:not([data-ai-spatial-ui="surface"]) a':'.ai-element a';
 const s=ai?':is('+action+',.uds-primary-nav .uds-nav-cta,.uds-primary-nav .uds-ai-menu summary)':':is(.ds-button,.nav .uds-control)';
 return `${s}{--uds-control:${id};border-radius:${radius}!important;background-image:${surface};${id==='liquid-glass'?'backdrop-filter:blur(8px) saturate(1.15);':''}box-shadow:${shadow};text-decoration:none}@media(prefers-reduced-motion:no-preference){${s}{transition:transform .23s ease}${s}:hover{transform:${hover}}${s}:active{transform:${press}}}@media(prefers-reduced-motion:reduce){${s}{transition:none;transform:none!important}}`;
}
