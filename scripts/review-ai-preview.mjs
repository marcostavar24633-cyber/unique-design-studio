import {captureAiPreview} from './capture-ai-preview.mjs';
import {applyMotionAudit,reviewDesignScreenshots} from '../src/engine/ai-visual-critic.js';
export async function reviewAiPreview(rendered,brief,{request,capture=captureAiPreview,motionAudit,signal,sectionId}={}){
 if(typeof request!=='function'||signal?.aborted)return {source:'unavailable'};
 try{
  const screenshots=await capture(rendered,{sectionId});
  if(sectionId!==undefined&&screenshots.sectionId!==sectionId)throw new Error('Wrong preview section');
  if(signal?.aborted)return {source:'unavailable'};
  const viewports = [screenshots.desktop, screenshots.mobile].map(png => {
   if(!Buffer.isBuffer(png)||png.length<33||png.length>5*1024*1024||
      png.toString('hex',0,16)!=='89504e470d0a1a0a0000000d49484452')throw new Error('Invalid PNG header');
   const width=png.readUInt32BE(16),height=png.readUInt32BE(20);
   if(!width||!height)throw new Error('Invalid viewport');
   return [width,height];
  });
  const audit = motionAudit ? await motionAudit(rendered) : null;
  if(signal?.aborted)return {source:'unavailable'};
  const encode=buffer=>'data:image/png;base64,'+buffer.toString('base64');
  const result=await reviewDesignScreenshots(sectionId?{brief,reviewSection:sectionId,scope:"Only the visible section, not the whole page"}:brief,{desktop:encode(screenshots.desktop),mobile:encode(screenshots.mobile),request:async payload=>{
   if(signal?.aborted)throw new Error('Cancelled');
   return request(payload,{signal});
  }});
  if(signal?.aborted)return {source:'unavailable'};
  const review = result.source==='ai' && audit ? applyMotionAudit(result,audit) : result;
  return {...review,viewports,limitations:[...(screenshots.limitations??[]),...(audit?.limitations??[])],publicationApproved:false};
 }catch{return {source:'unavailable'};}
}
