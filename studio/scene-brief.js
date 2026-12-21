import {generateProceduralScene,proceduralPreviewScene} from '../src/engine/procedural-scene.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';

export function mountSceneBrief(session){
 const form=document.querySelector('#scene-form');
 const input=document.querySelector('#scene-brief');
 const results=document.querySelector('#scene-variants');
 const status=document.querySelector('#brief-result');
 const apply=document.querySelector('#apply-scene');
 let next=0,selected=null,previewLook=null;
 input.addEventListener('input',()=>{
  results.replaceChildren();
  selected=null;
  next=0;
  apply.hidden=true;
  status.textContent='Описание изменено. Создайте новые эскизы.';
 });
 form.addEventListener('submit',event=>{
  event.preventDefault();
  const brief=input.value.trim();
  if(!brief){status.textContent='Введите описание сцены.';return;}
  const mobile=matchMedia('(max-width: 850px)').matches;
  const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)').matches;
  results.replaceChildren();
  selected=null;apply.hidden=true;
  const previousLook=session.snapshot().scene.look;
  previewLook=JSON.stringify(previousLook??null);
  for(let i=0;i<3;i++){
   const result=generateProceduralScene(brief,{variant:next++,mode:'cinematic',mobile,reducedMotion});
   const scene=proceduralPreviewScene(result,previousLook);
   if(!scene)continue;
   const button=document.createElement('button');
   button.type='button';
   button.innerHTML=renderSceneFallback(scene,{thumbnail:true});
   const title={orbit:'Орбита',grid:'Сетка',spiral:'Спираль',steps:'Ступени',arc:'Дуга',wave:'Волна'}[result.layout];
   button.append(result.scene.objects.length===1?'Эскиз '+(i+1):title+' '+(i+1));
   button.setAttribute('aria-pressed','false');
   button.onclick=()=>{
    selected=scene;
    for(const child of results.children)child.setAttribute('aria-pressed',String(child===button));
    const details=result.limited?'Показано '+selected.objects.length+' из '+result.requested+' объектов. ':
     result.automatic?'Формы подобраны автоматически. ':'Объектов: '+selected.objects.length+'. ';
    status.textContent=details+'Эскиз заменит сцену с автосохранением. Изменение можно отменить.';
    apply.hidden=false;
   };
   results.append(button);
  }
  results.firstElementChild?.click();
 });
 apply.addEventListener('click',()=>{
  if(!selected)return;
  if(JSON.stringify(session.snapshot().scene.look??null)!==previewLook){
   status.textContent='Настройки света изменились. Создайте новые эскизы, чтобы предпросмотр совпадал с итоговой сценой.';
   return;
  }
  status.textContent=session.applyComposition(selected)?'Сцена применена. Для возврата нажмите ↶.':'Этот вариант уже открыт.';
  previewLook=JSON.stringify(session.snapshot().scene.look??null);
 });
}
