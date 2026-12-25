import test from 'node:test';
import assert from 'node:assert/strict';
import { sectionCoverage } from '../estudio-x7k2/state.js';

test('sectionCoverage agrupa por sección', () => {
  const i18n = {
    es: { hero: { a: 'Hola' }, nav: { b: 'Ir' } },
    en: { hero: { a: 'Hello' }, nav: { b: 'Go' } },
    pt: { hero: { a: 'Olá' }, nav: { b: 'Ir' } },
  };
  const result = sectionCoverage(i18n);
  assert.deepEqual(result.map((row) => row.section), ['hero', 'nav']);
  assert.equal(result[0].en.translated, 1);
  assert.equal(result[1].pt.pending, 1);
});
