import {maxHdrBytes} from '../src/engine/scene-hdri.js';

export function setupHdrPreview(getRenderer){
 const file=document.querySelector('#hdr-file');
 const load=document.querySelector('#hdr-load');
 const reset=document.querySelector('#hdr-reset');
 const message=document.querySelector('#hdr-status');
 let revision=0;
 load.onclick=()=>file.click();
 reset.onclick=()=>{
  revision++;
  getRenderer()?.resetEnvironment();
  reset.disabled=true;
  message.textContent='Студийное окружение восстановлено.';
 };
 file.onchange=async()=>{
  const selected=file.files[0];
  file.value='';
  const renderer=getRenderer();
  if(!renderer||!selected)return;
  const ticket=++revision;
  if(selected.size>maxHdrBytes){message.textContent='Размер файла превышает 12 МиБ.';return;}
  message.textContent='Подготовка отражений…';
  reset.disabled=false;
  try{
   const bytes=await selected.arrayBuffer();
   if(ticket!==revision||renderer!==getRenderer())return;
   const compact=matchMedia('(max-width: 850px)').matches||document.querySelector('#render-quality').value==='economy';
   if(!renderer.setEnvironment(bytes,compact))throw new Error('Unsupported HDR');
   message.textContent='Освещение и отражения: '+selected.name;
  }catch{
   if(ticket===revision)message.textContent='Не удалось открыть панораму. Проверьте формат RGBE RLE и размер 2:1.';
  }
 };
 return enabled=>{
  revision++;
  load.disabled=!enabled;
  reset.disabled=true;
  message.textContent=enabled?'Используется студийное окружение.':'Для HDR нужна поддержка WebGL.';
 };
}
