import {captureAiPreview} from './capture-ai-preview.mjs';
import {reviewDesignScreenshots} from '../src/engine/ai-visual-critic.js';
export async function reviewAiPreview(rendered,brief,{request,capture=captureAiPreview,signal}={}){
 if(typeof request!=='function'||signal?.aborted)return {source:'unavailable'};
 try{
  const screenshots=await capture(rendered);
  if(signal?.aborted)return {source:'unavailable'};
  const encode=buffer=>{
   if(!Buffer.isBuffer(buffer)||!buffer.length||buffer.length>5*1024*1024)throw new Error('Invalid screenshot');
   return 'data:image/png;base64,'+buffer.toString('base64');
  };
  const result=await reviewDesignScreenshots(brief,{desktop:encode(screenshots.desktop),mobile:encode(screenshots.mobile),request:async payload=>{
   if(signal?.aborted)throw new Error('Cancelled');
   return request(payload,{signal});
  }});
  if(signal?.aborted)return {source:'unavailable'};
  return {...result,limitations:screenshots.limitations??[],publicationApproved:false};
 }catch{return {source:'unavailable'};}
}
