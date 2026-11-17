import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { startStudioServer } from '../scripts/studio/server.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-server-'));
  await cp('content', join(root, 'content'), { recursive: true });
  await cp('assets/cv', join(root, 'assets', 'cv'), { recursive: true });
  return root;
}

test('sirve contenido, guarda y rechaza orígenes externos', async () => {
  const root = await fixture();
  const studio = await startStudioServer({
    root,
    port: 0,
    middleware: (req, res) => res.end('site'),
    deps: { fileExists: () => true },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const response = await fetch(`${base}/api/content`);
    assert.equal(response.status, 200);
    const payload = await response.json();
    assert.equal(payload.content.site.email, 'diegotvisuals@gmail.com');
    const source = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
    assert.ok(payload.library.images.length > 0);
    assert.equal(payload.library.images.length, source.images.length);

    const saved = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        changes: { site: { ...payload.content.site, email: 'nuevo@ejemplo.com' } },
        baseHashes: payload.hashes,
      }),
    });
    assert.equal(saved.status, 200);
    const result = await saved.json();
    assert.ok(result.hashes['content/site.json']);

    const invalid = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        changes: { site: { ...payload.content.site, email: 'roto' } },
        baseHashes: result.hashes,
      }),
    });
    assert.equal(invalid.status, 422);

    const evil = await fetch(`${base}/api/content`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', origin: 'http://evil.example' },
      body: '{}',
    });
    assert.equal(evil.status, 403);

    assert.equal(studio.server.address().address, '127.0.0.1');
  } finally {
    await studio.close();
  }
});

test('sirve el historial de Netlify sin exponer el token', async () => {
  const root = await fixture();
  const netlifyFile = join(root, 'netlify.json');
  await writeFile(
    netlifyFile,
    JSON.stringify({ token: 'token-de-prueba', site: { id: 'site-1', name: 'prueba', url: 'https://prueba.netlify.app' } })
  );
  const response = (body) => ({
    ok: true,
    status: 200,
    json: async () => body,
    headers: { get: () => null },
  });
  const studio = await startStudioServer({
    root,
    port: 0,
    middleware: (req, res) => res.end('site'),
    deps: {
      fileExists: () => true,
      netlifyFile,
      netlifyFetch: async () => response([]),
    },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const history = await fetch(`${base}/api/netlify/deploys`);
    assert.equal(history.status, 200);
    const payload = await history.json();
    assert.deepEqual(payload.deploys, []);
    assert.equal(JSON.stringify(payload).includes('token-de-prueba'), false);

    const restore = await fetch(`${base}/api/netlify/restore`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ deployId: '' }),
    });
    assert.equal(restore.status, 400);

    const preflight = await fetch(`${base}/api/preflight`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dirtyKeys: ['works'] }),
    });
    assert.equal(preflight.status, 200);
    const report = await preflight.json();
    assert.ok(report.blocking.some((item) => item.id === 'unsaved'));
    assert.ok(Array.isArray(report.warnings));
    assert.ok(Array.isArray(report.info));

    const withStatus = await fetch(`${base}/api/preflight`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dirtyKeys: [], status: { configured: false, remaining: 0, limit: 20 } }),
    });
    const statusReport = await withStatus.json();
    assert.ok(statusReport.blocking.some((item) => item.id === 'no-token'));

    const started = await fetch(`${base}/api/netlify/deploy/start`, { method: 'POST' });
    assert.equal(started.status, 200);
    const { id } = await started.json();
    const status = await fetch(`${base}/api/netlify/deploy/status?id=${id}`);
    assert.equal(status.status, 200);
    assert.ok((await status.json()).phase);
    const missing = await fetch(`${base}/api/netlify/deploy/status?id=nope`);
    assert.equal(missing.status, 404);

    const compare = await fetch(`${base}/api/backups/compare`);
    assert.equal(compare.status, 400);

    const aiFile = join(root, 'ai.json');
    const aiStudio = await startStudioServer({
      root,
      port: 0,
      middleware: (req, res) => res.end('site'),
      deps: {
        fileExists: () => true,
        aiFile,
        aiFetch: async () => response({ translations: [{ text: 'Hello' }] }),
      },
    });
    const aiBase = `http://127.0.0.1:${aiStudio.server.address().port}`;
    try {
      const statusOff = await (await fetch(`${aiBase}/api/ai/status`)).json();
      assert.equal(statusOff.configured, false);
      assert.equal('key' in statusOff, false);
      const connected = await fetch(`${aiBase}/api/ai/connect`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ key: 'secreta' }),
      });
      assert.equal(connected.status, 200);
      const translated = await fetch(`${aiBase}/api/ai/translate`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ texts: ['Hola'], target: 'EN' }),
      });
      assert.equal(translated.status, 200);
      assert.deepEqual((await translated.json()).translations, ['Hello']);
    } finally {
      await aiStudio.close();
    }
  } finally {
    await studio.close();
  }
});
