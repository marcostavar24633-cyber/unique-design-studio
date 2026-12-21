import {sceneDirection,arrangeScene} from './scene-direction.js';
import {surfaceNames} from './scene-surface.js';
import {hash,rng} from './util.js';
import {validateScene} from './ai-scene.js';
import {graphicsDirection} from './ai-graphics-director.js';
import {sceneMaterialPreset} from './ai-scene-materials.js';

const forms=[
 [/узел|узл|knot/,'knot'],[/кольц|колец|торус|torus|ring/,'torus'],
 [/сфер|шар|sphere|ball/,'sphere'],[/куб|box|cube/,'box'],
 [/кристалл|октаэдр|crystal|octahedron/,'octahedron'],
 [/цилиндр|cylinder/,'cylinder'],[/конус|cone/,'cone']
];
const explicitForms=[
 [/(?:^|\s)(?:(?:капл[яиюе]|капель)(?![а-яё])|droplets?\b|teardrops?\b)/,'droplet'],
 [/верет[её]н(?:о|а|у|ом|е|ами|ах)?(?![а-яё])|\bspindles?\b/,'spindle'],
 [/органическ[а-яё]* форм|блоб|\bblobs?\b|organic shape/,'blob']
];
const paints=[
 [/золот|gold/,'#e3a650'],[/серебр|хром|silver|chrome/,'#b9c9df'],
 [/красн|red\b/,'#db3541'],[/син(ий|ие|яя|его|их|юю|ем|ей)|blue/,'#2143d8'],
 [/бирюз|teal/,'#13b6a8'],[/зел[её]н|green/,'#139363'],[/фиолет|purple/,'#854bea'],
 [/оранж|orange/,'#fb691e'],[/розов|pink/,'#f089af'],[/бел(ый|ая|ые|ых|ом)|white/,'#f3f1ea'],
 [/ч[её]рн|black/,'#20222b']
];
const paint=text=>text.match(/#[a-f0-9]{6}(?![a-f0-9])/)?.[0]??paints.find(([pattern])=>pattern.test(text))?.[1];
function surface(text,fallback){
 const color=paint(text)??fallback;
 const glass=/стекл|glass/.test(text);
 const acrylic=/акрил|\bacrylic\b/.test(text);
 const metal=/золот|серебр|металл|хром|metal|gold|silver|chrome/.test(text);
 const matte=/матов|matte/.test(text);
 const frosted=/моро[зж]|сатинир|\bfrosted\b/.test(text);
 const brushed=/шлифован|браширован|\bbrushed\b/.test(text);
 const polished=/полирован|\bpolished\b/.test(text);
 const gloss=/глян|лак|gloss/.test(text);
 if(acrylic)return {color,...sceneMaterialPreset('acrylic')};
 if(glass){
  const diffuse=matte||frosted;
  const material=sceneMaterialPreset(diffuse?'frostedGlass':'glass');
  return {color,...material,roughness:diffuse?material.roughness:.12,
   physical:{...material.physical,transmission:diffuse?material.physical.transmission:.83,thickness:.45}};
 }
 const preset=metal?(matte||brushed?'brushedMetal':polished?'polishedMetal':'chrome'):
  matte?'matte':gloss?'lacquer':'ceramic';
 return {color,...sceneMaterialPreset(preset)};
}

function parse(text){
 const groups=[];
 let background;
 for(const part of text.split(/[,;\n+]|\s+(?:и|and)\s+/)){
  const material=part.replace(/(?:на\s+)?(?:[а-яёa-z#0-9]+\s+)?(?:фоне?|background)(?:\s+#[0-9a-f]{6})?/g,match=>{
   background=paint(match)??(/т[её]мн|dark/.test(match)?'#101525':'#e9e9e6');
   return '';
  });
  const clean=material.replace(/#[a-f0-9]{6}/g,'');
  const geometry=[...explicitForms,...forms].find(([pattern])=>pattern.test(clean))?.[1];
  if(!geometry)continue;
  const count=Number(clean.match(/(?:^|\s)(\d{1,4})(?=\s)/)?.[1]??1);
  if(count>0)groups.push({geometry,count,text:material});
 }
 return {groups,background};
}

// These are explicit art-direction phrases, not material or color names.
// A golden object alone must not silently change the lighting profile.
const lightPhrases=[
 [/\bsoftbox\b|софтбокс|мягк[а-яё]*\s+(?:свет|освещен)|\bsoft\s+light(?:ing)?\b/,'softbox'],
 [/\bdaylight\b|дневн[а-яё]*\s+(?:свет|освещен)|естественн[а-яё]*\s+свет|\bnatural\s+light(?:ing)?\b/,'daylight'],
 [/(?:драматич|контрастн)[а-яё]*\s+(?:свет|освещен)|\bdramatic\s+light(?:ing)?\b/,'dramatic'],
 [/кинематограф[а-яё]*\s+(?:свет|освещен)|\bcinematic\s+light(?:ing)?\b/,'cinematic'],
 [/т[её]пл[а-яё]*\s+(?:свет|освещен)|\bwarm\s+light(?:ing)?\b/,'warm'],
 [/студийн[а-яё]*\s+(?:свет|освещен)|\bstudio\s+light(?:ing)?\b/,'studio']
];
const cameraPhrases=[
 [/вид\s+спереди|фронтальн[а-яё]*\s+ракурс|\bfront\s+(?:view|camera)\b/,[0,0,7.5],'front'],
 [/три\s+четверти|изометри|\bthree[- ]quarter(?:s)?\b|\bisometric\b/,[4.1,2.5,5.8],'three-quarter'],
 [/вид\s+сверху|верхн[а-яё]*\s+ракурс|\btop\s+view\b|\boverhead\b/,[0,6.8,3.2],'high'],
 [/вид\s+сбоку|боков[а-яё]*\s+ракурс|\bside\s+view\b/,[7.1,0,2.3],'side'],
 [/вид\s+снизу|нижн[а-яё]*\s+ракурс|\blow[- ]angle\b/,[0,-3.3,6.7],'low']
];
const clamp=(n,min,max)=>Math.min(max,Math.max(min,n));
function numberSetting(text,pattern){
 const match=text.match(pattern);
 if(!match)return undefined;
 const n=Number(match[1].replace(',','.'));
 return Number.isFinite(n)?n*(match[2]?0.01:1):undefined;
}
function sceneArtDirection(text,direction){
 const overrides={};
 const lighting=lightPhrases.find(([pattern])=>pattern.test(text))?.[1];
 if(lighting)overrides.lighting=lighting;
 const exposure=numberSetting(text,/(?:экспозици[яию]|\bexposure\b)\s*[:=]?\s*([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))/);
 if(exposure!==undefined)overrides.exposure=clamp(exposure,.25,3);
 const bloom=numberSetting(text,/(?:свечени[ея]|\bbloom\b)\s*[:=]?\s*([+-]?(?:\d+(?:[.,]\d+)?|[.,]\d+))\s*(%)?/);
 const maxBloom=direction.quality==='economy'?0:direction.mobile ? .15 : 1;
 if(/без\s+свечения|\bno\s+bloom\b/.test(text))overrides.bloom=0;
 else if(bloom!==undefined)overrides.bloom=clamp(bloom,0,maxBloom);
 const camera=cameraPhrases.find(([pattern])=>pattern.test(text));
 return {look:{lighting:direction.lighting,exposure:direction.exposure,bloom:direction.bloom,...overrides},
  lookOverrides:overrides,camera:camera?[...camera[1]]:[0,0,7.5],cameraAngle:camera?.[2]??'front'};
}

// Preserve manually authored lighting fields unless the new brief explicitly
// replaces them. The exact combined model is used for preview and application.
export function proceduralPreviewScene(result,previousLook){
 if(!result?.valid)return null;
 const look=previousLook?{...previousLook,...result.lookOverrides}:result.scene.look;
 return validateScene({...result.scene,look}).scene;
}

// Only numeric geometry, bounded materials and validated colors reach the renderer.
export function generateProceduralScene(brief,{variant=0,niche='',brand='',mode='professional',mobile=false,reducedMotion=false}={}){
 if(typeof brief!=='string'||!brief.trim()||brief.length>1000||!Number.isSafeInteger(variant)||variant<0){
  return {source:'unavailable',valid:false,scene:null};
 }
 const text=brief.trim().toLowerCase();
 const {groups,background}=parse(text);
 const auto=!groups.length;
 const intent=auto&&sceneDirection(text,niche);
 const identity=intent?[niche,brand].filter(v=>typeof v==='string').map(v=>v.trim().toLowerCase().slice(0,200)).join('|'):'';
 const random=rng(hash(text+'|'+variant+(intent?'|'+identity:'')));
 const direction=graphicsDirection(mode,{mobile,reducedMotion});
 const dark=background?false:/т[её]мн|dark|ночн/.test(text);
 const backdrop=background??(dark?'#101525':'#e9e9e6');
 const palette=intent?intent.colors:['#3157d4','#df8840','#118979','#933bbe','#e44463'];
 const start=Math.floor(random()*palette.length);
 if(intent){
  const count=4+Math.floor(random()*4);
  for(let i=0;i<count;i++){
   const geometry=intent.forms[i===0?0:1+Math.floor(random()*2)];
   groups.push({geometry,count:1,text:i===0?text:''});
  }
 }else if(auto){
  const choices=forms.map(([,name])=>name);
  groups.push({geometry:choices[Math.floor(random()*choices.length)],count:1,text},
   {geometry:'sphere',count:3+Math.floor(random()*4),text:'металл'});
 }
 const requested=groups.reduce((sum,g)=>sum+g.count,0);
 const parts=[];
 for(const group of groups){
  for(let n=0;n<group.count&&parts.length<direction.maxObjects;n++)parts.push(group);
 }
 const count=parts.length;
 const requestedLayout=/сетк|ряд|grid/.test(text)?'grid':/спирал|spiral/.test(text)?'spiral':
  /орбит|круг|orbit/.test(text)?'orbit':null;
 const layout=requestedLayout??['orbit','spiral','grid'][variant%3];
 const grid=layout==='grid';
 const center=layout==='orbit'&&groups.length>1&&groups[0].count===1;
 const satellites=count-Number(center);
 const phase=random()*Math.PI*2;
 const columns=Math.ceil(Math.sqrt(count)),rows=Math.ceil(count/columns);
 const objects=parts.map((part,i)=>{
  const hero=count===1||(center&&i===0);
  const spiral=layout==='spiral';
  const a=phase+(spiral?i*Math.PI*(3-Math.sqrt(5)):2*Math.PI*(i-Number(center))/Math.max(1,satellites));
  const radius=spiral?1.86*Math.sqrt(i/count):1.68+.12*random();
  const spacing=3.9/columns;
  const row=Math.floor(i/columns),rowSize=Math.min(columns,count-row*columns);
  const position=count===1?[[0,0,0],[-.42,.25,0],[.4,-.23,0]][variant%3]:hero?[0,0,0]:grid?
   [(i%columns-(rowSize-1)/2)*spacing,((rows-1)/2-row)*spacing,random()*.2]:
   [Math.cos(a)*radius,Math.sin(a)*radius,.55*Math.sin(a*2+phase)];
  const size=hero?(count===1?2.45+.45*random():1.65):grid?spacing*.63:spiral?Math.min(1.7,3.8/Math.sqrt(count))*(1-i/count*.6):
   Math.min(center ? .88 : 1.55,7.2/satellites)*(.82+.18*random());
  const rotation=[random()*.85-.4,random()*1.1-.55,a%Math.PI];
  const surfaceShape=surfaceNames.includes(part.geometry);
  if(surfaceShape)rotation.splice(0,3,0,rotation[1],0);
  const relief=/гладк|smooth/.test(part.text)?.2:/ребрист|рифл|ribbed/.test(part.text)?1:.75;
  const appearance=surface(part.text,palette[(start+i)%palette.length]);
  return {...(surfaceShape?{relief}:{}),geometry:part.geometry,position,rotation,scale:size,...appearance};
 });
 const art=sceneArtDirection(text,{...direction,mobile});
 const rhythm=intent&&!requestedLayout?intent.rhythm:null;
 const composed=rhythm?arrangeScene(objects,rhythm,random):objects;
 const checked=validateScene({background:backdrop,camera:art.camera,look:art.look,objects:composed});
 return {...checked,layout:rhythm??layout,lookOverrides:art.lookOverrides,cameraAngle:art.cameraAngle,source:checked.valid?'procedural':'unavailable',direction,requested,limited:requested>count,automatic:auto};
}
