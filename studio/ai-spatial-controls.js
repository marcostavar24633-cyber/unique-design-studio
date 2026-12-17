import {validateSpatialStyle} from '../src/engine/ai-spatial-ui.js';

// Reuse the composition editor's validated, undoable operations. Controls do
// not mutate the draft and need neither an AI request nor any network asset.
export function createSpatialControls(document,{scope,onApply}){
 const section=scope==='section',name=section?'секции':'элемента';
 const group=document.createElement('fieldset');
 const legend=document.createElement('legend');legend.textContent='Объём '+name;
 group.append(legend);
 const label=document.createElement('label');
 label.textContent='Форма '+name+' ';
 const type=document.createElement('select');label.append(type);group.append(label);
 const addOption=(value,text)=>{const option=document.createElement('option');option.value=value;option.textContent=text;type.append(option);};
 const fields={};
 for(const [key,title,minimum,maximum,initial] of [
  ['depth','Глубина',1,12,4],['lightAngle','Угол света',0,359,135],
  ['gloss','Блеск',0,100,35],['radius','Скругление',0,32,12],
  ['tiltX','Наклон X',-8,8,0],['tiltY','Наклон Y',-8,8,0]
 ]){
  const field=document.createElement('label');field.textContent=title+' ('+name+') ';
  const input=document.createElement('input');input.type='number';input.min=String(minimum);input.max=String(maximum);input.step='1';input.required=true;
  field.append(input);group.append(field);fields[key]={field,input,initial};
 }
 const apply=document.createElement('button');apply.type='button';apply.textContent='Применить объём '+name;
 group.append(apply);
 let role=section?'section':null;
 const update=()=>{
  for(const [key,{field,input}] of Object.entries(fields)){
   const active=Boolean(type.value)&&(!['radius','tiltX','tiltY'].includes(key)||type.value==='surface')&&(!key.startsWith('tilt')||role==='action');
   field.hidden=!active;field.style.display=active?'':'none';input.disabled=!active;
  }
 };
 type.addEventListener('change',update);
 apply.onclick=()=>{
  if(!role)return;
  if(!type.value){onApply(null);return;}
  const values={type:type.value};
  for(const [key,{input}] of Object.entries(fields)){
   if(input.disabled)continue;
   if(!input.checkValidity()){input.reportValidity();return;}
   values[key]=input.valueAsNumber;
  }
  const checked=validateSpatialStyle(values,role);
  if(checked)onApply(checked);
 };
 function sync(nextRole,style){
  role=section?'section':nextRole;
  group.hidden=!role;group.style.display=role?'':'none';
  type.replaceChildren();
  addOption('','Без объёма');addOption('surface','Объёмная поверхность');
  if(['heading','metric'].includes(role))addOption('extrusion','Рельефный текст');
  type.value=style?.type??'';
  for(const [key,{input,initial}] of Object.entries(fields))input.value=String(style?.[key]??initial);
  update();
 }
 sync(role,null);
 return {element:group,sync};
}
