import {reviewDesignScreenshots,visualReviewSchema} from '../src/engine/ai-visual-critic.js';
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
 let failure='provider';
 const review=await reviewDesignScreenshots({scope:'Visible excerpt of a page or an individual section, desktop then mobile. Judge only what is shown. Do not penalize content outside the excerpt. Give actionable feedback in Russian.'},{
  desktop:body.desktop,mobile:body.mobile,
  request:async({prompt,images})=>{
   const content=[{type:'text',text:prompt+' Return only {"scores":{"originality":0,"composition":0,"business":0,"typography":0,"color":0,"imagery":0,"mobile":0,"ux":0,"motion":0},"issues":[{"severity":"high","message":"Мелкий текст"}]}. Replace sample scores with actual integer points, not percentages. Keep motion at zero. Use 0 to 5 short issues in Russian.'},
    ...images.map(({image})=>({type:'image_url',image_url:{url:image}}))];
   const response=await env.AI.run(model,{
    messages:[{role:'user',content}],temperature:0,max_tokens:1200,...NO_THINKING,
    response_format:{type:'json_schema',json_schema:{name:'visual_review',strict:true,schema:visualReviewSchema()}}
   });
   failure=response?.choices?.[0]?.finish_reason==='length'?'truncated':'json';
   const output=parse(modelOutput(response));
   failure='contract';
   return output;
  }
 });
 return review.source==='ai'?{status:200,review}:{status:502,failure};
}
