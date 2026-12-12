import test from 'node:test';
import assert from 'node:assert/strict';
import {generate} from '../src/engine/index.js';
import {normalizeProject} from '../src/engine/project.js';
import {choosePhotoComposition} from '../src/engine/variety.js';
import {chooseTypography} from '../src/engine/typography-layout.js';
import {chooseMotion} from '../src/engine/motion.js';
import {chooseTransition,transitionCss,transitionHtml} from '../src/engine/cinematic/transitions.js';
import {chooseCinematicLayers,cinematicLayersCss} from '../src/engine/cinematic/visual-layers.js';

const title = 'Проектирование загородных домов для семей с детьми и реконструкция исторических зданий в центре города';
test('long editorial heading uses wide placement and preserves manual typography', () => {
  const result = generate({brand:'Бюро', niche:'архитектура', architecture:'editorial', title});
  assert.equal(result.entry.fingerprint.placement, 'headline-over-figure');
  assert.match(result.html, /class="[^"]*is-headline-over-figure/);
  for (let seed=1; seed<=20; seed++) {
    const options = {archetype:'brutalist',seed};
    assert.equal(chooseTypography({title}, options).typeStyle, 'mono-labels');
    assert.equal(chooseTypography({title,passthrough:{typeStyle:'oversized'}}, options).typeStyle,'oversized');
    assert.ok(!chooseMotion({title},{archetype:'asymmetric',motion:'reveal',seed}).mechanics.includes('kinetic-type'));
    const plan = chooseMotion({}, {archetype:'catalog',nicheId:'apparel',motion:'static',seed});
    assert.ok(!plan.mechanics.some(id=>['tilt-cards','magnetic-buttons','parallax'].includes(id)));
  }
});
test('wide photos and long captions constrain automatic composition only', () => {
  const gallery = [1,2,3].map(i=>({src:'https://example.org/'+i+'.jpg',width:1600,height:800}));
  const project = normalizeProject({gallery});
  assert.equal(project.gallery[0].width,1600);
  assert.equal(normalizeProject({gallery:[{...gallery[0],height:-1}]}).gallery[0].width,undefined);
  for (let seed=1; seed<=20; seed++) {
    assert.ok(['feature','masonry'].includes(choosePhotoComposition(project,{seed})));
    const captioned = gallery.map(({src})=>({src,caption:title}));
    assert.ok(!['fan','overlap','filmstrip'].includes(choosePhotoComposition({gallery:captioned},{seed})));
  }
  assert.equal(choosePhotoComposition({gallery,passthrough:{photoComposition:'fan'}}),'fan');
});
test('transition off removes markup and CSS, empty setting keeps default', () => {
  const off = chooseTransition({passthrough:{transitionIntensity:'0'}});
  assert.equal(transitionHtml(off),'');
  assert.equal(transitionCss(off),'');
  assert.ok(chooseTransition({passthrough:{transitionIntensity:' '}}).intensity>0);
  const layers = chooseCinematicLayers({passthrough:{cinematicLayers:'constructor'}},{graphicDirection:{id:'toString'}});
  assert.notEqual(layers.id,'constructor');
  assert.match(cinematicLayersCss(layers),/forced-colors/);
});
