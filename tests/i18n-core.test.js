import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LANGUAGES,
  getByPath,
  interpolate,
  pluralForm,
  translate,
  pickLanguage,
} from '../js/i18n/core.js';

const dictionaries = {
  es: {
    greeting: 'Hola',
    nested: { deep: 'Valor' },
    photos: { one: '1 foto', other: '{count} fotos' },
    partial: { one: '{shown} de 1 foto', other: '{shown} de {count} fotos' },
  },
  en: {
    greeting: 'Hello',
    nested: { deep: 'Value' },
    photos: { one: '1 photo', other: '{count} photos' },
    partial: { one: '{shown} of 1 photo', other: '{shown} of {count} photos' },
  },
  pt: {
    greeting: 'Olá',
    nested: { deep: 'Valor' },
    photos: { one: '1 foto', other: '{count} fotos' },
    partial: { one: '{shown} de 1 foto', other: '{shown} de {count} fotos' },
  },
};

test('LANGUAGES contiene los tres idiomas en orden estable', () => {
  assert.deepEqual(LANGUAGES, ['es', 'en', 'pt']);
});

test('getByPath resuelve rutas anidadas y devuelve undefined si falta', () => {
  assert.equal(getByPath(dictionaries.es, 'nested.deep'), 'Valor');
  assert.equal(getByPath(dictionaries.es, 'nested.missing'), undefined);
  assert.equal(getByPath(null, 'a.b'), undefined);
});

test('interpolate reemplaza variables y conserva las que faltan', () => {
  assert.equal(interpolate('Hola {name}', { name: 'Diego' }), 'Hola Diego');
  assert.equal(interpolate('Hola {name}', {}), 'Hola {name}');
  assert.equal(interpolate('{a} + {b}', { a: 1, b: 2 }), '1 + 2');
});

test('pluralForm usa Intl.PluralRules por idioma', () => {
  assert.equal(pluralForm(dictionaries.es.photos, 'es', { count: 1 }), '1 foto');
  assert.equal(pluralForm(dictionaries.es.photos, 'es', { count: 4 }), '{count} fotos');
  assert.equal(pluralForm(dictionaries.en.photos, 'en', { count: 1 }), '1 photo');
  assert.equal(pluralForm(dictionaries.pt.photos, 'pt', { count: 0 }), '{count} fotos');
});

test('translate interpola, pluraliza y cae al español', () => {
  assert.equal(translate(dictionaries, 'en', 'greeting'), 'Hello');
  assert.equal(translate(dictionaries, 'en', 'photos', { count: 3 }), '3 photos');
  assert.equal(
    translate(dictionaries, 'en', 'partial', { shown: 10, count: 89 }),
    '10 of 89 photos'
  );
  assert.equal(translate(dictionaries, 'en', 'nested.deep'), 'Value');
  assert.equal(translate(dictionaries, 'en', 'solo.es'), 'solo.es');
});

test('translate cae al español si la clave falta en el idioma activo', () => {
  const partialDictionaries = { es: { greeting: 'Hola' }, en: {}, pt: {} };
  assert.equal(translate(partialDictionaries, 'en', 'greeting'), 'Hola');
});

test('pickLanguage prioriza el primer candidato válido', () => {
  assert.equal(pickLanguage('en', 'pt'), 'en');
  assert.equal(pickLanguage(undefined, 'pt'), 'pt');
  assert.equal(pickLanguage(null, 'fr'), 'es');
});
