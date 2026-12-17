import {validateSpatialContour} from '../src/engine/ai-spatial-contour.js';
import {createSpatialOutline,editSpatialOutline} from '../src/engine/ai-spatial-outline-edit.js';

export function createOutlineEditor(document,{name,onChange}){
 const element=document.createElement('div');
 element.className='spatial-outline-editor';
 const row=document.createElement('div');
 Object.assign(row.style,{display:'flex',flexWrap:'wrap',gap:'8px'});
 const button=(label,parent,action)=>{
  const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=action;parent.append(b);return b;
 };
 let points=null,selected=0,drag=null;
 const create=button('Создать контур',row,()=>{points=createSpatialOutline();selected=0;commit();});
 const clear=button('Убрать контур',row,()=>{points=null;selected=0;commit();});
 element.append(row);
 const panel=document.createElement('div');
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
 svg.setAttribute('viewBox','-8 -8 116 116');svg.setAttribute('preserveAspectRatio','none');
 svg.setAttribute('role','img');svg.setAttribute('aria-label','Визуальный контур '+name);
 Object.assign(svg.style,{display:'block',width:'100%',maxWidth:'320px',aspectRatio:'1 / 1',touchAction:'none',background:'#18202a',borderRadius:'8px'});
 panel.append(svg);
 const controls=document.createElement('div');Object.assign(controls.style,{display:'flex',flexWrap:'wrap',gap:'8px'});
 const field=(title,input)=>{
  const label=document.createElement('label');label.textContent=title+' ';input.setAttribute('aria-label',title);
  // The composition panel lives inside the autopilot form. These controls are
  // validated by their own explicit edit action, never by site generation.
  input.setAttribute('form','uds-spatial-outline-standalone');label.append(input);controls.append(label);return input;
 };
 const vertex=field('Вершина',document.createElement('select'));
 const coordinate=title=>{
  const input=document.createElement('input');input.type='number';input.min='0';input.max='100';input.step='1';input.required=true;
  input.style.width='5em';return field(title,input);
 };
 const x=coordinate('X вершины'),y=coordinate('Y вершины');
 vertex.onchange=()=>{selected=Number(vertex.value);render();};
 button('Переместить вершину',controls,()=>{
  if(!x.checkValidity()){x.reportValidity();return;}if(!y.checkValidity()){y.reportValidity();return;}
  edit('move',[x.valueAsNumber,y.valueAsNumber]);
 });
 const chamfer=button('Скосить угол',controls,()=>edit('chamfer'));
 const remove=button('Удалить вершину',controls,()=>edit('remove'));
 panel.append(controls);element.append(panel);
 const status=document.createElement('p');status.setAttribute('role','status');element.append(status);

 const shape=(tag,attrs)=>{
  const node=document.createElementNS(svg.namespaceURI,tag);
  for(const [key,value] of Object.entries(attrs))node.setAttribute(key,String(value));
  svg.append(node);return node;
 };
 function render(){
  panel.hidden=!points;panel.style.display=points?'':'none';
  create.hidden=Boolean(points);create.style.display=points?'none':'';clear.disabled=!points;
  vertex.disabled=x.disabled=y.disabled=!points;
  svg.replaceChildren();if(!points)return;
  const polygon=points.map(p=>p.join(',')).join(' ');
  shape('polygon',{points:polygon,fill:'#51677d',stroke:'#c5d6e8','stroke-width':.8});
  shape('rect',{x:20,y:20,width:60,height:60,fill:'none',stroke:'#a4b9ce','stroke-width':.5,'stroke-dasharray':'2 2','pointer-events':'none'});
  points.forEach(([cx,cy],i)=>{
   shape('circle',{cx,cy,r:3,fill:i===selected?'#ffd17a':'#ffffff','pointer-events':'none'});
   const hit=shape('circle',{cx,cy,r:7,fill:'transparent','data-vertex':i});hit.style.cursor='grab';
  });
  // Keep the focusable selects/inputs themselves stable across pointer moves.
  if(vertex.options.length!==points.length){
   vertex.replaceChildren(...points.map((_,i)=>{const option=document.createElement('option');option.value=String(i);option.textContent=String(i+1);return option;}));
  }
  vertex.value=String(selected);x.value=String(points[selected][0]);y.value=String(points[selected][1]);
  chamfer.disabled=points.length>=12;remove.disabled=points.length<=4;
 }
 function commit(){
  status.textContent=points?'Изменено. Примените объём, чтобы обновить сайт.':'Контур удалён из незавершённых настроек.';
  onChange(points?validateSpatialContour(points):null);render();
 }
 function edit(operation,point){
  if(operation==='move'&&points?.[selected]?.every((v,i)=>v===point[i]))return;
  const next=editSpatialOutline(points,selected,operation,point);
  if(!next){status.textContent='Изменение не применено: контур должен оставаться выпуклым и покрывать центральную область.';return;}
  points=next;selected=Math.min(selected,points.length-1);commit();
 }
 svg.addEventListener('pointerdown',event=>{
  const index=event.target.getAttribute('data-vertex');
  if(drag!==null||index===null||!event.isPrimary||event.button!==0)return;
  event.preventDefault();selected=Number(index);drag=event.pointerId;svg.setPointerCapture(drag);render();
 });
 svg.addEventListener('pointermove',event=>{
  if(event.pointerId!==drag)return;
  const rect=svg.getBoundingClientRect();if(!rect.width||!rect.height)return;
  const normalized=(value,start,size)=>Math.max(0,Math.min(100,Math.round((value-start)/size*116-8)));
  edit('move',[normalized(event.clientX,rect.left,rect.width),normalized(event.clientY,rect.top,rect.height)]);
 });
 const end=event=>{if(event.pointerId===drag)drag=null;};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])svg.addEventListener(event,end);
 function sync(value){
  drag=null;points=validateSpatialContour(value);selected=0;status.textContent='';render();
 }
 sync(null);return {element,sync};
}
