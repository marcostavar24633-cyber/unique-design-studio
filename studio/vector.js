import {generateVectorArt,exportVectorArt} from '../src/engine/procedural-vector.js';

const brief=document.querySelector('#brief');
const motion=document.querySelector('#motion');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
let variant=0;
function download(id,content,type){
 const link=document.querySelector(id);
 if(link.href)URL.revokeObjectURL(link.href);
 link.href=URL.createObjectURL(new Blob([content],{type}));
}
function update(){
 const {scene}=generateVectorArt(brief.value,{variant});
 const svg=exportVectorArt(scene,{motion:motion.checked});
 download('#svg',svg,'image/svg+xml');
 download('#json',JSON.stringify(scene),'application/json');
 document.querySelector('img').src=document.querySelector('#svg').href;
 document.querySelector('figcaption').textContent='Вариант '+(variant+1)+' · Фигур: '+scene.shapes.length;
 document.querySelector('#reduced').hidden=!(motion.checked&&reduced.matches);
}
brief.addEventListener('input',()=>{variant=0;update();});
motion.addEventListener('change',update);
reduced.addEventListener('change',update);
document.querySelector('#next').addEventListener('click',()=>{variant++;update();});
update();
