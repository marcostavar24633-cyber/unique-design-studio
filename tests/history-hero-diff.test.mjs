import test from 'node:test';
import assert from 'node:assert/strict';
import { compareProjectSnapshots } from '../studio/project-history.js';
test('history detects hero replacement without exposing image payload', () => {
 const changes = compareProjectSnapshots({images:{hero:'data:old'}},{images:{hero:'data:new'}});
 assert.ok(changes.some(x=>x.field==='Главное фото'));
 assert.ok(!JSON.stringify(changes).includes('data:'));
});
test('history tolerates malformed collections and detects changed cases', () => {
 assert.deepEqual(compareProjectSnapshots({gallery:{}},{gallery:{}}), []);
 assert.ok(compareProjectSnapshots({cases:[{title:'A'}]},{cases:[{title:'B'}]}).some(x=>x.field==='Кейсы'));
});
