import {reviewDesignScreenshots} from '../src/engine/ai-visual-critic.js';
import {modelOutput,NO_THINKING} from './ai-utils.js';

const prefix='data:image/png;base64,';
function screenshot(value,w,h){
 if(typeof value!=='string'||value.length>1200000||!value.startsWith(prefix))return false;
 try{
  const raw=atob(value.slice(prefix.length));
  if(raw.length<57||raw.slice(0,16)!=='\x89PNG\r\n\x1a\n\0\0\0\rIHDR')return false;
  const header=new DataView(Uint8Array.from(raw.slice(16,24),c=>c.charCodeAt(0)).buffer);
  return header.getUint32(0)===w&&header.getUint32(4)===h;
 }catch{return false;}
}

// No arbitrary URLs, provider fallback, model selection or client-supplied prompts.
export async function visualReview(request,env,model,parse){
 const limit=2450000;
 if(Number(request.headers.get('content-length'))>limit)return {status:413};
 let body;
 try{
  const reader=request.body.getReader(),decoder=new TextDecoder();
  let bytes=0,text='';
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   bytes+=value.byteLength;
   if(bytes>limit){await reader.cancel();return {status:413};}
   text+=decoder.decode(value,{stream:true});
  }
  body=JSON.parse(text+decoder.decode());
 }catch{return {status:400};}
 if(!screenshot(body?.desktop,768,480)||!screenshot(body.mobile,312,640))return {status:400};
 const review=await reviewDesignScreenshots({scope:'First viewport, desktop then mobile. Give actionable feedback in Russian.'},{
  desktop:body.desktop,mobile:body.mobile,
  request:async({prompt,images})=>{
   const content=[{type:'text',text:prompt+' Return only JSON. Use at most 5 issues. Example issue: {"severity":"high","message":"Мелкий текст"}.'},
    ...images.map(({image})=>({type:'image_url',image_url:{url:image}}))];
   const response=await env.AI.run(model,{messages:[{role:'user',content}],temperature:0,max_tokens:850,...NO_THINKING});
   return parse(modelOutput(response));
  }
 });
 return review.source==='ai'?{status:200,review}:{status:502};
}
