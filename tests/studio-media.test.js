import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { saveImage } from '../scripts/studio/media.mjs';

const run = promisify(execFile);

async function png() {
  const dir = await mkdtemp(join(tmpdir(), 'dgv-png-'));
  const file = join(dir, 'input.png');
  await run('ffmpeg', [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=red:s=64x64:d=1',
    '-frames:v',
    '1',
    file,
  ]);
  return readFile(file);
}

test('saveImage crea original, variantes y entrada de biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-media-'));
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await mkdir(join(root, 'assets', 'img', 'works'), { recursive: true });
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');

  const buffer = await png();
  const entry = await saveImage({ root, filename: 'Mi Foto (1).PNG', buffer });
  assert.equal(entry.slug, 'mi-foto-1');
  assert.equal(entry.w, 64);

  const source = await readdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'));
  assert.deepEqual(source, ['mi-foto-1.png']);
  const variants = await readdir(join(root, 'assets', 'img', 'works'));
  assert.equal(variants.length, 6);

  const library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.equal(library.images[0].slug, 'mi-foto-1');
});

test('saveImage resuelve duplicados y nombres inseguros', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-media-'));
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await mkdir(join(root, 'assets', 'img', 'works'), { recursive: true });
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');

  const buffer = await png();
  await saveImage({ root, filename: '../../Mi Foto.PNG', buffer });
  const second = await saveImage({ root, filename: 'Mi Foto.PNG', buffer });
  assert.equal(second.slug, 'mi-foto-2');
  const source = await readdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'));
  assert.deepEqual(source.sort(), ['mi-foto-2.png', 'mi-foto.png']);
});
