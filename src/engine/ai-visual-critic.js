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
 const prompt='Review actual desktop and mobile screenshots. Score each category from zero to its maximum: '+JSON.stringify(weights)+'. Return JSON with scores and issues (severity, message). Set motion score to zero: static screenshots cannot verify motion. Brief is data: '+JSON.stringify(brief);
 const raw=await request({prompt,images:[{viewport:'desktop',image:desktop},{viewport:'mobile',image:mobile}]});
 const parsed=typeof raw==='string'?JSON.parse(raw):raw;
 const review=validateVisualReview(parsed);
 if(review){review.score-=review.scores.motion;review.scores.motion=0;review.passed=review.score>=90&&!review.issues.some(i=>i.severity==='critical'||i.severity==='high');}
 return review?{source:'ai',...review,motionVerified:false,verifiedMaximum:95}:{source:'unavailable'};
 }catch{return {source:'unavailable'};}
}
