const ranges={transmission:[0,1],ior:[1,2.5],thickness:[0,2],clearcoat:[0,1],clearcoatRoughness:[0,1],opacity:[0,1]};
export function validatePhysicalMaterial(input){
 if(!input||typeof input!=='object'||Array.isArray(input))return null;
 const result={};
 for(const [key,value] of Object.entries(input)){
  if(!Object.hasOwn(ranges,key)||typeof value!=='number'||!Number.isFinite(value)||value<ranges[key][0]||value>ranges[key][1])return null;
  result[key]=value;
 }
 return result;
}
export function createPhysicalSceneMaterial(THREE,object){
 const base={color:object.color,roughness:object.roughness,metalness:object.metalness};
 if(object.physical===undefined)return new THREE.MeshStandardMaterial(base);
 const physical=validatePhysicalMaterial(object.physical);
 if(!physical)throw new Error('Invalid physical material');
 if(!THREE.MeshPhysicalMaterial)return new THREE.MeshStandardMaterial(base);
 return new THREE.MeshPhysicalMaterial({...base,...physical,transparent:(physical.opacity??1)<1});
}
