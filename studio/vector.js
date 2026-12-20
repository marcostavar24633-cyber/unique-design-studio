import {vectorStore} from './vector-store.js';
import {generateVectorArt,exportVectorArt} from '../src/engine/procedural-vector.js';

const brief=document.querySelector('#brief');
const motion=document.querySelector('#motion');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const status=document.querySelector('#vector-status');
const previous=document.querySelector('#previous');
const saved=document.querySelector('#saved');
let variant=0,scene,store;
function snapshot(){return {brief:brief.value,variant,motion:motion.checked,scene};}
function failure(){status.textContent='Не удалось сохранить в браузере. Скачайте SVG или JSON.';}
function persist(){
 try{
  store.autosave(snapshot());
  status.textContent='Черновик сохранён в этом браузере.';
 }catch{failure();}
}
function download(id,content,type){
 const link=document.querySelector(id);
 if(link.href)URL.revokeObjectURL(link.href);
 link.href=URL.createObjectURL(new Blob([content],{type}));
}
function update(){
 previous.disabled=variant===0;
 document.querySelector('#next').disabled=variant>=Number.MAX_SAFE_INTEGER-1;
 const svg=exportVectorArt(scene,{motion:motion.checked});
 download('#svg',svg,'image/svg+xml');
 download('#json',JSON.stringify(scene),'application/json');
 document.querySelector('figure img').src=document.querySelector('#svg').href;
 document.querySelector('figcaption').textContent='Вариант '+(variant+1)+' · Фигур: '+scene.shapes.length;
 document.querySelector('#reduced').hidden=!(motion.checked&&reduced.matches);
}
function generate(){
 scene=generateVectorArt(brief.value,{variant}).scene;
 update();
 persist();
}
function restore(item){
 brief.value=item.brief;
 variant=item.variant;
 motion.checked=item.motion;
 scene=item.scene;
 update();
}
function refresh(){
 const items=store.list();
 saved.replaceChildren();
 document.querySelector('#saved-count').textContent=items.length;
 for(const {id,item} of items){
  const row=document.createElement('li');
  const open=document.createElement('button');
  const thumb=document.createElement('img');
  thumb.alt='';
  thumb.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(exportVectorArt(item.scene));
  const name=(item.brief.trim().slice(0,55)||'Без названия')+' · № '+(item.variant+1);
  open.append(thumb,document.createTextNode(name));
  open.onclick=()=>{restore(item);persist();};
  const remove=document.createElement('button');
  remove.textContent='Удалить';
  remove.setAttribute('aria-label','Удалить '+name);
  remove.onclick=()=>{
   try{
    if(!confirm('Удалить сохранённый вариант «'+name+'»?'))return;
    status.textContent=store.remove(id,item)?'Вариант удалён.':'Список изменился в другой вкладке.';
    refresh();
   }catch{failure();}
  };
  row.append(open,remove);
  saved.append(row);
 }
}
brief.addEventListener('input',()=>{variant=0;generate();});
motion.addEventListener('change',()=>{update();persist();});
reduced.addEventListener('change',update);
previous.onclick=()=>{variant--;generate();};
document.querySelector('#next').onclick=()=>{variant++;generate();};
document.querySelector('#save-vector').onclick=()=>{
 try{
  const result=store.save(snapshot());
  refresh();
  document.querySelector('#library').open=true;
  status.textContent={saved:'Вариант сохранён.',duplicate:'Этот вариант уже сохранён.',full:'Сохранено 12 вариантов. Удалите один, чтобы добавить новый.'}[result];
 }catch{failure();}
};
window.addEventListener('storage',event=>{
 if(event.key===null||/^uds:vector:v1:\d+$/.test(event.key)){
  try{refresh();}catch{failure();}
 }
});
try{
 store=vectorStore(localStorage);
 refresh();
 const draft=store.draft();
 if(draft)restore(draft);
}catch{failure();}
if(!scene){
 scene=generateVectorArt(brief.value).scene;
 update();
}
