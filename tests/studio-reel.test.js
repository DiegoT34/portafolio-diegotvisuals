import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildReelArgs, buildPosterArgs, saveReel } from '../scripts/studio/media.mjs';
import { ffmpegBinary } from '../scripts/studio/binaries.mjs';
import { addReel, removeReel, moveReel, replaceReel } from '../estudio-x7k2/ops.js';

const run = promisify(execFile);

test('los argumentos de ffmpeg normalizan a 9:16 sin audio', () => {
  const args = buildReelArgs({ input: 'in.mov', output: 'out.mp4' });
  assert.ok(args.includes('-an'));
  assert.ok(args.includes('+faststart'));
  assert.ok(args.join(' ').includes('min(960,ih)'));
  assert.ok(buildPosterArgs({ input: 'in.mp4', output: 'out.webp' }).includes('libwebp'));
});

test('saveReel transcodifica, genera póster y devuelve versión', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-reel-'));
  await mkdir(join(root, 'assets', 'video'), { recursive: true });
  const input = join(root, 'input.mp4');
  await run(ffmpegBinary, [
    '-y',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'testsrc=size=360x640:rate=30:duration=1',
    '-pix_fmt',
    'yuv420p',
    input,
  ]);

  const reel = await saveReel({ root, filename: 'Mi Reel.MOV', tempPath: input });
  assert.match(reel.src, /^\/video\/reel-mi-reel-\d+\.mp4$/);
  assert.match(reel.poster, /^\/video\/reel-mi-reel-\d+\.webp$/);
  assert.ok(Number.isInteger(reel.version));
  assert.ok((await stat(join(root, 'assets', reel.src))).size > 1000);
  assert.ok((await stat(join(root, 'assets', reel.poster))).size > 100);
});

test('addReel, moveReel y removeReel mantienen reels y textos', () => {
  const content = {
    reels: [{ id: 'a' }, { id: 'b' }],
    i18n: {
      es: { reels: { items: { a: {} } } },
      en: { reels: { items: { a: {} } } },
      pt: { reels: { items: { a: {} } } },
    },
  };
  addReel(content, {
    id: 'c',
    src: '/video/c.mp4',
    poster: '/video/c.webp',
    version: 1,
    title: 'C',
    category: 'Test',
  });
  assert.equal(content.reels.length, 3);
  assert.equal(content.i18n.en.reels.items.c.title, 'C');
  moveReel(content, 2, 0);
  assert.deepEqual(content.reels.map((reel) => reel.id), ['c', 'a', 'b']);
  removeReel(content, 'a');
  assert.deepEqual(content.reels.map((reel) => reel.id), ['c', 'b']);
  assert.equal(content.i18n.pt.reels.items.a, undefined);
});

test('removeReel bloquea si un servicio lo usa y replaceReel propaga el src', () => {
  const content = {
    reels: [{ id: 'a', src: '/video/a.mp4', poster: '/video/a.webp', version: 1 }],
    services: [
      {
        id: 's',
        media: [{ type: 'video', src: '/video/a.mp4', poster: '/video/a.webp', version: 1 }],
      },
    ],
    i18n: {
      es: { reels: { items: { a: {} } } },
      en: { reels: { items: { a: {} } } },
      pt: { reels: { items: { a: {} } } },
    },
  };
  assert.throws(() => removeReel(content, 'a'), /en uso/);
  replaceReel(content, 'a', { src: '/video/b.mp4', poster: '/video/b.webp', version: 3 });
  assert.equal(content.reels[0].src, '/video/b.mp4');
  assert.equal(content.services[0].media[0].src, '/video/b.mp4');
  assert.equal(content.services[0].media[0].version, 3);
});
