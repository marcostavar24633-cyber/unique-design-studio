import {maxBevelRadius} from '../src/engine/scene-contour.js';
import {mountSceneBrief} from './scene-brief.js';
import {orbitExample} from './orbit-example.js';
import {syncSceneRenderer} from '../src/engine/scene-render-sync.js';
import {convertSvgSceneTo3d} from '../src/engine/ai-scene-svg-bridge.js';
import {sceneMaterialPreset} from '../src/engine/ai-scene-materials.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';
import {mountInteractiveScene} from '../src/engine/ai-scene-interactive.js';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
import {createSceneAutosave} from '../src/engine/ai-scene-autosave.js';
import {createBrowserSceneProjectStore} from '../src/engine/ai-scene-project-store.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';
import {setupHdrPreview} from './scene-hdri.js';

const cameraPresets={front:[0,0,7.5],'three-quarter':[4.1,2.5,5.8],high:[0,6.8,3.2],side:[7.1,0,2.3],low:[0,-3.3,6.7]};
const physicalPresets={glass:{transmission:1,ior:1.5,thickness:.3},frosted:{transmission:.85,ior:1.45,thickness:.5},lacquer:{clearcoat:1,clearcoatRoughness:.1}};
const deformationTypes={twist:['Скручивание',3.14],bend:['Изгиб',1],taper:['Сужение',.8],wave:['Волна',.5]};
const $=id=>document.getElementById(id);
let initial={background:'#111827',camera:[0,1.5,7],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#7189ff',roughness:.45,metalness:.15}]};
const store=createBrowserSceneProjectStore();
let projectId='scene-main',projectName='Моя 3D-сцена',selected=0,mode='translate',axis='x',renderer=null,closed=false;
if(location.hash==='#orbit'){
 initial=orbitExample();
 document.querySelector('.viewport').classList.add('orbit-viewport');
 projectId='scene-orbit';
 projectName='Орбита';
 $('scene-title').textContent='ОРБИТА';
 $('example-link').textContent='Скачать оригинал';
 $('example-link').href=URL.createObjectURL(new Blob([exportSceneProject(initial,{name:projectName})],{type:'application/json'}));
 $('example-link').removeAttribute('target');
 $('example-link').download='orbit.json';
}
if(store){const recovered=store.load(projectId);if(recovered.valid){initial=recovered.scene;projectName=recovered.name;}}
const status=(message)=>{$('save-status').textContent=message;};
const autosave=store?createSceneAutosave({delay:900,save:scene=>store.save(projectId,scene,{name:projectName}),onStatus:s=>status(s.state==='saved'?'Сохранено':s.state==='error'?'Ошибка сохранения':s.state==='pending'?'Есть изменения…':'Готово')}):null;
const session=createSceneEditorSession(initial,{autosave,onChange:()=>{syncRenderer();refresh();}});
const viewport=$('scene-canvas');
const hint=document.querySelector('.viewport .hint');
const interactiveHint=hint.textContent;
let syncedCamera=initial.camera;
mountSceneBrief(session);
function syncRenderer(){
 const snapshot=session.snapshot();
 if(!renderer){
  viewport.innerHTML=renderSceneFallback(snapshot.scene);
  return;
 }
 const cameraChanged=snapshot.scene.camera.some((v,i)=>v!==syncedCamera[i]);
 syncedCamera=snapshot.scene.camera;
 if(cameraChanged)renderer.setScene(snapshot.scene);
 else syncSceneRenderer(renderer,snapshot);
}
let appliedLook=null;
function syncLook(scene){
 const look=scene.look??{lighting:'studio',exposure:1,bloom:0};
 $('lighting-profile').value=look.lighting;
 for(const key of ['exposure','bloom']){
  $(key).value=look[key];
  $(key+'-value').textContent=look[key].toFixed(2);
 }
 if(!renderer)return;
 if(appliedLook?.lighting!==look.lighting)renderer.setLightingProfile(look.lighting);
 if(appliedLook?.exposure!==look.exposure)renderer.setExposure(look.exposure);
 if(appliedLook?.bloom!==look.bloom)renderer.setBloom(look.bloom);
 appliedLook=look;
}
function refresh(){
 syncLook(session.snapshot().scene);
 const scene=session.snapshot().scene;
 $('camera-value').textContent=scene.camera.map(n=>Number(n.toFixed(2))).join(' / ');
 selected=session.select(Math.min(session.snapshot().selectedIndex??0,scene.objects.length-1));
 $('object-count').textContent=scene.objects.length+' объект(ов)';
 $('object').replaceChildren(...scene.objects.map((o,i)=>new Option((o.part||'Объект')+' '+(i+1)+' · '+o.geometry,String(i))));
 $('object').value=String(Math.min(selected,scene.objects.length-1));
 const o=scene.objects[selected];if(!o)return;
 refreshDeformations(o);
 $('relief-control').hidden=o.relief===undefined;
 $('relief').value=o.relief??.75;
 $('relief-value').textContent=Number($('relief').value).toFixed(2);
 $('part-name').value=o.part??'';
 $('edit-depth').hidden=o.geometry!=='extrusion';
 $('edit-bevel').hidden=!['box','extrusion'].includes(o.geometry);
 $('profile-depth').value=o.depth??'';
 if(!$('edit-bevel').hidden){
  const limit=o.geometry==='box'?.25:maxBevelRadius(o);
  $('bevel-limit').textContent='Максимальный радиус для объекта — '+limit;
  $('bevel-radius').max=limit;
  $('bevel-radius').value=o.bevelRadius??0;
  $('bevel-segments').value=o.bevelSegments??3;
  $('bevel-segments').disabled=!o.bevelRadius;
 }
 $('geometry').value=o.geometry;$('color').value=o.color;
 ['x','y','z'].forEach((a,i)=>{$('p'+a).value=o.position[i];$('r'+a).value=o.rotation[i];});
 $('scale').value=o.scale;$('scale-value').value=Number(o.scale).toFixed(1);
 $('physicalPreset').value=o.physical?Object.keys(physicalPresets).find(k=>JSON.stringify(physicalPresets[k])===JSON.stringify(o.physical))??'custom':'';$('materialPreset').value='';$('roughness').value=o.roughness;$('metalness').value=o.metalness;
 $('undo').disabled=!session.snapshot().canUndo;$('redo').disabled=!session.snapshot().canRedo;
}
function refreshDeformations(object){
 const operations=object.deformations??[];
 const list=$('deformation-list');list.replaceChildren();
 operations.forEach((op,index)=>{
  const [name,max]=deformationTypes[op.type];
  const label=document.createElement('label'),slider=document.createElement('input'),value=document.createElement('output'),remove=document.createElement('button');
  slider.type='range';slider.setAttribute('aria-label',`${name}, эффект ${index+1}`);slider.min=-max;slider.max=max;slider.step='any';slider.value=op.amount;
  value.textContent=op.amount.toFixed(2);label.append(name+' ',value,slider);
  slider.addEventListener('input',()=>value.textContent=Number(slider.value).toFixed(2));
  slider.addEventListener('change',()=>patch({deformations:operations.map((item,i)=>i===index?{...item,amount:Number(slider.value)}:item)}));
  remove.type='button';remove.textContent='Удалить '+name;remove.setAttribute('aria-label',`Удалить ${name}, эффект ${index+1}`);remove.addEventListener('click',()=>patch({deformations:operations.filter((_,i)=>i!==index)}));
  list.append(label,remove);
 });
 $('deformation-add').disabled=operations.length>=8;
 $('deformation-clear').disabled=!operations.length;
}
function choose(index){selected=session.select(Number(index))??0;refresh();}
function patch(values){
 if(!session.update(values)){
  refresh();
  if('depth' in values||'bevelRadius' in values||'bevelSegments' in values)status('Проверьте глубину, допустимый радиус и число сегментов.');
 }
}
$('bevel-radius').addEventListener('change',e=>patch({bevelRadius:e.target.valueAsNumber}));
$('bevel-segments').addEventListener('change',e=>patch({bevelSegments:e.target.valueAsNumber}));
function updateProjects(){
 if(!store)return;const items=store.list();$('projects').innerHTML='<option value="">Выберите проект</option>'+items.map(x=>'<option value="'+x.id+'">'+x.name.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'</option>').join('');
}
const hdrAvailable=setupHdrPreview(()=>renderer);
function showFallback(){
 hdrAvailable(false);
 $('camera-capture').disabled=true;
 renderer=null;
 hint.textContent='Упрощённый просмотр без WebGL. Выберите объект в списке. Вращение и свойства материалов видны только в 3D.';
 syncRenderer();
}
async function startViewport(){
 hint.textContent='Загружаем 3D. Пока доступен упрощённый просмотр.';
 syncRenderer();
 try{
  const [THREE,{OrbitControls},environmentModule,postprocessing]=await Promise.all([import('three'),import('three/addons/controls/OrbitControls.js'),import('three/addons/environments/RoomEnvironment.js').catch(()=>null),Promise.all([import('three/addons/postprocessing/EffectComposer.js'),import('three/addons/postprocessing/RenderPass.js'),import('three/addons/postprocessing/UnrealBloomPass.js'),import('three/addons/postprocessing/OutputPass.js')]).then(parts=>Object.assign({},...parts)).catch(()=>null)]);
  if(closed)return;
  viewport.replaceChildren();
  renderer=mountInteractiveScene(viewport,session.snapshot().scene,{
   THREE,OrbitControls,postprocessing,RoomEnvironment:environmentModule?.RoomEnvironment,lightingProfile:$('lighting-profile').value,quality:$('render-quality').value,
   onSelect:index=>{if(index!==null)choose(index);},
   onSceneChange:change=>{if(change.index!==undefined){session.select(change.index);session.update({position:change.position});}}
  });
  if(!renderer)return showFallback();
  viewport.querySelector('canvas').addEventListener('webglcontextlost',showFallback,{once:true});
  appliedLook={lighting:$('lighting-profile').value,exposure:1,bloom:0};
  syncLook(session.snapshot().scene);
  hdrAvailable(true);
  $('camera-capture').disabled=false;
  hint.textContent=interactiveHint;
 }catch{if(!closed)showFallback();}
}
$('camera-apply').addEventListener('click',()=>{
 const name=$('camera-preset').value;
 if(!Object.hasOwn(cameraPresets,name))return;
 const camera=cameraPresets[name];
 if(!session.setCamera(camera)){
  // The saved camera may be unchanged while the live OrbitControls view moved.
  renderer?.setScene(session.snapshot().scene);
 }
 $('camera-message').textContent='Ракурс применён к проекту.';
});
$('camera-capture').addEventListener('click',()=>{
 if(!renderer)return;
 const camera=renderer.getScene().camera;
 const previous=session.snapshot().scene.camera;
 // OrbitControls converts the saved position to spherical coordinates and back.
 // Ignore floating-point drift without rounding or changing the stored project.
 if(camera.every((v,i)=>Math.abs(v-previous[i])<1e-10)){
  $('camera-message').textContent='Текущий вид уже сохранён.';
 }else if(session.setCamera(camera)){
  $('camera-message').textContent='Текущий вид сохранён в проекте.';
 }else{
  $('camera-message').textContent='Камера за пределами проекта. Приблизьте сцену и повторите.';
 }
});
for(const id of ['lighting-profile','exposure','bloom']){
 $(id).addEventListener('change',()=>session.setLook({
  lighting:$('lighting-profile').value,
  exposure:$('exposure').valueAsNumber,
  bloom:$('bloom').valueAsNumber
 }));
}
$('exposure').addEventListener('input',e=>{
 const value=e.target.valueAsNumber;
 $('exposure-value').textContent=value.toFixed(2);
 renderer?.setExposure(value);
});
$('render-quality').addEventListener('change',e=>renderer?.setQuality(e.target.value));
$('deformation-add').addEventListener('click',()=>{
 const operations=session.snapshot().scene.objects[selected]?.deformations??[];
 const type=$('deformation-type').value;
 if(operations.length<8&&Object.hasOwn(deformationTypes,type))patch({deformations:[...operations,{type,amount:.2}]});
});
$('deformation-clear').addEventListener('click',()=>patch({deformations:[]}));
$('relief').addEventListener('input',e=>$('relief-value').textContent=e.target.valueAsNumber.toFixed(2));
$('relief').addEventListener('change',e=>patch({relief:e.target.valueAsNumber}));
$('part-name').addEventListener('change',e=>{
 const name=e.target.value.trim();
 if(/[<>]/.test(name)){refresh();alert('Уберите угловые скобки из названия детали.');return;}
 patch({part:name});
});
$('object').addEventListener('change',e=>choose(e.target.value));
$('add-object').addEventListener('click',()=>{session.addObject();});
$('remove-object').addEventListener('click',()=>{session.removeSelectedObject();});
$('profile-depth').addEventListener('change',e=>patch({depth:e.target.valueAsNumber}));
$('geometry').addEventListener('change',e=>patch({geometry:e.target.value}));
$('color').addEventListener('change',e=>patch({color:e.target.value}));
['px','py','pz','rx','ry','rz'].forEach((id,i)=>$(id).addEventListener('change',e=>{const key=i<3?'position':'rotation',slot=i%3,value=Number(e.target.value);if(!Number.isFinite(value))return;const vector=[...session.snapshot().scene.objects[selected][key]];vector[slot]=value;patch({[key]:vector});}));
$('scale').addEventListener('input',e=>{$('scale-value').value=Number(e.target.value).toFixed(1);});
$('scale').addEventListener('change',e=>patch({scale:Number(e.target.value)}));
$('physicalPreset').addEventListener('change',e=>{const key=e.target.value;if(key==='')patch({physical:undefined});else if(Object.hasOwn(physicalPresets,key))patch({physical:{...physicalPresets[key]},metalness:0,roughness:key==='frosted'?.55:.1});});
$('materialPreset').addEventListener('change',e=>{const preset=sceneMaterialPreset(e.target.value);if(preset)patch(preset);});
$('roughness').addEventListener('change',e=>patch({roughness:Number(e.target.value)}));
$('metalness').addEventListener('change',e=>patch({metalness:Number(e.target.value)}));
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.mode;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('primary',b===button));}));
document.querySelectorAll('[data-axis]').forEach(button=>button.addEventListener('click',()=>{axis=button.dataset.axis;document.querySelectorAll('[data-axis]').forEach(b=>b.classList.toggle('primary',b===button));}));
$('apply-transform').addEventListener('click',()=>{const delta=Number($('delta').value);session.transform({mode,axis,delta});});
$('undo').addEventListener('click',()=>{session.undo();});
$('redo').addEventListener('click',()=>{session.redo();});
$('save').addEventListener('click',()=>{if(!store){status('Хранилище недоступно');return;}autosave?.flush();const ok=store.save(projectId,session.snapshot().scene,{name:projectName});status(ok?'Сохранено':'Ошибка сохранения');updateProjects();});
$('load').addEventListener('click',()=>{const id=$('projects').value;if(!id||!store)return;const item=store.load(id);if(!item.valid){status('Не удалось загрузить проект');return;}if(!canSwitchProject())return;projectId=id;projectName=item.name;session.reset(item.scene);updateProjects();status('Проект загружен');});
$('remove').addEventListener('click',()=>{const id=$('projects').value;if(!id||!store)return;if(store.remove(id)){if(id===projectId)autosave?.cancel();updateProjects();status('Проект удалён');}});
$('export-scene-html').addEventListener('click',()=>downloadScene(false));
$('export-scene-offline').addEventListener('click',()=>downloadScene(true));
async function downloadScene(offline){
 const snapshot=session.snapshot().scene;
 try{
  const {scenePlayerMarkup}=await import('../src/engine/scene-player.js');
  let html='<!doctype html><html lang="ru"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>3D · UNIQUE</title><body>'+scenePlayerMarkup(snapshot)+'</body></html>';
  if(offline)html=await (await import('./offline-scene.js')).embedSceneRuntime(html);
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  a.download=offline?'unique-3d-offline.html':'unique-3d.html';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),1000);
 }catch{status('Не удалось подготовить HTML.');}
}
$('export').addEventListener('click',()=>{const file=exportSceneProject(session.snapshot().scene,{name:projectName});if(!file)return;const url=URL.createObjectURL(new Blob([file],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='scene-project.json';a.click();URL.revokeObjectURL(url);});
$('vector-mode').addEventListener('change',()=>{$('depth-field').hidden=$('vector-mode').value!=='extrude';});
$('add-vector').addEventListener('click',()=>$('vector-file').click());
$('vector-file').addEventListener('change',async event=>{
 const file=event.target.files?.[0];
 event.target.value='';
 if(!file)return;
 if(file.size>512*1024){status('Размер JSON превышает 512 КиБ');return;}
 const before=session.snapshot(),id=projectId;
 try{
  const extrude=$('vector-mode').value==='extrude';
  const depth=$('vector-depth').valueAsNumber;
  if(extrude&&(!Number.isFinite(depth)||depth<.01||depth>1)){status('Глубина должна быть от 0,01 до 1');return;}
  const result=convertSvgSceneTo3d(JSON.parse(await file.text()),{extrude,depth});
  if(closed)return;
  if(id!==projectId||JSON.stringify(before.scene)!==JSON.stringify(session.snapshot().scene)){
   status('Сцена изменилась. Выберите файл ещё раз.');return;
  }
  if(result.error==='unsupported-mask'){status('Импорт масок в 3D пока недоступен');return;}
  if(result.error==='too-many-shapes'){status('В файле больше 24 фигур');return;}
  if(!result.valid){status(extrude?'Проверьте заливку, размер и замкнутость контуров. До 64 точек вместе с отверстиями, без касаний и пересечений.':'Проверьте формат композиции SVG Engine');return;}
  if(!session.appendObjects(result.scene.objects)){status('На сцене может быть не больше 24 объектов');return;}
  status('Добавлено объектов: '+result.scene.objects.length);
 }catch{status('Не удалось прочитать JSON композиции');}
});
$('import').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const result=importSceneProject(await file.text());if(!result.valid){status('Файл проекта повреждён или несовместим');return;}if(!canSwitchProject())return;projectName=result.name;projectId='import-'+Date.now().toString(36);session.reset(result.scene);status('Проект импортирован');}catch{status('Ошибка чтения файла');}finally{e.target.value='';}});
function canSwitchProject(){
 if(!autosave?.getState().dirty || autosave.flush())return true;
 status('Не удалось сохранить текущую сцену. Сначала экспортируйте её в JSON.');
 return false;
}
updateProjects();refresh();startViewport();
window.addEventListener('pagehide',()=>{closed=true;session.flushAutosave();session.dispose({flushPending:true});renderer?.dispose();},{once:true});
