// Radiance RGBE, modern scanline RLE, top-to-bottom equirectangular images.
export const maxHdrBytes=12*1024*1024;

export function decodeRadiance(buffer,{compact=false}={}){
 if(!(buffer instanceof ArrayBuffer)||buffer.byteLength>maxHdrBytes)return null;
 const bytes=new Uint8Array(buffer);
 const header=new TextDecoder().decode(bytes.subarray(0,4096));
 const match=/^#\?(?:RADIANCE|RGBE)\r?\n([\x20-\x7e\t\r\n]*?)\r?\n\r?\n-Y (\d{1,4}) \+X (\d{1,4})\r?\n/.exec(header);
 if(!match||!match[1].split(/\r?\n/).includes('FORMAT=32-bit_rle_rgbe'))return null;
 const height=Number(match[2]),width=Number(match[3]);
 if(width<64||width>2048||width!==2*height)return null;
 let offset=match[0].length;
 const step=compact&&width>1024?2:1;
 const w=width/step,h=Math.floor(height/step);
 const data=new Float32Array(w*h*4);
 const row=new Uint8Array(width*4);
 for(let y=0;y<height;y++){
  if(bytes[offset++]!==2||bytes[offset++]!==2||bytes[offset++]*256+bytes[offset++]!==width)return null;
  for(let channel=0;channel<4;channel++){
   const end=(channel+1)*width;
   let cursor=channel*width;
   while(cursor<end){
    const code=bytes[offset++];
    if(!code)return null;
    const run=code>128,count=run?code-128:code;
    if(cursor+count>end||offset+(run?1:count)>bytes.length)return null;
    if(run)row.fill(bytes[offset++],cursor,cursor+count);
    else{
     row.set(bytes.subarray(offset,offset+count),cursor);
     offset+=count;
    }
    cursor+=count;
   }
  }
  for(let x=0;x<width;x++){
   const targetY=Math.min(h-1,Math.floor(y/step));
   const samples=step*(targetY===h-1?height-targetY*step:step);
   const dest=(targetY*w+Math.floor(x/step))*4;
   const exponent=row[3*width+x];
   const gain=exponent?2**(exponent-128)/255:0;
   for(let c=0;c<3;c++)data[dest+c]+=Math.min(65504,row[c*width+x]*gain)/samples;
   data[dest+3]=1;
  }
 }
 if(offset!==bytes.length)return null;
 return {data,width:w,height:h};
}

export function createHdrTarget(THREE,renderer,buffer,compact){
 const image=decodeRadiance(buffer,{compact});
 if(!image||image.width>renderer.capabilities.maxTextureSize)return null;
 let texture,generator;
 try{
  const pixels=Uint16Array.from(image.data,THREE.DataUtils.toHalfFloat);
  texture=new THREE.DataTexture(pixels,image.width,image.height,THREE.RGBAFormat,THREE.HalfFloatType);
  texture.colorSpace=THREE.LinearSRGBColorSpace;
  texture.mapping=THREE.EquirectangularReflectionMapping;
  texture.minFilter=texture.magFilter=THREE.LinearFilter;
  texture.flipY=true;
  texture.needsUpdate=true;
  generator=new THREE.PMREMGenerator(renderer);
  return generator.fromEquirectangular(texture);
 }catch{return null;}
 finally{generator?.dispose();texture?.dispose();}
}

// Retain the studio environment while a temporary local map is active.
export function previewEnvironment(THREE,renderer,scene){
 const original=scene.environment;
 let active=null;
 return {
  set(buffer,compact=false){
   const next=createHdrTarget(THREE,renderer,buffer,compact);
   if(!next?.texture){next?.dispose();return false;}
   scene.environment=next.texture;
   active?.dispose();
   active=next;
   return true;
  },
  reset(){
   if(!active)return;
   if(scene.environment===active.texture)scene.environment=original;
   active.dispose();
   active=null;
  }
 };
}
