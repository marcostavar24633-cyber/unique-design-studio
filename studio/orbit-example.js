import {convertSvgSceneTo3d} from '../src/engine/ai-scene-svg-bridge.js';

export function orbitExample(){
 const ring=radius=>Array.from({length:32},(_,i)=>{
  const t=i*Math.PI/16;
  return [i?'L':'M',50+radius*Math.cos(t),50+radius*Math.sin(t)];
 }).concat([['Z']]);
 const art={width:100,height:100,shapes:[{type:'path',fill:'#e5a159',fillRule:'evenodd',
  commands:[...ring(50),...ring(45)]}]};
 const result=convertSvgSceneTo3d(art,{extrude:true,depth:.065});
 const gold={color:'#eda75f',roughness:.22,metalness:.94};
 const blue={color:'#1838ce',roughness:.22,metalness:.36,physical:{clearcoat:1,clearcoatRoughness:.1}};
 const sphere=(position,scale,material)=>({geometry:'sphere',position,rotation:[0,0,0],scale,...material});
 return {background:'#e7e5df',camera:[0,0,7],objects:[
  {...result.scene.objects[0],...gold,rotation:[.36,.63,-.2],scale:4.85},
  {geometry:'knot',position:[0,0,0],rotation:[.34,-.25,.62],scale:2.55,...blue},
  sphere([-2.03,1.18,.38],.73,gold),
  sphere([1.98,-1.23,.54],.98,{color:'#242637',roughness:.28,metalness:.62}),
  sphere([2.57,.79,-.35],.38,blue),
  sphere([-2.35,-.78,.78],.32,{color:'#aaafbc',roughness:.19,metalness:.93})
 ]};
}
