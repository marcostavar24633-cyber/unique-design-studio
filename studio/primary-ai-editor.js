import {normalizeProject,exportProject} from '../src/engine/project.js';
import {primaryDesignBrief,primarySourceKey,resolvePrimaryDesign} from '../src/engine/primary-ai-output.js';
import {safeUrl} from '../src/engine/util.js';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);

// Only the active, validated main composition can be opened as an editable project.
export function readPrimaryEditor(raw){
  const project=normalizeProject(raw);
  if(resolvePrimaryDesign(project).status!=='ready')return null;
  const snapshot=raw.aiPrimaryDraft;
  return {projectId:project.id,composition:snapshot.composition,content:primaryDesignBrief(project,{complete:true,version:snapshot.version}).content,assets:snapshot.assets};
}

// Translate editable content back to authoritative project fields. Never persist
// duplicate image binaries, provider markup or an independent conflicting text copy.
export function preparePrimaryEdit(raw,expectedSnapshot,draft){
  const project=normalizeProject(raw);
  if(!expectedSnapshot||raw.aiPrimaryDraft!==expectedSnapshot||project.id!==draft?.projectId||
      expectedSnapshot.sourceKey!==primarySourceKey(project,expectedSnapshot.version))throw Error('Проект изменился. Откройте актуальную AI-композицию.');
  const current=primaryDesignBrief(project,{complete:true,version:expectedSnapshot.version}).content;
  if(!draft.content||!same(Object.keys(current).sort(),Object.keys(draft.content).sort()))throw Error('Нельзя удалить содержание основного проекта из AI-редактора.');
  const next={...raw};
  const rows={};
  const canonical=()=>exportProject(project);
  const setRow=(group,index,column,value)=>{
    if(!rows[group])rows[group]=canonical()[group].map(row=>[...row]);
    if(!rows[group][index])throw Error('Элемент проекта не найден.');
    rows[group][index][column]=value;
  };
  const requireText=(value,allowEmpty=false)=>{
    if(typeof value!=='string'||value.length>12000||(!allowEmpty&&!value.trim()))throw Error('Некорректный текст.');
    return value;
  };
  for(const [key,value] of Object.entries(draft.content)){
    const old=current[key];
    if(same(old,value))continue;
    if(['title','description','about'].includes(key)){
      next[key==='about'?'aboutText':key]=requireText(value);
    }else if(key==='cta'){
      if(!value||!safeUrl(value.href))throw Error('Некорректный адрес кнопки.');
      next.cta=requireText(value.label);next.ctaUrl=value.href;
    }else if(key==='hero'){
      if(value?.src!==old.src||value?.mobileSrc!==old.mobileSrc)throw Error('Изображения меняются в основном редакторе.');
      next.images={...raw.images,heroAlt:requireText(value.alt,true)};
    }else if(/^gallery\.\d+\.(image|caption)$/.test(key)){
      const [,index,field]=key.split('.');
      if(!next.gallery||next.gallery===raw.gallery)next.gallery=canonical().gallery.map(item=>({...item}));
      const item=next.gallery[Number(index)];
      if(!item)throw Error('Фото галереи не найдено.');
      if(field==='image'){
        if(value?.src!==old.src)throw Error('Изображения меняются в основном редакторе.');
        item.alt=requireText(value.alt,true);
      }else{
        // Preserve the existing effective alt when it was derived from the caption.
        if(!item.alt&&draft.content['gallery.'+index+'.image']?.alt)item.alt=draft.content['gallery.'+index+'.image'].alt;
        item.caption=requireText(value);
      }
    }else{
      const match=/^(services|advantages|process|faqs)\.(\d+)\.(title|text|price|image)$/.exec(key);
      if(!match)throw Error('Поле не поддерживается.');
      const [,group,index,field]=match;
      if(field==='image'){
        if(value?.src!==old.src)throw Error('Изображения меняются в основном редакторе.');
        setRow(group,Number(index),4,requireText(value.alt,true));
      }else setRow(group,Number(index),{title:0,text:1,price:2}[field],requireText(value));
    }
  }
  // Existing title-derived image descriptions must not change accidentally.
  for(const [group,list] of Object.entries(rows)){
    list.forEach((row,index)=>{
      const key=group+'.'+index+'.image';
      if(draft.content[key]&&!row[4]&&draft.content[key].alt)row[4]=draft.content[key].alt;
    });
    next[group]=list;
  }
  const normalized=normalizeProject(next);
  const updated=primaryDesignBrief(normalized,{complete:true,version:expectedSnapshot.version}).content;
  for(const key of Object.keys(current))if(!same(updated[key],draft.content[key]))throw Error('Правка несовместима с форматом проекта.');
  const {content,...retained}=expectedSnapshot;
  next.aiPrimaryDraft={...retained,sourceKey:primarySourceKey(normalized,expectedSnapshot.version),composition:draft.composition,assets:draft.assets};
  if(resolvePrimaryDesign(normalizeProject(next)).status!=='ready')throw Error('Правка не прошла проверку AI-композиции.');
  return next;
}
