// Local, bounded diagnostics. Never store model output, prompts, project content or credentials.
export const GENERATION_DIAGNOSTICS_KEY = 'uds:generation-diagnostics:v1';
const stages=new Set(['brief','content','photos','design','creative','ux','ui','ranking','svg','scene','motion','refine','layout','save','complete','transport','client-validation','rendering','cancelled','local','unknown']);
const kinds=new Set(['stage-response','response-unavailable','invalid-json','invalid-layout','content-mismatch','architecture-mismatch','structural-review','spatial-intent-missing','cancelled','transport','http-error','save-error','client-validation']);
const codes=new Set(['call_budget_exhausted','cancelled','ai_pipeline_failed']);
const details=new Set(['creative-concept','creative-audience','creative-visualLanguage','creative-typography','creative-colorStrategy','creative-imagery','creative-motion','creative-goals','ux-sections','ux-section-id','ux-rationale','ux-content-keys','ux-required-content','ux-unknown-content','ux-navigation','section-limit','section-metadata','section-style','element-placement','element-object','element-role','element-content-key','element-geometry','element-style','grid-conflict','contour-limit']);
const statuses=new Set(['running','ready','failed','cancelled','stale','offline','partial']);
const saves=new Set(['saved','backup','pending','failed','unknown']);
const events=new Set(['started','stage','retry','server-call','error','saved','finished']);
const stageLabels=Object.freeze({brief:'Бриф',content:'Тексты и структура',photos:'Изображения',design:'Индивидуальный дизайн',creative:'Creative Director',ux:'UX-архитектура',ui:'UI-макет',ranking:'Сравнение',svg:'SVG',scene:'3D',motion:'Анимация',refine:'Коррекция',layout:'Локальная проверка',save:'Сохранение',complete:'Завершение',transport:'Сеть',cancelled:'Остановка',local:'Локальная сборка',unknown:'Неизвестный этап'});
export const generationStageLabel=stage=>stageLabels[safeStage(stage)];
const MAX_RUNS=20,MAX_EVENTS=64;
const safeStage=value=>stages.has(value)?value:'unknown';
const safeInt=(value,maximum=1e9)=>Number.isSafeInteger(value)&&value>=0&&value<=maximum?value:null;
const cleanDetails=input=>Array.isArray(input)?[...new Set(input.filter(value=>details.has(value)))].slice(0,12):[];
function cleanEvent(event){
 const type=events.has(event?.type)?event.type:'stage';
 const output={type,stage:safeStage(event?.stage),elapsedMs:safeInt(event?.elapsedMs,86_400_000)??0};
 if(kinds.has(event?.kind))output.kind=event.kind;
 if(codes.has(event?.code))output.code=event.code;
 if(event?.details)output.details=cleanDetails(event.details);
 for(const key of ['attempt','used','limit','tokens','httpStatus']){
  const value=safeInt(event?.[key],key==='httpStatus'?599:1e9);
  if(value!==null)output[key]=value;
 }
 if(saves.has(event?.save))output.save=event.save;
 return output;
}
function cleanRun(input){
 if(!input||typeof input!=='object')return null;
 const at=typeof input.at==='string'&&/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.at)?input.at:null;
 if(!at||!Number.isFinite(Date.parse(at)))return null;
 const status=statuses.has(input.status)?input.status:'partial';
 return {id:at,status,at,durationMs:safeInt(input.durationMs,86_400_000),save:saves.has(input.save)?input.save:'unknown',
  events:Array.isArray(input.events)?input.events.slice(0,MAX_EVENTS).map(cleanEvent):[]};
}
function load(storage){
 try{
  const raw=JSON.parse(storage?.getItem(GENERATION_DIAGNOSTICS_KEY)||'[]');
  return Array.isArray(raw)?raw.slice(0,MAX_RUNS).map(cleanRun).filter(Boolean).map(run=>{
   // A previous page's pending transaction cannot be confirmed after reload.
   if(run.status==='running')run.status='partial';
   if(run.save==='pending')run.save='unknown';
   return run;
  }):[];
 }catch{return [];}
}
// All server fields are allowlisted. Texts from providers, HTTP errors and project briefs are discarded.
export function serverDiagnosticEvents(preview){
 const budget=preview?.budget??{};
 const used=safeInt(budget.used,1000),limit=safeInt(budget.limit,1000);
 const rows=Array.isArray(preview?.stageUsage)?preview.stageUsage.slice(0,45):[];
 const counts=new Map();
 const eventsOut=rows.map(row=>{
  const stage=safeStage(row?.stage);
  const attempt=(counts.get(stage)||0)+1;counts.set(stage,attempt);
  return cleanEvent({type:'server-call',stage,attempt,
   tokens:row?.usage?.totalTokens,used,limit});
 });
 const rejected=cleanDetails(preview?.failureDetails);
 const failureStage=safeStage(preview?.failureStage);
 if(preview?.source==='unavailable'||preview?.failureStage||preview?.failureKind){
  eventsOut.push(cleanEvent({type:'error',stage:failureStage,kind:preview?.failureKind,code:preview?.failureCode,details:rejected,used,limit}));
 }
 return eventsOut;
}
export function createGenerationDiagnostics({storage,now=()=>Date.now()}={}){
 let records=load(storage);
 let active=null;
 let historySaved=true;
 const listeners=new Set();
 const emit=()=>{for(const listener of listeners)listener();};
 const persist=()=>{
  try{
   storage?.setItem(GENERATION_DIAGNOSTICS_KEY,JSON.stringify(records.slice(0,MAX_RUNS)));
   historySaved=Boolean(storage);
  }catch{historySaved=false;}
  emit();
 };
 const current=()=>active?{...active,events:active.events.slice(),durationMs:Math.max(0,now()-Date.parse(active.at))}:null;
 const history=()=>records.map(record=>({...record,events:record.events.slice()}));
 return {
  onChange(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
  start(){
   if(active)this.finish('partial','unknown');
   const at=new Date(now()).toISOString();
   active={id:at,at,status:'running',save:'unknown',durationMs:null,events:[{type:'started',stage:'brief',elapsedMs:0}]};
   records.unshift(active);records=records.slice(0,MAX_RUNS);persist();
   return active.id;
  },
  mark(type,stage,extra={}){
   if(!active)return;
   const evt=cleanEvent({...extra,type,stage,elapsedMs:Math.max(0,now()-Date.parse(active.at))});
   active.events.push(evt);
   if(active.events.length>MAX_EVENTS)active.events.splice(1,active.events.length-MAX_EVENTS);
   if(evt.save)active.save=evt.save;
   persist();
  },
  server(preview){
   if(!active)return;
   for(const event of serverDiagnosticEvents(preview))this.mark(event.type,event.stage,event);
  },
  finish(status='partial',save='unknown',result){
   if(!active)return;
   active.status=statuses.has(status)&&status!=='running'?status:'partial';
   active.save=saves.has(save)?save:'unknown';
   active.durationMs=Math.max(0,now()-Date.parse(active.at));
   active.events.push(cleanEvent({type:'finished',stage:'complete',elapsedMs:active.durationMs,save:active.save}));
   if(active.events.length>MAX_EVENTS)active.events.splice(1,active.events.length-MAX_EVENTS);
   const record=active;
   active=null;persist();
   if(record.save!=='pending'||!result)return;
   // Bind to the finished run, never the active project or the latest run.
   return Promise.resolve(result).catch(()=>'failed').then(outcome=>{
    if(!records.includes(record))return;
    record.save=['backup','failed'].includes(outcome)?outcome:'unknown';
    const failed=record.save==='failed';
    const type=failed?'error':record.save==='backup'?'saved':'stage';
    record.events.push(cleanEvent({type,stage:'save',save:record.save,
     kind:failed?'save-error':undefined,elapsedMs:Math.max(0,now()-Date.parse(record.at))}));
    if(record.events.length>MAX_EVENTS)record.events.splice(1,record.events.length-MAX_EVENTS);
    persist();
   });
  },
  current,history,
  get historySaved(){return historySaved;},
  safeReport(id){
   const record=records.find(item=>item.id===id);
   if(!record)return '';
   const run=cleanRun({...record,durationMs:record.durationMs??Math.max(0,now()-Date.parse(record.at))});
   return JSON.stringify({schema:1,startedAt:run.at,status:run.status,durationMs:run.durationMs,projectSave:run.save,
    events:run.events,historyStorage:historySaved?'available':'unavailable'},null,2);
  }
 };
}
const labels=stageLabels;
const fmtDuration=ms=>(Math.max(0,ms||0)/1000).toFixed(1)+' с';
export function renderGenerationDiagnostics(host,tracker){
 if(!host||!tracker)return;
 host.replaceChildren();
 const active=tracker.current(),history=tracker.history();
 if(!history.length){const p=document.createElement('p');p.textContent='Генераций ещё не было. История хранится только в этом браузере.';host.append(p);return;}
 const summary=document.createElement('p');
 summary.textContent=(active?'Текущая операция: '+labels[active.events.at(-1)?.stage||'unknown']+' · '+fmtDuration(active.durationMs):'Последняя генерация: '+history[0].status+' · '+fmtDuration(history[0].durationMs))+
  (tracker.historySaved?'':' · история не сохранена: хранилище недоступно');
 host.append(summary);
 for(const record of history.slice(0,10)){
  const section=document.createElement('details');section.open=record.id===(active?.id||history[0].id);
  const head=document.createElement('summary');
  head.textContent=new Date(record.at).toLocaleString('ru-RU')+' · '+record.status+' · '+fmtDuration(record.id===active?.id?active.durationMs:record.durationMs);
  section.append(head);
  const saving=document.createElement('p');saving.textContent='Сохранение проекта: '+(record.save==='saved'?'подтверждено':record.save==='backup'?'резервная копия':record.save==='pending'?'выполняется':record.save==='failed'?'ошибка':'не подтверждено');section.append(saving);
  const ol=document.createElement('ol');
  for(const entry of record.events){
   const li=document.createElement('li');
   const parts=[fmtDuration(entry.elapsedMs),labels[entry.stage],entry.type];
   if(entry.attempt>1)parts.push('попытка '+entry.attempt);
   if(entry.kind)parts.push('причина '+entry.kind);
   if(entry.code)parts.push('код '+entry.code);
   if(entry.details?.length)parts.push('отклонены поля '+entry.details.join(', '));
   if(entry.used!==undefined&&entry.limit!==undefined)parts.push('AI-вызовы '+entry.used+'/'+entry.limit);
   if(entry.tokens!==undefined)parts.push('токены '+entry.tokens);
   if(entry.httpStatus!==undefined)parts.push('HTTP '+entry.httpStatus);
   li.textContent=parts.join(' · ');ol.append(li);
  }
  section.append(ol);
  const button=document.createElement('button');button.type='button';button.dataset.generationReport=record.id;button.textContent='Копировать безопасный отчёт';section.append(button);
  host.append(section);
 }
 const note=document.createElement('small');note.textContent='Внутренние этапы Worker видны после его ответа. Их точная длительность недоступна без потоковой телеметрии. Дополнительных AI-запросов диагностика не выполняет.';host.append(note);
}
