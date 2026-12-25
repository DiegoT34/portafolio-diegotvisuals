import test from 'node:test';
import assert from 'node:assert/strict';
import { validateField } from '../estudio-x7k2/inline-validation.js';

test('validateField compara el número de tags con la referencia ES', () => {
  assert.equal(
    validateField({ value: ['A'], rule: 'tagCount', reference: ['A', 'B'] }).level,
    'warning'
  );
  assert.equal(
    validateField({ value: ['A', 'B'], rule: 'tagCount', reference: ['A', 'B'] }).level,
    'ok'
  );
});

test('validateField marca alts vacíos y emails inválidos sin bloquear', () => {
  assert.deepEqual(validateField({ value: '', rule: 'required' }), {
    level: 'warning',
    message: 'Falta este texto.',
  });
  assert.equal(validateField({ value: 'no-es-un-email', rule: 'email' }).level, 'warning');
  assert.equal(validateField({ value: 'a@b.com', rule: 'email' }).level, 'ok');
  assert.equal(validateField({ value: 'abc', rule: 'regla-desconocida' }).level, 'ok');
});
