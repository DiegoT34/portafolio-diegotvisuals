import test from 'node:test';
import assert from 'node:assert/strict';
import { slugify, uniqueSlug, timestamp, zipName, assertInside } from '../scripts/studio/paths.mjs';

test('slugify normaliza acentos y separa palabras', () => {
  assert.equal(slugify('DISEÑO GRAFICO.jpg'), 'diseno-grafico');
  assert.equal(slugify('  MI FOTO (1).PNG '), 'mi-foto-1');
  assert.equal(slugify('a__b---c'), 'a-b-c');
});

test('uniqueSlug añade sufijo sin pisar', () => {
  const taken = new Set(['foto', 'foto-2']);
  assert.equal(uniqueSlug('foto', taken), 'foto-3');
  assert.equal(uniqueSlug('otra', taken), 'otra');
});

test('timestamp y zipName son estables', () => {
  const date = new Date(2026, 10, 15, 14, 30);
  assert.equal(timestamp(date), '2026-11-15-143000');
  assert.equal(zipName(date), 'portafolio-netlify-20261115-1430.zip');
});

test('assertInside bloquea rutas fuera del proyecto', () => {
  assert.throws(() => assertInside('C:/proyecto', 'C:/proyecto/../fuera'), /fuera/);
  assert.match(assertInside('C:/proyecto', 'C:/proyecto/publish/x.zip'), /x\.zip$/);
});
