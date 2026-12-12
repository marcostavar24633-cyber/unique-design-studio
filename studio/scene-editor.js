import * as THREE from 'three';
import {OrbitControls} from 'three/addons/controls/OrbitControls.js';
import {mountInteractiveScene} from '../src/engine/ai-scene-interactive.js';
import {createSceneEditorSession} from '../src/engine/ai-scene-session.js';
import {createSceneAutosave} from '../src/engine/ai-scene-autosave.js';
import {createBrowserSceneProjectStore} from '../src/engine/ai-scene-project-store.js';
import {exportSceneProject,importSceneProject} from '../src/engine/ai-scene-project.js';

const $=id=>document.getElementById(id);
let initial={background:'#111827',camera:[0,1.5,7],objects:[{geometry:'box',position:[0,0,0],rotation:[0,0,0],scale:1,color:'#7189ff',roughness:.45,metalness:.15}]};
const store=createBrowserSceneProjectStore();
let projectId='scene-main',projectName='Моя 3D-сцена',selected=0,mode='translate',axis='x',renderer=null,sceneState=initial;
if(store){const recovered=store.load(projectId);if(recovered.valid){initial=recovered.scene;projectName=recovered.name;}}
const status=(message)=>{$('save-status').textContent=message;};
const autosave=store?createSceneAutosave({delay:900,save:scene=>store.save(projectId,scene,{name:projectName}),onStatus:s=>status(s.state==='saved'?'Сохранено':s.state==='error'?'Ошибка сохранения':s.state==='pending'?'Есть изменения…':'Готово')}):null;
const session=createSceneEditorSession(initial,{autosave,onChange:scene=>{sceneState=scene;syncRenderer();refresh();}});
function syncRenderer(){if(!renderer)return;const snap=session.snapshot().scene;const current=renderer.getScene?.();if(current&&current.objects.length!==snap.objects.length){renderer.setScene(snap);return;}snap.objects.forEach((o,i)=>renderer.updateObject(i,o,{notify:false}));}
function refresh(){
 const scene=session.snapshot().scene;selected=session.snapshot().selectedIndex??selected;
 $('object-count').textContent=scene.objects.length+' объект(ов)';
 $('object').innerHTML=scene.objects.map((o,i)=>'<option value="'+i+'">Объект '+(i+1)+' · '+o.geometry+'</option>').join('');
 $('object').value=String(Math.min(selected,scene.objects.length-1));
 const o=scene.objects[selected];if(!o)return;
 $('geometry').value=o.geometry;$('color').value=o.color;
 ['x','y','z'].forEach((a,i)=>{$('p'+a).value=o.position[i];$('r'+a).value=o.rotation[i];});
 $('scale').value=o.scale;$('scale-value').value=Number(o.scale).toFixed(1);
 $('roughness').value=o.roughness;$('metalness').value=o.metalness;
 $('undo').disabled=!session.snapshot().canUndo;$('redo').disabled=!session.snapshot().canRedo;
}
function choose(index){selected=session.select(Number(index))??0;refresh();}
function patch(values){if(session.update(values))syncRenderer();else status('Не удалось применить значение');}
function updateProjects(){
 if(!store)return;const items=store.list();$('projects').innerHTML='<option value="">Выберите проект</option>'+items.map(x=>'<option value="'+x.id+'">'+x.name.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))+'</option>').join('');
}
renderer=mountInteractiveScene($('scene-canvas'),initial,{THREE,OrbitControls,onSelect:index=>{if(index!==null)choose(index);},onSceneChange:change=>{if(change.index!==undefined){session.select(change.index);session.update({position:change.position});}}});
if(!renderer){status('WebGL недоступен — проверьте поддержку браузера');$('scene-canvas').innerHTML='<p style="padding:24px;color:#cbd5e1">Не удалось запустить WebGL. Откройте страницу в браузере с поддержкой аппаратного ускорения.</p>';}
$('object').addEventListener('change',e=>choose(e.target.value));
$('add-object').addEventListener('click',()=>{if(session.addObject()){syncRenderer();refresh();}});
$('remove-object').addEventListener('click',()=>{if(session.removeSelectedObject()){syncRenderer();refresh();}});
$('geometry').addEventListener('change',e=>patch({geometry:e.target.value}));
$('color').addEventListener('change',e=>patch({color:e.target.value}));
['px','py','pz','rx','ry','rz'].forEach((id,i)=>$(id).addEventListener('change',e=>{const key=i<3?'position':'rotation',slot=i%3,value=Number(e.target.value);if(!Number.isFinite(value))return;const vector=[...session.snapshot().scene.objects[selected][key]];vector[slot]=value;patch({[key]:vector});}));
$('scale').addEventListener('input',e=>{$('scale-value').value=Number(e.target.value).toFixed(1);});
$('scale').addEventListener('change',e=>patch({scale:Number(e.target.value)}));
$('roughness').addEventListener('change',e=>patch({roughness:Number(e.target.value)}));
$('metalness').addEventListener('change',e=>patch({metalness:Number(e.target.value)}));
document.querySelectorAll('[data-mode]').forEach(button=>button.addEventListener('click',()=>{mode=button.dataset.mode;document.querySelectorAll('[data-mode]').forEach(b=>b.classList.toggle('primary',b===button));}));
document.querySelectorAll('[data-axis]').forEach(button=>button.addEventListener('click',()=>{axis=button.dataset.axis;document.querySelectorAll('[data-axis]').forEach(b=>b.classList.toggle('primary',b===button));}));
$('apply-transform').addEventListener('click',()=>{const delta=Number($('delta').value);if(session.transform({mode,axis,delta}))syncRenderer();});
$('undo').addEventListener('click',()=>{session.undo();syncRenderer();});
$('redo').addEventListener('click',()=>{session.redo();syncRenderer();});
$('save').addEventListener('click',()=>{if(!store){status('Хранилище недоступно');return;}autosave?.flush();const ok=store.save(projectId,session.snapshot().scene,{name:projectName});status(ok?'Сохранено':'Ошибка сохранения');updateProjects();});
$('load').addEventListener('click',()=>{const id=$('projects').value;if(!id||!store)return;const item=store.load(id);if(!item.valid){status('Не удалось загрузить проект');return;}projectId=id;projectName=item.name;session.reset(item.scene);syncRenderer();updateProjects();status('Проект загружен');});
$('remove').addEventListener('click',()=>{const id=$('projects').value;if(!id||!store)return;if(store.remove(id)){updateProjects();status('Проект удалён');}});
$('export').addEventListener('click',()=>{const file=exportSceneProject(session.snapshot().scene,{name:projectName});if(!file)return;const url=URL.createObjectURL(new Blob([file],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='scene-project.json';a.click();URL.revokeObjectURL(url);});
$('import').addEventListener('click',()=>$('file').click());
$('file').addEventListener('change',async e=>{const file=e.target.files?.[0];if(!file)return;try{const result=importSceneProject(await file.text());if(!result.valid){status('Файл проекта повреждён или несовместим');return;}projectName=result.name;projectId='import-'+Date.now().toString(36);session.reset(result.scene);syncRenderer();status('Проект импортирован');}catch{status('Ошибка чтения файла');}finally{e.target.value='';}});
updateProjects();refresh();
window.addEventListener('pagehide',()=>{session.flushAutosave();session.dispose({flushPending:true});renderer?.dispose();},{once:true});
