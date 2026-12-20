import {requestComponentVariants} from '../src/engine/ai-component-request.js';

export function createComponentSession({getDraft, applyDraft, request, review}) {
  let active=null;
  function cancel(){active?.controller.abort();active=null;}
  return {
    cancel,
    async generate(sectionId,elementIndex,intent){
      cancel();
      const draft=getDraft();
      const session={draft,controller:new AbortController(),variants:[]};
      active=session;
      const result=await requestComponentVariants(draft?.composition,{sectionId,elementIndex,intent,request,signal:session.controller.signal});
      if(active!==session || getDraft()!==draft){
        if(active===session)cancel();
        return {source:'unavailable',variants:[],reason:'stale-draft'};
      }
      let variants=result.variants;
      if(typeof review==='function' && variants.length){
        try {
          variants=await review(draft,variants,{signal:session.controller.signal});
        } catch {
          variants=[];
        }
        if(active!==session || getDraft()!==draft){
          if(active===session)cancel();
          return {source:'unavailable',variants:[],reason:'stale-draft'};
        }
        if(!Array.isArray(variants)||!variants.length)return {source:'unavailable',variants:[],reason:'quality-rejected'};
      }
      session.variants=variants;
      return {...result,variants};
    },
    apply(index){
      const session=active;
      if(!session || getDraft()!==session.draft){cancel();return false;}
      if(!Number.isInteger(index)||!session.variants[index])return false;
      const next={...session.draft,composition:session.variants[index]};
      cancel();
      applyDraft(next);
      return true;
    }
  };
}
