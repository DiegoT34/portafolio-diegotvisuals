import test from 'node:test';
import assert from 'node:assert/strict';
import { RUNES, runeFor, scrambleText } from '../js/i18n/rune.js';

test('RUNES contiene Elder Futhark', () => {
  assert.equal(typeof RUNES, 'string');
  assert.ok(RUNES.length >= 24);
  assert.match(RUNES, /^[\u16A0-\u16FF]+$/u);
});

test('runeFor devuelve un rune del bloque Unicode', () => {
  assert.match(runeFor('a'), /^[\u16A0-\u16FF]$/u);
});

test('scrambleText conserva longitud, espacios y puntuación', () => {
  const input = 'Hola, mundo 2026!';
  const output = scrambleText(input);

  assert.equal([...output].length, [...input].length);
  assert.equal(output[4], ',');
  assert.equal(output[5], ' ');
  assert.equal(output[11], ' ');
  assert.equal(output[16], '!');
});

test('scrambleText solo convierte letras y dígitos', () => {
  const input = 'A 1!';
  const output = [...scrambleText(input)];

  assert.match(output[0], /[\u16A0-\u16FF]/u);
  assert.equal(output[1], ' ');
  assert.match(output[2], /[\u16A0-\u16FF]/u);
  assert.equal(output[3], '!');
});
