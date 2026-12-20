import {generateProceduralScene} from '../src/engine/procedural-scene.js';
import {renderSceneFallback} from '../src/engine/ai-scene-preview.js';

export function mountSceneBrief(session){
 const form=document.querySelector('#scene-form');
 const input=document.querySelector('#scene-brief');
 const results=document.querySelector('#scene-variants');
 const status=document.querySelector('#brief-result');
 const apply=document.querySelector('#apply-scene');
 let next=0,selected=null;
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
  for(let i=0;i<3;i++){
   const result=generateProceduralScene(brief,{variant:next++,mode:'cinematic',mobile,reducedMotion});
   if(!result.valid)continue;
   const button=document.createElement('button');
   button.type='button';
   button.innerHTML=renderSceneFallback(result.scene,{thumbnail:true});
   const title={orbit:'Орбита',grid:'Сетка',spiral:'Спираль'}[result.layout];
   button.append(result.scene.objects.length===1?'Эскиз '+(i+1):title+' '+(i+1));
   button.setAttribute('aria-pressed','false');
   button.onclick=()=>{
    selected=result.scene;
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
  status.textContent=session.applyComposition({...selected,look:session.snapshot().scene.look})?'Сцена применена. Для возврата нажмите ↶.':'Этот вариант уже открыт.';
 });
}
