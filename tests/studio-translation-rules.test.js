import test from 'node:test';
import assert from 'node:assert/strict';
import { isPendingTranslation } from '../scripts/studio/translation-rules.mjs';

test('isPendingTranslation respeta longitud, a11y y claves fijas', () => {
  assert.equal(isPendingTranslation('Hola', 'Hola', 'hero.label'), false);
  assert.equal(
    isPendingTranslation('Fotógrafo · Editor de video', 'Fotógrafo · Editor de video', 'hero.rolesText'),
    true
  );
  assert.equal(isPendingTranslation('Hola', '', 'hero.label'), true);
  assert.equal(isPendingTranslation('Pulsa aquí para abrir', 'Pulsa aquí para abrir', 'a11y.help'), false);
  assert.equal(isPendingTranslation('Abrir imagen', 'Abrir imagen', 'work.openImage'), false);
  assert.equal(isPendingTranslation('Bodas', 'Bodas', 'work.categories.bodas'), false);
});
