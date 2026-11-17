import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { saveCv } from '../scripts/studio/media.mjs';

const pdf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n');

test('saveCv guarda el PDF con nombre estable por idioma', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  const result = await saveCv({ root, lang: 'en', buffer: pdf });
  assert.equal(result.path, '/cv/CV-DIEGOTVISUALS-EN.pdf');
  assert.equal(result.name, 'CV-DIEGOTVISUALS-EN.pdf');
  const saved = await readFile(join(root, 'assets', 'cv', 'CV-DIEGOTVISUALS-EN.pdf'));
  assert.equal(saved.subarray(0, 5).toString(), '%PDF-');
});

test('saveCv rechaza archivos que no son PDF', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  await assert.rejects(() => saveCv({ root, lang: 'es', buffer: Buffer.from('hola') }), /PDF/);
});

test('saveCv rechaza un idioma desconocido', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-cv-'));
  await mkdir(join(root, 'assets', 'cv'), { recursive: true });
  await assert.rejects(() => saveCv({ root, lang: 'fr', buffer: pdf }), /idioma/i);
});
