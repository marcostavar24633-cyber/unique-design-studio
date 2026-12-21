import {hash,rng} from './util.js';
import {renderDecorativeSvg} from './ai-svg.js';

// Trace both sides of a band in opposite directions. A single closed
// polygon fits the 64-point extrusion budget, including the end caps.
function contourBands(kind,random,colors){
 const count=6+Math.floor(random()*5);
 const phase=random()*Math.PI*2,tilt=(random()-.5)*.8;
 const frequency=1+random()*.55,amplitude=23+random()*14;
 const cos=Math.cos(tilt),sin=Math.sin(tilt);
 const point=(x,y)=>[256+x*cos-y*sin,256+x*sin+y*cos].map(v=>Math.round(v*100)/100);
 return Array.from({length:count},(_,i)=>{
  const progress=i/(count-1),step=180/count;
  const start=phase+progress*2.7;
  const sweep=Math.PI*(1.12+.55*random());
  const radius=46+step*i;
  const edge=(t,side)=>{
   const thickness=step*(.18+.16*Math.sin(Math.PI*t));
   if(kind==='arcs'){
    const a=start+t*sweep,r=radius+side*thickness;
    return point(Math.cos(a)*r,Math.sin(a)*r);
   }
   const x=(t-.5)*394;
   const wave=Math.sin(t*Math.PI*2*frequency+phase)*amplitude;
   return point(x,(progress-.5)*180+wave+side*thickness);
  };
  const path=Array.from({length:31},(_,j)=>edge(j/30,1));
  for(let j=30;j>=0;j--)path.push(edge(j/30,-1));
  return {type:'polygon',points:path,fillGradient:i%2,fill:colors[i%2],opacity:.94};
 });
}

// Generate numeric geometry only. The brief never becomes SVG markup.
export function generateVectorArt(text,{variant=0}={}){
 if(typeof text!=='string'||!Number.isSafeInteger(variant))throw new TypeError('Invalid vector brief');
 const brief=text.slice(0,2000).trim().toLowerCase();
 const random=rng(hash(brief+'|'+variant));
 const warm=/золот|т[её]пл|огнен|закат|amber|sunset|warm/.test(brief);
 const colors=brief.match(/#[a-f0-9]{6}(?![a-f0-9])/g)??[];
 const [a=warm?'#f46533':'#3744ca',b=warm?'#ffc14a':'#0aaf98']=colors;
 const grid=/сетк|плитк|паттерн|grid|pattern/.test(brief);
 const perforated=/кольц|колец|кольцо|отверсти|ring\b/.test(brief);
 const angular=/гран|угол|кристалл|геометр|crystal|angular/.test(brief);
 const contour=grid||perforated||angular?null:
  /(?:^|[^а-яё])дуг(?:а|и|ами|у|ой|ах)?(?![а-яё])|\barcs?\b/.test(brief)?'arcs':
  /(?:^|[^а-яё])(?:волн(?:а|ы|ами|у|ой|ах)?|лент(?:а|ы|ами|у|ой|ах)?)(?![а-яё])|\b(?:waves?|ribbons?)\b/.test(brief)?'waves':null;
 const count=grid?16:6+Math.floor(random()*12);
 const width=28+random()*54, bend=(random()-.5)*140;
 const shapes=contour?contourBands(contour,random,[a,b]):[];
 for(let i=0;!contour&&i<count;i++){
  const angle=i*2*Math.PI/count;
  const cx=grid?64+128*(i%4):256,cy=grid?64+128*Math.floor(i/4):256;
  const turn=grid?(i%4+Math.floor(i/4))*Math.PI/2:angle;
  const length=grid?44+width*.16:205+25*Math.sin(angle*3);
  const point=(x,y)=>[cx+x*Math.cos(turn)-y*Math.sin(turn),cy+x*Math.sin(turn)+y*Math.cos(turn)].map(n=>Math.round(n*100)/100);
  const tip=point(0,-length),base=point(0,grid?length:12);
  const left=point(grid?-width*.65:-width,grid?0:-length*.55);
  const right=point(grid?width*.65:width,grid?0:-length*.55);
  const shoulder=point(-Math.abs(bend)*(grid?.6:1),grid?-44:-length*.9);
  const style={fillGradient:i%2,fill:i%2?a:b,opacity:.88};
  if(perforated){
   const radius=grid?49:Math.sin(Math.PI/count)*153;
   const offset=grid?0:-160;
   const loop=r=>{
    const k=.55228475*r;
    const at=(x,y)=>point(x,y+offset);
    return [['M',...at(r,0)],['C',...at(r,k),...at(k,r),...at(0,r)],
     ['C',...at(-k,r),...at(-r,k),...at(-r,0)],
     ['C',...at(-r,-k),...at(-k,-r),...at(0,-r)],
     ['C',...at(k,-r),...at(r,-k),...at(r,0)],['Z']];
   };
   shapes.push({type:'path',fillRule:'evenodd',commands:[...loop(radius),...loop(radius*(.32+.4*random()))],...style});
   continue;
  }
  shapes.push(angular?{type:'polygon',points:[base,left,tip,right],...style}:
   {type:'path',commands:[['M',...base],['C',...left,...shoulder,...tip],['Q',...right,...base],['Z']],...style});
 }
 const gradients=[[a,b],[b,a]].map(([start,end])=>({type:'linear',x1:0,y1:0,x2:1,y2:1,stops:[{offset:0,color:start},{offset:1,color:end}]}));
 const scene={width:512,height:512,gradients,shapes};
 return {source:'procedural',scene,svg:renderDecorativeSvg(scene)};
}

// The animation is fixed, scoped to this file and opt-in for standalone exports.
export function exportVectorArt(scene,{motion=false}={}){
 const svg=renderDecorativeSvg(scene);
 if(!motion||!svg.includes("</defs>"))return svg;
 const style='<style>@media(prefers-reduced-motion:no-preference){@keyframes uds-vector-turn{to{transform:rotate(360deg)}}.uds-vector-turn{transform-origin:256px 256px;animation:uds-vector-turn 48s linear infinite}}</style>';
 return svg.replace('</defs>','</defs>'+style+'<g class="uds-vector-turn">').replace('</svg>','</g></svg>');
}
