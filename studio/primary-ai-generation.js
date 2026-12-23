import {generateAiPreview} from '../src/engine/index.js';
import {MAXIMUM_DESIGN_CALLS,MAXIMUM_QUALITY_PROFILE} from '../src/engine/ai-maximum-profile.js';
import {normalizeProject} from '../src/engine/project.js';
import {primaryDesignDocument,primarySourceKey} from '../src/engine/primary-ai-output.js';
export {primaryDesignDocument};
// One bounded server-side pipeline, not one request per asset from the browser.
// This is a per-run design budget, not the daily Neuron or photo budget.
export const MAXIMUM_DESIGN_OPTIONS=Object.freeze({pipeline:true,svg:true,motion:true,scene:true,compare:true,refine:true,maxCalls:MAXIMUM_DESIGN_CALLS,qualityProfile:MAXIMUM_QUALITY_PROFILE});

// Capture the exact project once. The caller must additionally check the
// current editor revision before committing, since edits can happen in flight.
export async function generatePrimaryComposition(raw,{endpoint,signal,isCurrent=()=>true,fetch}={}){
  if(!endpoint)return {status:'offline'};
  if(signal?.aborted)return {status:'cancelled'};
  const input=structuredClone(raw);
  const project=normalizeProject(input);
  if(!isCurrent())return {status:'stale'};
  let preview;
  try{preview=await generateAiPreview(input,{...MAXIMUM_DESIGN_OPTIONS,primary:true,endpoint,signal,fetch});}
  catch{return {status:signal?.aborted?'cancelled':'unavailable'};}
  if(signal?.aborted)return {status:'cancelled',preview};
  if(!isCurrent())return {status:'stale',preview};
  if(preview.source!=='ai'||preview.project?.id!==project.id)return {status:'unavailable',preview};
  const snapshot={version:2,projectId:project.id,language:project.lang,sourceKey:primarySourceKey(project,2),composition:preview.composition,content:preview.content,assets:preview.assets};
  const document=primaryDesignDocument(snapshot,project.id,project);
  if(!document)return {status:'unavailable',preview};
  const {reviewPrimaryLayout}=await import('./primary-layout-quality.js');
  const {inspectPrimaryLayout}=await import('./ai-layout-review.js');
  const inspect=typeof globalThis.document==='undefined'?null:inspectPrimaryLayout;
  const checked=await reviewPrimaryLayout(snapshot,document,{signal,isCurrent,inspect,validate:c=>primaryDesignDocument(c,project.id,project)});
  if(signal?.aborted)return {status:'cancelled',preview};
  if(!isCurrent())return {status:'stale',preview};
  return {status:'ready',...checked,preview};
}

// Report measured dispatches and known usage only: never infer token usage from the call cap.
export function summarizePrimaryBudget(preview){
 const {used,limit}=preview?.budget??{};
 if(!Number.isSafeInteger(used)||!Number.isSafeInteger(limit)||used<0||limit<used)return null;
 const entries=Array.isArray(preview.stageUsage)?preview.stageUsage.slice(0,used):[];
 const tokens=entries.map(e=>e?.usage?.totalTokens).filter(n=>Number.isSafeInteger(n)&&n>=0);
 const sum=tokens.reduce((a,b)=>a+b,0);
 return {used,limit,totalTokens:tokens.length&&Number.isSafeInteger(sum)?sum:null,complete:tokens.length===used};
}
