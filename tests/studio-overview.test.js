import test from 'node:test';
import assert from 'node:assert/strict';
import {
  panelForPath,
  PANEL_BY_SECTION,
  SECTION_BY_PANEL,
  badgeCountsFor,
} from '../estudio-x7k2/overview.js';
test('badgeCountsFor ignora la información y cuenta errores y avisos', () => {
  assert.deepEqual(badgeCountsFor(null, 'ajustes'), { errors: 0, warnings: 0 });
  assert.deepEqual(
    badgeCountsFor(
      {
        blocking: [{ id: 'no-token', count: 1, byPanel: ['ajustes'] }],
        warnings: [{ id: 'translations', count: 7, byPanel: ['traducciones'] }],
        info: [{ id: 'credits', count: 18, byPanel: ['ajustes'] }],
      },
      'ajustes'
    ),
    { errors: 1, warnings: 0 }
  );
  assert.deepEqual(
    badgeCountsFor(
      {
        blocking: [{ id: 'no-token', count: 1, byPanel: ['ajustes'] }],
        warnings: [{ id: 'translations', count: 7, byPanel: ['traducciones'] }],
        info: [{ id: 'credits', count: 18, byPanel: ['ajustes'] }],
      },
      'traducciones'
    ),
    { errors: 0, warnings: 7 }
  );
  assert.deepEqual(
    badgeCountsFor(
      { errors: [{ path: 'i18n.es.worksAlts.a' }], warnings: [{ path: 'i18n.en.hero.label' }] },
      'trabajo'
    ),
    { errors: 1, warnings: 0 }
  );
});

test('panelForPath mapea rutas del validador y de i18n', () => {
  assert.equal(panelForPath('i18n.es.hero.rolesText'), 'inicio');
  assert.equal(panelForPath('i18n.en.worksAlts.mg-0004'), 'trabajo');
  assert.equal(panelForPath('site.email'), 'contacto');
  assert.equal(panelForPath('works.items[0].slug'), 'trabajo');
  assert.equal(panelForPath('bestWorks[0].slug'), 'mejores');
  assert.equal(panelForPath('library.mg-0004'), null);
  assert.equal(panelForPath(''), null);
});

test('los mapas son recíprocos en las secciones principales', () => {
  assert.equal(PANEL_BY_SECTION.hero, 'inicio');
  assert.equal(SECTION_BY_PANEL.trabajo, 'trabajo');
  assert.equal(SECTION_BY_PANEL.ajustes, null);
});
