import {reviewAiComposition} from './ai-composition-review.js';
import {validateAiComposition} from './ai-composition.js';
import {appendTransitionPlayer} from './ai-transition-player.js';
import {renderAiComposition} from './ai-composition-render.js';
import {renderEnrichment} from './ai-enrichment-render.js';
import {esc,hash,safeUrl} from './util.js';

// Keep the v1 source key byte-for-byte compatible with exported projects.
export const PRIMARY_GALLERY_LIMIT=8;
export function primaryDesignBrief(project,{complete=false,version=1}={}){

  const content = Object.fromEntries(Object.entries({title:project.title,description:project.description,about:project.aboutText}).filter(([,v])=>typeof v==='string' && v.trim()));
  if (project.images?.hero) content.hero = {src:project.images.hero,alt:project.images.heroAlt || ''};
  if (project.ctaUrl && project.cta) content.cta = {href:project.ctaUrl,label:project.cta};
  for (const group of ['services','advantages','process','faqs']) {
    const items = project[group];
    if (!Array.isArray(items)) continue;
    items.slice(0,12).forEach((item,i)=>{
      const key=group+'.'+i;
      if (item.title) content[key+'.title']=item.title;
      if (item.text) content[key+'.text']=item.text;
      if (item.price) content[key+'.price']=item.price;
      if (item.image) content[key+'.image']={src:item.image,alt:item.alt || item.title || ''};
    });
  }
  if(version===2){
    for(const [index,item] of (project.gallery||[]).slice(0,PRIMARY_GALLERY_LIMIT).entries()){
      if(!safeUrl(item.src,{image:true}))continue;
      content['gallery.'+index+'.image']={src:item.src,alt:item.alt||item.caption||''};
      if(item.caption)content['gallery.'+index+'.caption']=item.caption;
    }
  }
  const brief = {brand:project.brand,niche:project.niche,audience:project.targetAudience,
    goal:project.primaryGoal,offer:project.mainOffer,tier:project.tier,character:project.brandCharacter,
    visualDirection:project.visualDirection,language:project.lang,content,requiredKeys:Object.keys(content).filter(k=>['title','description','cta'].includes(k)||k.startsWith('services.')&&!k.endsWith('.image'))};
  if(complete)brief.requiredKeys=Object.keys(content);
  return brief;
}
export function primarySourceKey(project,version=1){
  const serialized=JSON.stringify([primaryDesignBrief(project,{complete:true,version}),project.contacts,project.gallery,project.formAction,project.commerce,project.passthrough?.sitePages]);
  return serialized.length+':'+hash(serialized).toString(16);
}

function requiredKeys(content){
  return Object.keys(content).filter(k=>['title','description','cta'].includes(k)||k.startsWith('services.')&&!k.endsWith('.image'));
}

// Do not persist provider HTML, CSS or scripts. Rebuild only from the same
// validated composition and asset renderers used by the experimental editor.
export function primaryDesignDocument(snapshot, projectId, project){
  if(![1,2].includes(snapshot?.version)||snapshot.projectId!==projectId||(!project&&(!snapshot.content||typeof snapshot.content!=='object'||Array.isArray(snapshot.content))))return null;
  if(project && snapshot.sourceKey!==primarySourceKey(project,snapshot.version))return null;
  try{
    const checked=validateAiComposition(snapshot.composition);
    if(!checked.valid)return null;
    const brief=project?primaryDesignBrief(project,{complete:true,version:snapshot.version}):null;
    const content=brief?brief.content:snapshot.content;
    const review=reviewAiComposition(checked.composition,{content,requiredKeys:brief?brief.requiredKeys:snapshot.version===2?Object.keys(content):requiredKeys(content)});
    if(review.issues.some(i=>i.severity==='critical'||i.severity==='high'))return null;
    const base=renderAiComposition(checked.composition,content);
    const rendered=snapshot.assets?renderEnrichment(base,checked.composition,snapshot.assets,{interactive:true}):base;
    const ru=(project?.lang||snapshot.language||'ru')==='ru';
    const sections=checked.composition.sections;
    const links=[];
    for(const [key,prefix] of [['phone','tel:'],['email','mailto:'],['telegram',''],['max','']]){
      const value=project?.contacts?.[key];
      const url=value&&safeUrl(prefix+value);
      if(url)links.push('<a href="'+esc(url)+'">'+esc(value)+'</a>');
    }
    const contact=links.length?'<footer class="uds-primary-contact" id="contact"><div id="contacts"><h2>'+(ru?'Контакты':'Contact')+'</h2>'+links.join('')+'</div></footer>':'';
    const gallery=(project?.gallery||[]).slice(snapshot.version===2?PRIMARY_GALLERY_LIMIT:0).filter(item=>safeUrl(item.src,{image:true})).map(item=>'<figure><img loading="lazy" src="'+esc(item.src)+'" alt="'+esc(item.alt||item.caption||'')+'">'+(item.caption?'<figcaption>'+esc(item.caption)+'</figcaption>':'')+'</figure>').join('');
    const galleryHtml=gallery?'<section class="uds-primary-gallery" id="gallery"><h2>'+(ru?'Галерея':'Gallery')+'</h2><div>'+gallery+'</div></section>':'';
    const destinations=new Map(sections.map(s=>['#ai-'+s.id,s.purpose]));
    if(galleryHtml)destinations.set('#gallery',ru?'Галерея':'Gallery');
    if(contact)destinations.set('#contact',ru?'Контакты':'Contact');
    // Keep the full label available even when the compact header truncates it.
    const href=safeUrl(content.cta?.href);
    if(href && (!href.startsWith('#') || destinations.has(href) || (contact && href==='#contacts') || href==='#uds-main')){
      destinations.set(href==='#contacts'?'#contact':href,content.cta.label);
    }
    const nav='<nav aria-label="'+(ru?'Разделы сайта':'Site sections')+'">'+
      Array.from(destinations,([url,label])=>'<a href="'+esc(url)+'">'+esc(label)+'</a>').join('')+'</nav>';
    let markup=rendered.html.replace('<main class="ai-composition">','<main class="ai-composition" id="uds-main">');
    if(content.cta?.href)markup=markup.replace('<a href="'+esc(content.cta.href)+'">','<a data-cta="primary" href="'+esc(content.cta.href)+'">');
    markup=markup.replace('</main>',galleryHtml+'</main>');
    const action=href?'<a class="uds-nav-cta" href="'+esc(href)+'"><span>'+esc(content.cta.label)+'</span></a>':'';
    const closeMenu='<script>document.querySelectorAll(".uds-ai-menu").forEach(m=>{m.addEventListener("click",e=>{if(e.target.closest("a"))m.open=false});m.addEventListener("keydown",e=>{if(e.key==="Escape"){m.open=false;m.querySelector("summary").focus()}})})</script>';
    const body=appendTransitionPlayer('<header class="uds-primary-nav"><a class="skip" href="#uds-main">'+(ru?'К содержимому':'Skip to content')+'</a><a class="uds-nav-brand" href="#uds-main"><span>'+esc(content.title||'')+'</span></a>'+action+'<details class="uds-ai-menu"><summary aria-label="'+(ru?'Меню':'Menu')+'"><i aria-hidden="true"></i></summary>'+nav+'</details></header>'+markup+contact+closeMenu);
    const shellCss='.uds-primary-nav,.uds-primary-contact{padding:1rem clamp(16px,4vw,64px);background:#121212;color:#fff}.uds-primary-nav a,.uds-primary-contact a{color:inherit;display:inline-flex;align-items:center;min-height:44px;margin-right:1rem;overflow-wrap:anywhere}.uds-primary-nav nav{display:flex;flex-wrap:wrap}.uds-primary-nav .skip:not(:focus){position:absolute;clip-path:inset(50%)}.uds-primary-gallery{padding:clamp(16px,4vw,48px)}.uds-primary-gallery>div{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:16px}.uds-primary-gallery figure{margin:0}.uds-primary-gallery img{width:100%;height:auto}';
    const headerCss=`
body>.uds-primary-nav .skip{position:absolute;left:1rem;top:1rem;z-index:2;background:#121212;color:white}
body>.uds-primary-nav .uds-nav-brand{display:flex;align-items:center}
body>.uds-primary-nav .uds-nav-cta{box-sizing:border-box;min-width:0}
.uds-nav-cta span,.uds-nav-brand span{display:block;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uds-ai-menu summary i,.uds-ai-menu summary i::after{display:block;height:2px;width:22px;border-radius:4px;background:currentColor;transform:translateY(-3px)}
.uds-ai-menu summary i::after{content:"";width:15px;transform:translate(7px,6px)}
.uds-ai-menu[open] summary i{transform:rotate(45deg)}
.uds-ai-menu[open] summary i::after{width:22px;transform:rotate(90deg)}
body>.uds-primary-nav nav a{min-width:0;padding:0 12px;border-radius:14px;text-decoration:none;background:#ffffff0b;box-shadow:inset 0 1px #ffffff20,0 3px #0003}
@media(prefers-reduced-motion:no-preference){
 .uds-ai-menu summary i,.uds-ai-menu summary i::after{transition:transform .22s ease,width .22s ease}
 .uds-ai-menu nav a{transition:transform .22s ease,background .22s ease}
 .uds-ai-menu nav a:is(:hover,:focus-visible){transform:perspective(500px) translateZ(8px);background:#ffffff1a}
}`;
    const html='<!doctype html><html lang="'+esc(project?.lang||snapshot.language||'ru')+'"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(content.title||'Индивидуальный сайт')+'</title><meta name="description" content="'+esc(content.description||'')+'"><style>body{margin:0}'+rendered.css+shellCss+headerCss+'</style></head><body>'+body+'</body></html>';
    return {html,review,warnings:rendered.warnings||[]};
  }catch{return null;}
}


export function resolvePrimaryDesign(project){
  const snapshot=project.passthrough?.aiPrimaryDraft;
  if(!snapshot)return {status:'none'};
  if(snapshot.sourceKey!==primarySourceKey(project,snapshot.version))return {status:'stale'};
  if(project.commerce===true||project.formAction||project.passthrough?.sitePages)return {status:'unsupported'};
  const document=primaryDesignDocument(snapshot,project.id,project);
  return document?{status:'ready',...document}:{status:'invalid'};
}
