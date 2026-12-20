import {renderDecorativeSvg} from '../src/engine/ai-svg.js';

const prefix='uds:vector:v1:';
const maxSize=96*1024;
const slots=12;
function decode(value){
 if(!value||value.length>maxSize)return null;
 try{
  const {brief,variant,motion,scene}=JSON.parse(value);
  if(typeof brief!=='string'||brief.length>500||!Number.isSafeInteger(variant)||
   variant<0||variant>=Number.MAX_SAFE_INTEGER||typeof motion!=='boolean')return null;
  renderDecorativeSvg(scene);
  return {brief,variant,motion,scene};
 }catch{return null;}
}

// Keep the draft and each saved version independent. Never evict a saved drawing.
export function vectorStore(storage){
 const key=id=>prefix+id;
 const read=id=>decode(storage.getItem(key(id)));
 function encode(item){
  const value=JSON.stringify(item);
  if(!decode(value))throw new Error('Invalid vector snapshot');
  return value;
 }
 return {
  draft:()=>read('draft'),
  autosave:item=>storage.setItem(key('draft'),encode(item)),
  list(){
   const items=[];
   for(let id=0;id<slots;id++){
    const item=read(id);
    if(item)items.push({id,item});
   }
   return items;
  },
  save(item){
   const value=encode(item);
   let free=null;
   for(let id=0;id<slots;id++){
    const stored=storage.getItem(key(id));
    if(stored===value)return 'duplicate';
    if(!decode(stored)&&free===null)free=id;
   }
   if(free===null)return 'full';
   storage.setItem(key(free),value);
   return 'saved';
  },
  remove(id,item){
   if(!Number.isInteger(id)||id<0||id>=slots||storage.getItem(key(id))!==encode(item))return false;
   storage.removeItem(key(id));
   return true;
  }
 };
}
