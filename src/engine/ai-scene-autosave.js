import {validateScene} from './ai-scene.js';
export function createSceneAutosave({save,delay=800,setTimer=setTimeout,clearTimer=clearTimeout,onStatus=()=>{}}={}){
 if(typeof save!=='function'||!Number.isFinite(delay)||delay<0||typeof setTimer!=='function'||typeof clearTimer!=='function')throw new Error('Invalid autosave configuration');
 let timer=null,latest=null,revision=0,savedRevision=0,disposed=false,generation=0;
 const status=state=>{try{onStatus({state,revision,savedRevision,dirty:revision!==savedRevision});}catch{}};
 const persist=()=>{
  if(disposed||!latest)return false;
  const snapshot=latest,version=revision;
  let ok=false;try{ok=save(snapshot.scene,snapshot.metadata)!==false;}catch{ok=false;}
  if(ok){savedRevision=version;status('saved');return true;}
  status('error');return false;
 };
 return {
  schedule(scene,metadata={}){
   if(disposed)return false;const checked=validateScene(scene);if(!checked.valid)return false;
   latest={scene:JSON.parse(JSON.stringify(checked.scene)),metadata:{...metadata}};revision++;
   const token=++generation;
   if(timer!==null)clearTimer(timer);timer=null;
   const handle=setTimer(()=>{if(token!==generation||disposed)return;generation++;timer=null;persist();},delay);
   if(token===generation&&!disposed){timer=handle;status('pending');}return true;
  },
  flush(){if(disposed)return false;generation++;if(timer!==null){clearTimer(timer);timer=null;}return persist();},
  cancel(){generation++;if(timer!==null)clearTimer(timer);timer=null;latest=null;revision=savedRevision;status('cancelled');},
  dispose({flushPending=false}={}){if(disposed)return false;generation++;if(flushPending)this.flush();else if(timer!==null)clearTimer(timer);timer=null;disposed=true;status('disposed');return true;},
  getState(){return {revision,savedRevision,dirty:revision!==savedRevision,pending:timer!==null,disposed};}
 };
}
