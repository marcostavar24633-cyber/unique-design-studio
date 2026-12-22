import { generate } from '../src/engine/index.js';
import { normalizeProject } from '../src/engine/project.js';
import { primarySourceKey, primaryDesignBrief } from '../src/engine/primary-ai-output.js';
import { full } from './helpers.mjs';

// Controlled assets served by the lab server. No user data, CDN or provider calls.
export function longProject(origin='https://example.test'){
 return {...full,id:'performance-long',architecture:'immersive',brand:'Atelier',
   cta:'Связаться',ctaUrl:'#contact',images:{hero:origin+'/photo.svg',heroAlt:'Архитектурная фотография'},
   services:Array.from({length:25},(_,i)=>['Работа '+i,'Описание сложного проекта '.repeat(7),i+' ₽']),
   gallery:Array.from({length:16},(_,i)=>({src:origin+'/photo.svg?i='+i,caption:'Работа '+i,alt:'Работа '+i}))};
}
export function aiFixture(origin='https://example.test'){
 const raw={brand:'ORBIT',niche:'Architecture',title:'Architecture atelier',description:'Original interiors',cta:'Contact',ctaUrl:'#ai-details',images:{hero:origin+'/photo.svg',heroAlt:'Архитектурная фотография'}};
 const project=normalizeProject(raw),brief=primaryDesignBrief(project,{complete:true,version:2});
 const composition={pageStyle:{maxWidth:960,gutter:20,mobileGutter:12,background:'#192423',foreground:'#ffffff'},sections:[{id:'opening',purpose:'Offer',elements:brief.requiredKeys.filter(key=>key!=='description').map((key,i)=>({role:key==='title'?'heading':key==='cta'?'action':key==='hero'?'image':'text',contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1}))},{id:'details',purpose:'Details',elements:[{role:'text',contentKey:'description',column:1,span:12,row:1,mobileOrder:1}]}]};
 const result=generate({...raw,aiPrimaryDraft:{version:2,projectId:project.id,sourceKey:primarySourceKey(project,2),composition}});
 if(result.primary.status!=='ready')throw Error('AI performance fixture did not produce the primary composition');
 return result.html;
}
