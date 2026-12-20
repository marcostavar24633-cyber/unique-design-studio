import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

test('flush before replacing or leaving and protect pending and failed writes', () => {
  const source = readFileSync(new URL('../studio/studio.js', import.meta.url),'utf8');
  let unload, warning, failed = true;
  const context = {
    window: { addEventListener(_, fn){ unload = fn; }, confirm(text){ warning = text; return false; } },
    PERSIST_PENDING:'pending', PERSIST_ERROR:'failed', persistBackupFailed:false,
    flushScheduledPersist(){ context.persistFailed = failed; }
  };
  runInNewContext(source.slice(source.indexOf('function canReplaceCurrentProject'),source.indexOf("window.addEventListener('pagehide'")),context);
  assert.equal(context.canReplaceCurrentProject(),false);
  assert.match(warning,/pending/);
  context.persistBackupFailed = true;
  assert.equal(context.canReplaceCurrentProject(),false);
  assert.match(warning,/failed/);
  const event = new Event('beforeunload',{cancelable:true});
  unload({preventDefault:()=>event.preventDefault()});
  assert.ok(event.defaultPrevented);
  failed = false;
  unload({preventDefault:assert.fail});
  assert.equal(context.canReplaceCurrentProject(),true);
});
