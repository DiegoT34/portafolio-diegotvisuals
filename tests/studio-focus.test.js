import test from 'node:test';
import assert from 'node:assert/strict';
import { requestFocus, consumeFocus, clearFocus } from '../estudio-x7k2/focus.js';

test('consumeFocus solo entrega el destino al panel correcto y lo vacía', () => {
  clearFocus();
  requestFocus('servicios', { type: 'service', id: 'portrait' });
  assert.equal(consumeFocus('trabajo'), null);
  assert.deepEqual(consumeFocus('servicios'), { type: 'service', id: 'portrait' });
  assert.equal(consumeFocus('servicios'), null);
});
