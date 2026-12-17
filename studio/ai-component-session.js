import {requestComponentVariants} from '../src/engine/ai-component-request.js';

export function createComponentSession({getDraft, applyDraft, request}) {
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
      session.variants=result.variants;
      return result;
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
