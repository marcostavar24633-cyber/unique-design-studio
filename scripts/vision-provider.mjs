export function createVisionProvider({endpoint,model,apiKey,fetchImpl=globalThis.fetch}={}){
 const url=new URL(endpoint);
 if(url.protocol!=='https:'||url.username||url.password||typeof model!=='string'||!model.trim()||typeof apiKey!=='string'||!apiKey.trim())throw new Error('Invalid vision provider configuration');
 return async ({prompt,images},{signal}={})=>{
  if(typeof prompt!=='string'||!Array.isArray(images)||images.length!==2||images.some(i=>typeof i.image!=='string'||!/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(i.image)||i.image.length>7000000))throw new Error('Invalid vision input');
  const response=await fetchImpl(url.href,{method:'POST',redirect:'error',headers:{Authorization:'Bearer '+apiKey,'Content-Type':'application/json'},signal:signal?AbortSignal.any([signal,AbortSignal.timeout(90000)]):AbortSignal.timeout(90000),body:JSON.stringify({model,messages:[{role:'user',content:[{type:'text',text:prompt},...images.flatMap(i=>[{type:'text',text:i.viewport},{type:'image_url',image_url:{url:i.image}}])]}],max_tokens:2000})});
  if(!response.ok)throw new Error('Vision provider HTTP '+response.status);
  const body=await response.json();
  const content=body.choices?.[0]?.message?.content;
  if(typeof content!=='string'||content.length>30000)throw new Error('Invalid vision response');
  return JSON.parse(content.replace(/^\s*```(?:json)?\s*/i,'').replace(/\s*```\s*$/,''));
 };
}
