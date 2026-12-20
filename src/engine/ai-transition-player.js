import {transitionMesh} from './ai-transition-geometry.js';
import {createTransitionGeometry,createTransitionSurface} from './ai-transition-three.js';
import {mountTransition,mountPageTransitions} from './ai-transition-runtime.js';
import {sceneImportMap} from './scene-player.js';

// Static trusted functions only; project data stays in validated HTML attributes.
export function appendTransitionPlayer(html){
  if(!html.includes('data-ai-transition-geometry=')||html.includes('data-uds-transition-player'))return html;
  const source=[transitionMesh,createTransitionGeometry,createTransitionSurface,mountTransition,mountPageTransitions].map(fn=>fn.toString()).join('\n');
  const player='<script type="module" data-uds-transition-player>import * as THREE from "three";\n'+source+'\nconst cleanup=mountPageTransitions(THREE);window.addEventListener("pagehide",cleanup,{once:true});</script>';
  return (html.includes(sceneImportMap)?'':sceneImportMap)+html+player;
}
