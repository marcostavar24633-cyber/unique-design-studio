import {generateAiPreview} from '../src/engine/index.js';
import {normalizeProject} from '../src/engine/project.js';
import {reviewAiComposition} from '../src/engine/ai-composition-review.js';
import {validateAiComposition} from '../src/engine/ai-composition.js';
import {appendTransitionPlayer} from '../src/engine/ai-transition-player.js';
import {esc} from '../src/engine/util.js';
import {renderDraft} from './ai-layout-review.js';

// One bounded server-side pipeline, not one request per asset from the browser.
// This is a per-run design budget, not the daily Neuron or photo budget.
export const MAXIMUM_DESIGN_OPTIONS=Object.freeze({pipeline:true,svg:true,motion:true,scene:true,compare:true,refine:true,maxCalls:16});

function requiredKeys(content){
  return Object.keys(content).filter(k=>['title','description','cta'].includes(k)||k.startsWith('services.')&&!k.endsWith('.image'));
}

// Do not persist provider HTML, CSS or scripts. Rebuild only from the same
// validated composition and asset renderers used by the experimental editor.
export function primaryDesignDocument(snapshot, projectId){
  if(snapshot?.version!==1||snapshot.projectId!==projectId||!snapshot.content||typeof snapshot.content!=='object'||Array.isArray(snapshot.content))return null;
  try{
    const checked=validateAiComposition(snapshot.composition);
    if(!checked.valid)return null;
    const review=reviewAiComposition(checked.composition,{content:snapshot.content,requiredKeys:requiredKeys(snapshot.content)});
    if(review.issues.some(i=>i.severity==='critical'||i.severity==='high'))return null;
    const rendered=renderDraft({...snapshot,composition:checked.composition},{interactive:true});
    const body=appendTransitionPlayer(rendered.html);
    const html='<!doctype html><html lang="'+esc(snapshot.language||'ru')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(snapshot.content.title||'Индивидуальный сайт')+'</title><meta name="description" content="'+esc(snapshot.content.description||'')+'"><style>body{margin:0}'+rendered.css+'</style></head><body>'+body+'</body></html>';
    return {html,review,warnings:rendered.warnings||[]};
  }catch{return null;}
}

// Capture the exact project once. The caller must additionally check the
// current editor revision before committing, since edits can happen in flight.
export async function generatePrimaryComposition(raw,{endpoint,signal,isCurrent=()=>true,fetch}={}){
  if(!endpoint)return {status:'offline'};
  if(signal?.aborted)return {status:'cancelled'};
  const input=structuredClone(raw);
  const project=normalizeProject(input);
  if(!isCurrent())return {status:'stale'};
  let preview;
  try{preview=await generateAiPreview(input,{...MAXIMUM_DESIGN_OPTIONS,endpoint,signal,fetch});}
  catch{return {status:signal?.aborted?'cancelled':'unavailable'};}
  if(signal?.aborted)return {status:'cancelled',preview};
  if(!isCurrent())return {status:'stale',preview};
  if(preview.source!=='ai'||preview.project?.id!==project.id)return {status:'unavailable',preview};
  const snapshot={version:1,projectId:project.id,language:project.lang,composition:preview.composition,content:preview.content,assets:preview.assets};
  const document=primaryDesignDocument(snapshot,project.id);
  if(!document)return {status:'unavailable',preview};
  return {status:'ready',snapshot,document,preview};
}
