import {generateAiPreview} from '../src/engine/index.js';
import {normalizeProject} from '../src/engine/project.js';
import {primaryDesignDocument,primarySourceKey} from '../src/engine/primary-ai-output.js';
export {primaryDesignDocument};
// One bounded server-side pipeline, not one request per asset from the browser.
// This is a per-run design budget, not the daily Neuron or photo budget.
export const MAXIMUM_DESIGN_OPTIONS=Object.freeze({pipeline:true,svg:true,motion:true,scene:true,compare:true,refine:true,maxCalls:16});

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
  const snapshot={version:1,projectId:project.id,language:project.lang,sourceKey:primarySourceKey(project),composition:preview.composition,content:preview.content,assets:preview.assets};
  const document=primaryDesignDocument(snapshot,project.id,project);
  if(!document)return {status:'unavailable',preview};
  const {reviewPrimaryLayout}=await import('./primary-layout-quality.js');
  const checked=await reviewPrimaryLayout(snapshot,document,{signal,isCurrent,validate:c=>primaryDesignDocument(c,project.id,project)});
  if(signal?.aborted)return {status:'cancelled',preview};
  if(!isCurrent())return {status:'stale',preview};
  return {status:'ready',...checked,preview};
}
