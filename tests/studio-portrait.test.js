import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { bumpPortraitVersion, savePortrait } from '../scripts/studio/media.mjs';
import { ffmpegBinary } from '../scripts/studio/binaries.mjs';

const run = promisify(execFile);

test('bumpPortraitVersion actualiza todas las apariciones', () => {
  const html =
    '<link href="/img/portrait-1500.webp?v=4"><img src="/img/portrait-900.webp" srcset="/img/portrait-900.webp?v=4 900w, /img/portrait-1500.webp?v=4 1500w">';
  const next = bumpPortraitVersion(html, 5);
  assert.equal(
    next,
    '<link href="/img/portrait-1500.webp?v=5"><img src="/img/portrait-900.webp?v=5" srcset="/img/portrait-900.webp?v=5 900w, /img/portrait-1500.webp?v=5 1500w">'
  );
});

test('savePortrait genera las dos variantes y sube la versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-portrait-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(join(root, 'index.html'), '<img src="/img/portrait-900.webp?v=4">');
  const input = join(root, 'source.png');
  await run(ffmpegBinary, [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=c=blue@0.5:s=64x80:d=1',
    '-frames:v',
    '1',
    input,
  ]);
  const buffer = await readFile(input);

  const result = await savePortrait({ root, buffer, now: new Date(1760000000000) });
  assert.equal(result.version, 1760000000000);
  assert.ok((await stat(join(root, 'assets', 'img', 'portrait-900.webp'))).size > 100);
  assert.ok((await stat(join(root, 'assets', 'img', 'portrait-1500.webp'))).size > 100);
  const html = await readFile(join(root, 'index.html'), 'utf8');
  assert.match(html, /portrait-900\.webp\?v=1760000000000/);
});

test('un fallo de retrato no deja temporales ni toca el HTML', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-portrait-fail-'));
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  const html = '<img src="/img/portrait-900.webp?v=4">';
  await writeFile(join(root, 'index.html'), html);

  await assert.rejects(() => savePortrait({ root, buffer: Buffer.from('no soy png') }));
  assert.equal(await readFile(join(root, 'index.html'), 'utf8'), html);
  assert.deepEqual(await readdir(join(root, 'assets', 'img')), []);
});
