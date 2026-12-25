import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueue, getSnapshot, subscribe, clear, retryFailed } from '../estudio-x7k2/upload-queue.js';

test('enqueue procesa en orden y actualiza los contadores', async () => {
  clear();
  const order = [];
  const first = enqueue({
    label: 'a.webp',
    type: 'foto',
    run: async () => {
      order.push('start-a');
      return { entry: { slug: 'a' } };
    },
  });
  const second = enqueue({
    label: 'b.webp',
    type: 'foto',
    run: async () => {
      order.push('start-b');
      return { entry: { slug: 'b' } };
    },
  });
  assert.equal(getSnapshot().total, 2);
  assert.equal(getSnapshot().pending, 2);
  assert.equal((await first).entry.slug, 'a');
  assert.equal((await second).entry.slug, 'b');
  assert.deepEqual(order, ['start-a', 'start-b']);
  const snapshot = getSnapshot();
  assert.equal(snapshot.completed, 2);
  assert.equal(snapshot.pending, 0);
  assert.equal(snapshot.failed, 0);
});

test('un error no bloquea los siguientes ni altera las respuestas correctas', async () => {
  clear();
  const failing = enqueue({
    label: 'mal.txt',
    type: 'foto',
    run: async () => {
      throw new Error('Formato no admitido.');
    },
  });
  const ok = enqueue({
    label: 'bien.webp',
    type: 'foto',
    run: async () => ({ entry: { slug: 'bien' } }),
  });
  await assert.rejects(failing, /Formato no admitido/);
  assert.equal((await ok).entry.slug, 'bien');
  assert.equal(getSnapshot().failed, 1);
  assert.equal(getSnapshot().completed, 1);
  assert.equal(getSnapshot().items.find((item) => item.label === 'mal.txt').status, 'error');
});

test('retryFailed reenvía los ítem fallidos con la misma etiqueta', async () => {
  clear();
  let attempts = 0;
  const job = enqueue({
    label: 'roto.webp',
    type: 'foto',
    run: async () => {
      attempts += 1;
      if (attempts === 1) throw new Error('fallo');
      return { ok: attempts };
    },
  });
  await assert.rejects(job);
  const retried = retryFailed();
  assert.equal(retried.length, 1);
  assert.equal((await retried[0]).ok, 2);
  assert.equal(getSnapshot().failed, 0);
  assert.equal(getSnapshot().items[0].label, 'roto.webp');
});

test('subscribe notifica cambios y getSnapshot devuelve copias', async () => {
  clear();
  const seen = [];
  const unsubscribe = subscribe((snapshot) => seen.push(snapshot.completed));
  await enqueue({ label: 'x.webp', type: 'foto', run: async () => 1 });
  unsubscribe();
  const snapshot = getSnapshot();
  snapshot.items[0].label = 'modificado';
  assert.notEqual(getSnapshot().items[0].label, 'modificado');
  assert.ok(seen.includes(1));
});
