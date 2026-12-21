import {detectNiche} from './niche.js';

// Shape vocabulary and surface pigments only. No stored positions or scene files.
const directions=[
 {ids:['furniture','construction','studio'],rhythm:'steps',forms:['box','cylinder','box'],colors:['#a35c35','#e5bc8e','#384743']},
 {ids:['saas','appliances','repair'],rhythm:'steps',forms:['octahedron','box','sphere'],colors:['#3257de','#72cacc','#464677']},
 {ids:['beauty','medical','cleaning'],rhythm:'wave',forms:['droplet','blob','sphere'],colors:['#148982','#83c6b4','#b87582']},
 {ids:['cafe','seafood'],rhythm:'wave',forms:['spindle','blob','sphere'],colors:['#814531','#d78a43','#647548']},
 {ids:['boutique','gifts'],rhythm:'arc',forms:['octahedron','torus','spindle'],colors:['#247061','#cc9348','#884b61']},
 {ids:['optics','photo'],rhythm:'arc',forms:['torus','cylinder','sphere'],colors:['#2c405b','#5b9eac','#cf7547']},
 {ids:['fitness','music','events'],rhythm:'wave',forms:['knot','torus','sphere'],colors:['#c74238','#364384','#dc973a']}
];

export function sceneDirection(text,niche){
 const topic=typeof niche==='string'?niche.trim().slice(0,200):'';
 const {id}=detectNiche({niche:topic||text,brand:'',description:'',mainOffer:''});
 return directions.find(d=>d.ids.includes(id));
}

// Put one large silhouette off axis and distribute supporting forms in depth.
// The seed controls handedness, spacing, elevation and curvature.
export function arrangeScene(objects,rhythm,random){
 const side=random()<.5?-1:1;
 const rise=.6+random()*.6,phase=random()*Math.PI;
 const supports=objects.length-1;
 return objects.map((object,i)=>{
  const t=(i-1)/Math.max(1,supports-1);
  const x=side*(-1.05+2.85*t);
  let position;
  if(!i)position=[-.67*side,.36,.25];
  else if(rhythm==='steps')position=[x,-1.28+Math.floor(t*3)*.52,.38-.86*t];
  else if(rhythm==='arc'){
   const angle=-1.52+t*3.04;
   position=[side*(-.54+2.03*Math.cos(angle)),1.68*Math.sin(angle),.45*Math.sin(phase+angle)];
  }else position=[x,-1.16+rise*t*t,.52*Math.sin(phase+t*Math.PI*2)];
  const scale=i===0?1.48+random()*.16:Math.min(.73,2.7/(supports-1))*(.8+random()*.2);
  const rotation=rhythm==='steps'?[.24,side*(.35+.14*t),0]:object.rotation;
  return {...object,position,scale,rotation};
 });
}
