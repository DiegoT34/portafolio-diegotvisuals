import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  bumpHeroRevealVersion,
  readHeroRevealVersion,
  saveHeroReveal,
  saveHeroRevealFromLibrary,
} from '../scripts/studio/media.mjs';
import { probe } from '../scripts/studio/ffmpeg.mjs';
import { ffmpegBinary } from '../scripts/studio/binaries.mjs';

const run = promisify(execFile);

async function tinyPng(root, name = 'fondo.png') {
  const file = join(root, name);
  await run(ffmpegBinary, [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=blue:s=64x48:d=1',
    '-frames:v',
    '1',
    file,
  ]);
  return file;
}

test('bumpHeroRevealVersion actualiza las cuatro URLs y respeta el resto', () => {
  const html =
    '<link href="/img/hero-reveal-1200.webp?v=1"><img src="/img/hero-reveal-1200.webp?v=1" srcset="/img/hero-reveal-2000.avif?v=1 2000w, /img/hero-reveal-2000.webp?v=1 2000w"><img src="/img/portrait-900.webp?v=4">';
  const next = bumpHeroRevealVersion(html, 7);
  assert.match(next, /hero-reveal-1200\.webp\?v=7/);
  assert.match(next, /hero-reveal-2000\.avif\?v=7/);
  assert.match(next, /hero-reveal-2000\.webp\?v=7/);
  assert.match(next, /portrait-900\.webp\?v=4/);
  assert.doesNotMatch(next, /hero-reveal-1200\.webp\?v=1/);
});

test('readHeroRevealVersion devuelve la versión del HTML o 1', () => {
  assert.equal(readHeroRevealVersion('<img src="/img/hero-reveal-1200.webp?v=42">'), 42);
  assert.equal(readHeroRevealVersion('<img src="/img/hero-reveal-1200.webp">'), 1);
});

test('saveHeroReveal genera cuatro variantes y sube la versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(
    join(root, 'index.html'),
    '<img src="/img/hero-reveal-1200.webp?v=1" srcset="/img/hero-reveal-2000.webp?v=1 2000w">'
  );
  const buffer = await readFile(await tinyPng(root));

  const result = await saveHeroReveal({
    root,
    buffer,
    filename: 'fondo.png',
    now: new Date(1760000000000),
  });

  assert.equal(result.version, 1760000000000);
  for (const file of [
    'hero-reveal-1200.avif',
    'hero-reveal-1200.webp',
    'hero-reveal-2000.avif',
    'hero-reveal-2000.webp',
  ]) {
    assert.ok((await stat(join(root, 'assets', 'img', file))).size > 100, file);
  }
  const html = await readFile(join(root, 'index.html'), 'utf8');
  assert.match(html, /hero-reveal-1200\.webp\?v=1760000000000/);
  assert.match(html, /hero-reveal-2000\.webp\?v=1760000000000/);
  assert.deepEqual(
    (await readdir(join(root, 'content'))).filter((file) => file.startsWith('.hero-reveal-source')),
    []
  );
});

test('un fallo de ffmpeg no deja temporales ni toca el HTML', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-fail-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  const html = '<img src="/img/hero-reveal-1200.webp?v=1">';
  await writeFile(join(root, 'index.html'), html);

  await assert.rejects(
    () =>
      saveHeroReveal({
        root,
        buffer: Buffer.from('no soy una imagen'),
        filename: 'fondo.png',
      }),
    /No se pudo procesar la imagen/
  );

  assert.equal(await readFile(join(root, 'index.html'), 'utf8'), html);
  assert.deepEqual(await readdir(join(root, 'assets', 'img')), []);
});

test('saveHeroReveal recorta una imagen vertical a 3:2', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-vertical-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/hero-reveal-1200.webp?v=1">');
  const source = join(root, 'vertical.png');
  await run(ffmpegBinary, [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=red:s=48x64:d=1',
    '-frames:v',
    '1',
    source,
  ]);
  const buffer = await readFile(source);

  await saveHeroReveal({
    root,
    buffer,
    filename: 'vertical.png',
    now: new Date(1760000000002),
  });
  const size = await probe(join(root, 'assets', 'img', 'hero-reveal-1200.webp'));
  assert.deepEqual(size, { width: 1200, height: 800 });
});

test('saveHeroRevealFromLibrary usa el original de la biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-lib-'));
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await mkdir(join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/hero-reveal-1200.webp?v=1">');
  await tinyPng(root, join('FOTOS PARA LA GALERIA DE IMAGENES', 'fondo.png'));
  await writeFile(
    join(root, 'content', 'library.json'),
    JSON.stringify({ images: [{ slug: 'fondo', file: 'fondo.png' }] })
  );

  const result = await saveHeroRevealFromLibrary({
    root,
    slug: 'fondo',
    now: new Date(1760000000001),
  });
  assert.equal(result.version, 1760000000001);
  assert.ok((await stat(join(root, 'assets', 'img', 'hero-reveal-1200.webp'))).size > 100);

  await assert.rejects(
    () => saveHeroRevealFromLibrary({ root, slug: 'no-existe' }),
    (error) => error.status === 404
  );

  await writeFile(
    join(root, 'content', 'library.json'),
    JSON.stringify({ images: [{ slug: 'roto', file: 'no-existe.png' }] })
  );
  await assert.rejects(
    () => saveHeroRevealFromLibrary({ root, slug: 'roto' }),
    (error) => error.status === 404
  );
});

test('saveHeroReveal rechaza formatos y tamaños no válidos', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-bad-'));
  await assert.rejects(
    () => saveHeroReveal({ root, buffer: Buffer.from('x'), filename: 'fondo.gif' }),
    /Formato de imagen no admitido/
  );
  await assert.rejects(
    () =>
      saveHeroReveal({
        root,
        buffer: Buffer.alloc(25 * 1024 * 1024 + 1),
        filename: 'fondo.png',
      }),
    /25 MB/
  );
});
