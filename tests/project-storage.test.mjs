import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { loadEmergencyBackup, scheduleEmergencyBackup } from '../studio/project-storage.js';

test('emergency storage module is syntactically valid and wired into the studio', () => {
  const check = spawnSync(process.execPath, ['--check', 'studio/project-storage.js'], { encoding: 'utf8' });
  assert.equal(check.status, 0, check.stderr || check.stdout);
  const source = readFileSync(new URL('../studio/studio.js', import.meta.url), 'utf8');
  assert.ok(source.includes("from './project-storage.js'"));
  assert.ok(source.includes('scheduleEmergencyBackup(state, savedAt)'));
  assert.ok(source.includes('await restoreEmergencyBackupIfNewer()'));
  assert.ok(source.includes('saved._udsSavedAt'));
});

test('emergency storage reports unavailable IndexedDB instead of silently discarding the backup', async () => {
  await assert.rejects(loadEmergencyBackup(), /IndexedDB недоступен/);
  await assert.rejects(scheduleEmergencyBackup({ raw: { brand: 'test' } }, 1), /IndexedDB недоступен/);
});

test('queued emergency backup retains the newest timestamp even if an older caller arrives last', async () => {
  let written;
  const db = {
    close() {},
    transaction() {
      const tx = {
        objectStore() {
          return {
            get() {
              const request = {};
              queueMicrotask(() => request.onsuccess());
              return request;
            },
            put(record) {
              written = record;
              queueMicrotask(() => tx.oncomplete());
            }
          };
        }
      };
      return tx;
    }
  };
  globalThis.indexedDB = {
    open() {
      const request = { result: db };
      queueMicrotask(() => request.onsuccess());
      return request;
    }
  };
  try {
    const newest = scheduleEmergencyBackup({ raw: { brand: 'new' } }, 200);
    const older = scheduleEmergencyBackup({ raw: { brand: 'old' } }, 100);
    assert.deepEqual(await Promise.all([newest, older]), [{ savedAt: 200 }, { savedAt: 200 }]);
    assert.equal(written.state.raw.brand, 'new');
  } finally {
    delete globalThis.indexedDB;
  }
});
