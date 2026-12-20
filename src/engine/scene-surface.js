export const surfaceNames=Object.freeze(['droplet','spindle','blob']);

// A latitude ring collapses to a single vertex at either pole.
// The same radial function drives the WebGL mesh and the SVG outline.
export function surfacePoint(o,t,a){
 const h=Math.sin(t),s=Math.cos(t),power=o.relief;
 let r,y;
 if(o.geometry==='droplet'){
  y=.61*h;
  r=.41*s*(1-power*.85*h);
 }else if(o.geometry==='spindle'){
  y=.63*h;
  r=.37*s*(1+power*.27*s*Math.cos(8*a+6*h));
 }else{
  y=.5*h;
  r=.49*s*(1+power*s*(.26*Math.cos(3*a+3*h)+.14*Math.sin(2*a-5*h)));
 }
 return [r*Math.cos(a),y,r*Math.sin(a)];
}
