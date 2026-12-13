import test from 'node:test';
import assert from 'node:assert/strict';
import {generateMultipageSite} from '../src/engine/multipage-site.js';
import {full} from './helpers.mjs';

const site = (ctaUrl, label = 'About') => generateMultipageSite({
  origin:'https://example.com',
  pages:[
    {path:'/', project:{...full, ctaUrl}},
    {path:'/team/about/', label, project:{...full, ctaUrl:'../../index.html#main'}}
  ]
});

test('checks nested navigation, query strings and encoded fragments without fetching external links', () => {
  for (const href of ['https://example.com/team/about/?lang=en#%6dain', './team/about/index.html#contact', 'https://other.example/missing/']) {
    const result = site(href);
    assert.deepEqual(result.linkIssues, []);
    assert.equal(result.ok, true);
  }
});

test('reports broken internal destinations once per page and fails the overall audit', () => {
  for (const [href,reason] of [['/missing/','missing-page'],['/team/about/#missing','missing-anchor'],['/team/about/#%xy','invalid-url']]) {
    const result = site(href);
    assert.deepEqual(result.linkIssues, [{path:'/', href, reason}]);
    assert.equal(result.ok, false);
  }
});

test('HTML and replacement tokens in navigation labels are literal text', () => {
  const label = '$` <img> ' + 'x'.repeat(70);
  const {files} = site('/team/about/', label);
  for (const file of ['index.html','team/about/index.html']) {
    assert.ok(files[file].includes('$` &lt;img&gt; ' + 'x'.repeat(70)));
    assert.equal(files[file].split('<body ').length, 2);
    assert.ok(files[file].includes('overflow-wrap:anywhere;max-height:30vh;overflow:auto'));
  }
});
