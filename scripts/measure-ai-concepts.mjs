import {rankAiDesigns} from '../src/engine/ai-design-ranking.js';

// A caller supplies the adapter and a shared dispatch budget. No credentials,
// prompts, provider responses or customer text belong in the measurement.
export async function measureConcepts(brief,{request,count=2,maxCalls,signal}={}){
 if(typeof request!=='function'||!Number.isInteger(maxCalls)||maxCalls<1||maxCalls>45||
    !Number.isInteger(count)||count<1||count>10)throw new TypeError('Invalid concept measurement budget');
 const stages={};
 let calls=0,blocked=false;
 const start=performance.now();
 const result=await rankAiDesigns(brief,{count,signal,request:async(prompt,options)=>{
  if(signal?.aborted)throw new Error('Cancelled');
  if(calls>=maxCalls){blocked=true;throw new Error('Measurement budget exhausted');}
  calls++;
  stages[options.stage]=(stages[options.stage]??0)+1;
  return request(prompt,options);
 }});
 const duplicates=result.failures.filter(f=>f.stage==='duplicate-layout').length;
 const valid=result.candidates.length+duplicates;
 return {
  requested:count,maxCalls,calls,stages,blocked,cancelled:Boolean(signal?.aborted),
  unique:result.candidates.length,duplicates,duplicateRate:valid?duplicates/valid:null,
  failed:result.failures.length-duplicates,elapsedMs:Math.round((performance.now()-start)*100)/100
 };
}
