import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCommands, searchCommands } from '../estudio-x7k2/command-palette.js';

const content = {
  works: { items: [{ slug: 'bodas-01', cat: 'bodas' }] },
  services: [{ id: 'portrait' }],
  bestWorks: [{ id: 'concert' }],
  i18n: {
    es: {
      worksAlts: { 'bodas-01': 'Sesión de bodas' },
      services: { items: { portrait: { title: 'Retrato' } } },
      best: { items: { concert: { title: 'Concierto' } } },
    },
  },
};

const actions = {
  panels: { trabajo: 'Trabajo', servicios: 'Servicios', mejores: 'Mejores' },
  openPanel() {},
  focus() {},
  save() {},
  check() {},
  build() {},
  deploy() {},
  openPage() {},
  togglePreview() {},
  settings() {},
};

test('buildCommands incluye secciones, fotos, servicios, casos y acciones', () => {
  const commands = buildCommands(content, actions);
  assert.ok(commands.some((item) => item.id === 'panel:trabajo'));
  assert.ok(
    commands.some((item) => item.id === 'photo:bodas-01' && item.label.includes('Sesión de bodas'))
  );
  assert.ok(commands.some((item) => item.id === 'service:portrait'));
  assert.ok(commands.some((item) => item.id === 'case:concert'));
  assert.ok(commands.some((item) => item.id === 'action:guardar'));
});

test('searchCommands ignora acentos y prioriza coincidencias al inicio', () => {
  const commands = buildCommands(content, actions);
  const found = searchCommands(commands, 'retrato');
  assert.equal(found[0].id, 'service:portrait');
  assert.equal(found.some((item) => item.id === 'photo:bodas-01'), false);
});
