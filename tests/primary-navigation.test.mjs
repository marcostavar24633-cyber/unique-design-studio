import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeProject} from '../src/engine/project.js';
import {primaryDesignBrief,primarySourceKey,primaryDesignDocument} from '../src/engine/primary-ai-output.js';

function output(options={},version=1){
 const p=normalizeProject({lang:'ru',brand:'Сад',niche:'Дизайн',title:'Проектирование сада',description:'Цветущие сады',cta:'Обсудить & заказать',ctaUrl:'https://example.test/ask',...options});
 const elements=primaryDesignBrief(p,{complete:true,version}).requiredKeys.map((key,i)=>({
  role:key==='title'?'heading':key==='cta'?'action':key.endsWith('.image')?'image':'text',
  contentKey:key,column:1,span:12,row:i+1,mobileOrder:i+1
 }));
 const {html}=primaryDesignDocument({projectId:p.id,version,sourceKey:primarySourceKey(p,version),composition:{sections:[{id:'intro',purpose:'Начало',elements}]}},p.id,p);
 const menu=html.match(/<nav [^>]+>(.*?)<\/nav>/s)[1];
 for(const [,target] of menu.matchAll(/href="#([^"]+)"/g))assert.ok(html.includes('id="'+target+'"'),target);
 return menu;
}
const gallery=[{src:'https://example.test/photo.jpg',alt:'Сад'}],contacts={email:'studio@example.test'};
test('AI menu exposes existing supplementary destinations and the escaped full action',()=>{
 const menu=output({gallery,contacts});
 assert.match(menu,/href="#gallery">Галерея/);
 assert.match(menu,/href="#contact">Контакты/);
 assert.match(menu,/href="https:\/\/example.test\/ask">Обсудить &amp; заказать/);
 assert.doesNotMatch(output(),/href="#(?:gallery|contact)"/);
 assert.doesNotMatch(output({gallery},2),/href="#gallery"/);
});
test('AI menu keeps each existing anchor once, with localized fallback labels',()=>{
 const menu=output({lang:'en',gallery,contacts,ctaUrl:'#contact'});
 assert.equal(menu.match(/href="#contact"/g)?.length,1);
 assert.match(menu,/href="#gallery">Gallery/);
 assert.match(output({lang:'en',contacts}),/href="#contact">Contact/);
 assert.doesNotMatch(output({ctaUrl:'#missing'}),/#missing/);
});
