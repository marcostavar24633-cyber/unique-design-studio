// Pure geometry, independent of WebGL and the DOM.
export function transitionMesh(geometry,{mobile=false}={}){
  if(!geometry||!['bend','layers','relief','morph','landscape'].includes(geometry.kind))return null;
  const amplitude=mobile?geometry.mobileAmplitude:geometry.amplitude;
  const f=geometry.frequency;
  if(!Number.isInteger(amplitude)||amplitude<0||amplitude>(mobile?50:100)||!Number.isInteger(f)||f<1||f>6)return null;
  const nx=mobile?24:48,ny=mobile?8:16;
  const vertices=[],indices=[];
  for(let j=0;j<=ny;j++)for(let i=0;i<=nx;i++){
    const u=i/nx,v=j/ny,edge=Math.sin(Math.PI*v),x=u*2-1;
    const wave=Math.sin(u*Math.PI*2*f);
    const shape={
      bend:Math.cos(x*Math.PI/2),
      layers:Math.sin(v*Math.PI*2*f),
      relief:wave*Math.cos(v*Math.PI*2),
      morph:wave*(1-v)+Math.cos(u*Math.PI*2*f)*v,
      landscape:0.65*wave+0.35*Math.cos((u+v)*Math.PI*2)
    }[geometry.kind];
    vertices.push(x,v*2-1,shape*edge*amplitude/100);
    if(i<nx&&j<ny){const a=j*(nx+1)+i,b=a+nx+1;indices.push(a,b,a+1,a+1,b,b+1);}
  }
  return {vertices,indices,columns:nx,rows:ny};
}
