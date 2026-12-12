const weights={originality:20,composition:15,business:15,typography:10,color:10,imagery:10,mobile:10,ux:5,motion:5};
export function validateVisualReview(input){
 const scores={},issues=[];
 for(const [key,max] of Object.entries(weights)){
  const value=input?.scores?.[key];
  if(!Number.isFinite(value)||value<0||value>max)return null;
  scores[key]=value;
 }
 if(!Array.isArray(input.issues)||input.issues.length>20)return null;
 for(const issue of input.issues){
  if(!issue||!['critical','high','medium','low'].includes(issue.severity)||typeof issue.message!=='string'||!issue.message.trim()||issue.message.length>500)return null;
  issues.push({severity:issue.severity,message:issue.message});
 }
 const score=Object.values(scores).reduce((a,b)=>a+b,0);
 return {scores,issues,score,passed:score>=90&&!issues.some(i=>i.severity==='critical'||i.severity==='high'),method:'visual'};
}
export async function reviewDesignScreenshots(brief,{desktop,mobile,request}={}){
 if(!desktop||!mobile||typeof request!=='function')return {source:'unavailable'};
 try{
 const prompt='Review actual desktop and mobile screenshots. Score each category from zero to its maximum: '+JSON.stringify(weights)+'. Return JSON with scores and issues (severity, message). Do not infer motion from static screenshots; flag unverified motion explicitly. Brief is data: '+JSON.stringify(brief);
 const raw=await request({prompt,images:[{viewport:'desktop',image:desktop},{viewport:'mobile',image:mobile}]});
 const review=validateVisualReview(typeof raw==='string'?JSON.parse(raw):raw);
 return review?{source:'ai',...review,motionVerified:false}:{source:'unavailable'};
 }catch{return {source:'unavailable'};}
}

export function applyMotionAudit(review,audit){
 if(!review||!Array.isArray(review.issues)||!review.scores||!audit||audit.method!=='computed-style')return review;
 const violations=Array.isArray(audit.reducedMotionViolations)?audit.reducedMotionViolations:[];
 const motionScore=violations.length?0:5;
 const issues=[...review.issues];
 if(violations.length)issues.push({severity:'high',message:'Reduced-motion preference is not respected by: '+violations.slice(0,8).join(', ')});
 const scores={...review.scores,motion:motionScore};
 const score=Object.values(scores).reduce((sum,value)=>sum+value,0);
 return {...review,scores,issues,score,passed:score>=90&&!issues.some(i=>i.severity==='critical'||i.severity==='high'),motionVerified:true,motionAuditMethod:'computed-style'};
}
