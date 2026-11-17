import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStudioServer } from '../scripts/studio/server.mjs';

test('las rutas del hero leen, suben y eligen de biblioteca', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-hero-route-'));
  await writeFile(
    join(root, 'index.html'),
    '<img src="/img/hero-reveal-1200.webp?v=9">'
  );

  const studio = await startStudioServer({
    root,
    port: 0,
    middleware: (req, res) => res.end('site'),
    deps: {
      readHeroRevealVersion: (html) => {
        assert.match(html, /hero-reveal-1200/);
        return 9;
      },
      saveHeroReveal: async ({ filename, buffer }) => {
        assert.equal(filename, 'fondo.png');
        assert.equal(buffer.toString(), 'abc');
        return { version: 10 };
      },
      saveHeroRevealFromLibrary: async ({ slug }) => {
        if (slug === 'no-existe') {
          const error = new Error('No existe');
          error.status = 404;
          throw error;
        }
        return { version: 11 };
      },
    },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const info = await fetch(`${base}/api/hero-reveal`);
    assert.equal(info.status, 200);
    assert.deepEqual(await info.json(), { version: 9 });

    const upload = await fetch(`${base}/api/hero-reveal`, {
      method: 'POST',
      headers: { 'x-filename': 'fondo.png' },
      body: 'abc',
    });
    assert.equal(upload.status, 200);
    assert.deepEqual(await upload.json(), { version: 10 });

    const fromLibrary = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: 'fondo' }),
    });
    assert.equal(fromLibrary.status, 200);
    assert.deepEqual(await fromLibrary.json(), { version: 11 });

    const missing = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug: 'no-existe' }),
    });
    assert.equal(missing.status, 404);

    const noSlug = await fetch(`${base}/api/hero-reveal/library`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({}),
    });
    assert.equal(noSlug.status, 400);

    const noFile = await fetch(`${base}/api/hero-reveal`, { method: 'POST' });
    assert.equal(noFile.status, 400);
  } finally {
    await studio.close();
  }
});
