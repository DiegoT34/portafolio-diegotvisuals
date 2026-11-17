import test from 'node:test';
import assert from 'node:assert/strict';
import { gitSync } from '../scripts/studio/git-sync.mjs';

function fakeExec(hasChanges = false) {
  const calls = [];
  const execImpl = (_cmd, args) => {
    calls.push(args.join(' '));
    if (hasChanges && args[0] === 'diff' && args.includes('--quiet')) {
      return Promise.reject(Object.assign(new Error('hay cambios'), { code: 1 }));
    }
    return Promise.resolve({ stdout: '' });
  };
  return { calls, execImpl };
}

test('gitSync no hace commit si no hay cambios', async () => {
  const { calls, execImpl } = fakeExec(false);
  const result = await gitSync({
    root: process.cwd(),
    now: new Date('2026-11-17T10:00:00Z'),
    execImpl,
  });
  assert.equal(result.committed, false);
  assert.equal(result.pushed, false);
  assert.ok(calls.some((call) => call.includes('diff --cached --quiet')));
  assert.ok(!calls.some((call) => call.includes('commit -m')));
});

test('gitSync hace commit y push cuando hay cambios', async () => {
  const { calls, execImpl } = fakeExec(true);
  const result = await gitSync({
    root: process.cwd(),
    now: new Date('2026-11-17T10:00:00Z'),
    execImpl,
  });
  assert.ok(calls.some((call) => call.includes('commit -m deploy: 2026-11-17 10:00')));
  assert.ok(calls.some((call) => call.includes('push origin HEAD')));
  assert.equal(result.committed, true);
  assert.equal(result.pushed, true);
  assert.equal(result.error, null);
});

test('gitSync devuelve error si el push falla', async () => {
  const { execImpl } = fakeExec(true);
  const failing = (_cmd, args) => {
    if (args[0] === 'push') return Promise.reject(new Error('auth failed'));
    return execImpl(_cmd, args);
  };
  const result = await gitSync({ root: process.cwd(), execImpl: failing });
  assert.equal(result.committed, true);
  assert.equal(result.pushed, false);
  assert.match(result.error, /auth failed/);
});
