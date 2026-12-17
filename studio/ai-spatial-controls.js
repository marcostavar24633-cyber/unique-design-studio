import {validateSpatialStyle} from '../src/engine/ai-spatial-ui.js';
import {validateSpatialContour} from '../src/engine/ai-spatial-contour.js';
import {exportSpatialMeshProject} from '../src/engine/ai-spatial-mesh.js';
import {createOutlineEditor} from './ai-spatial-outline-editor.js';

// Reuse the composition editor's validated, undoable operations. Controls do
// not mutate the draft and need neither an AI request nor any network asset.
export function createSpatialControls(document,{scope,onApply,onExport}){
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
 const contourField=document.createElement('label');
 contourField.textContent='Контур '+name+' (JSON) ';
 const contourInput=document.createElement('textarea');
 contourInput.rows=2;contourInput.maxLength=300;
 contourInput.placeholder='[[0,15],[15,0],[100,0],[100,100],[0,100]]';
 contourInput.setAttribute('aria-label','Контур '+name+' (JSON)');
 const outline=createOutlineEditor(document,{name,onChange:vertices=>{
  contourInput.value=vertices?JSON.stringify(vertices):'';
  contourInput.setCustomValidity('');
 }});
 const syncOutline=()=>{
  let vertices=null;
  try{vertices=JSON.parse(contourInput.value);}catch{/* empty or invalid JSON */}
  outline.sync(vertices);
 };
 contourInput.addEventListener('input',()=>{contourInput.setCustomValidity('');syncOutline();});
 group.append(outline.element);
 contourField.append(contourInput);group.append(contourField);
 const apply=document.createElement('button');apply.type='button';apply.textContent='Применить объём '+name;
 group.append(apply);
 const meshTools=document.createElement('div');
 const ratioLabel=document.createElement('label');ratioLabel.textContent='Пропорции 3D '+name+' (ширина / высота) ';
 const ratio=document.createElement('input');ratio.type='number';ratio.min='.25';ratio.max='4';ratio.step='any';ratio.required=true;ratio.value='1';
 ratioLabel.append(ratio);meshTools.append(ratioLabel);
 const meshExport=document.createElement('button');meshExport.type='button';meshExport.textContent='Скачать 3D-форму '+name;
 meshTools.append(meshExport);group.append(meshTools);
 let appliedStyle=null,palette='#ffffff';
 let role=section?'section':null;
 meshExport.onclick=()=>{
  if(!appliedStyle?.contour||!ratio.checkValidity()){ratio.reportValidity();return;}
  const project=exportSpatialMeshProject(appliedStyle,{role,color:palette,aspect:ratio.valueAsNumber});
  if(project)onExport?.(project);
 };
 const update=()=>{
  const hasSurface=type.value==='surface';
  contourField.hidden=!hasSurface;contourField.style.display=hasSurface?'':'none';
  outline.element.hidden=!hasSurface;outline.element.style.display=hasSurface?'':'none';
  contourInput.disabled=!hasSurface;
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
  if(!contourInput.disabled&&contourInput.value.trim()){
   let vertices;
   try{vertices=validateSpatialContour(JSON.parse(contourInput.value));}catch{/* invalid JSON */}
   if(!vertices){
    contourInput.setCustomValidity('Нужны 4–12 вершин выпуклого контура в диапазоне 0–100, с широкой центральной областью.');
    contourInput.reportValidity();return;
   }
   contourInput.setCustomValidity('');values.contour=vertices;
  }
  const checked=validateSpatialStyle(values,role);
  if(checked)onApply(checked);
 };
 function sync(nextRole,style,color='#ffffff'){
  role=section?'section':nextRole;
  appliedStyle=style;palette=color;
  const canExport=Boolean(onExport&&role&&style?.type==='surface'&&style.contour);
  meshTools.hidden=!canExport;meshTools.style.display=canExport?'':'none';meshExport.disabled=!canExport;ratio.disabled=!canExport;
  group.hidden=!role;group.style.display=role?'':'none';
  type.replaceChildren();
  addOption('','Без объёма');addOption('surface','Объёмная поверхность');
  if(['heading','metric'].includes(role))addOption('extrusion','Рельефный текст');
  type.value=style?.type??'';
  contourInput.value=style?.contour?JSON.stringify(style.contour):'';
  contourInput.setCustomValidity('');
  syncOutline();
  for(const [key,{input,initial}] of Object.entries(fields))input.value=String(style?.[key]??initial);
  update();
 }
 sync(role,null);
 return {element:group,sync};
}
