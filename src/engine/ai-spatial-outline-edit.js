import {validateSpatialContour} from './ai-spatial-contour.js';

// Keep the editor's vertex identity stable during editing, even if the
// canonical serialization changes its first vertex. Never mutate the input.
export function editSpatialOutline(input,index,operation,point){
 if(!validateSpatialContour(input)||!Number.isInteger(index)||index<0||index>=input.length)return null;
 const points=input.map(p=>[...p]);
 if(operation==='move'){
  if(!Array.isArray(point)||point.length!==2)return null;
  points[index]=[...point];
 }else if(operation==='chamfer'){
  if(points.length>=12)return null;
  const vertex=points[index],before=points[(index+points.length-1)%points.length],after=points[(index+1)%points.length];
  const toward=p=>vertex.map((v,i)=>Math.round(v+(p[i]-v)*.25));
  points.splice(index,1,toward(before),toward(after));
 }else if(operation==='remove'){
  if(points.length<=4)return null;
  points.splice(index,1);
 }else return null;
 return validateSpatialContour(points)?points:null;
}

export function createSpatialOutline(){
 return [[0,0],[100,0],[100,100],[0,100]];
}
