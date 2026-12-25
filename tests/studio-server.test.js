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

test('sirve el estado de GitHub y el trabajo de publicación', async () => {
  const root = await fixture();
  const gitCalls = [];
  const execImpl = async (cmd, args) => {
    gitCalls.push(args.join(' '));
    const key = args.join(' ');
    if (key.startsWith('remote get-url')) {
      return { stdout: 'https://github.com/DiegoT34/portafolio-diegotvisuals.git\n' };
    }
    if (key.startsWith('log -1')) {
      return { stdout: 'abc1234\x1f2026-12-25T10:00:00Z\x1fsujeto de prueba\n' };
    }
    if (key.startsWith('status --porcelain')) return { stdout: '' };
    if (key.startsWith('rev-list')) return { stdout: '0\n' };
    return { stdout: '' };
  };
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
      execImpl,
      publishImpl: async () => ({ durationMs: 1, zipPath: 'publish/x.zip', bytes: 1, entries: 1 }),
    },
  });
  const base = `http://127.0.0.1:${studio.server.address().port}`;

  try {
    const statusResponse = await fetch(`${base}/api/github`);
    assert.equal(statusResponse.status, 200);
    const payload = await statusResponse.json();
    assert.equal(payload.configured, true);
    assert.equal(payload.repo, 'DiegoT34/portafolio-diegotvisuals');
    assert.equal(payload.site.url, 'https://diegot34.github.io/portafolio-diegotvisuals/');
    assert.equal(payload.actionsUrl, 'https://github.com/DiegoT34/portafolio-diegotvisuals/actions');
    assert.equal(payload.outdated, false);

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
      body: JSON.stringify({ dirtyKeys: [], status: { configured: false, error: 'sin remoto' } }),
    });
    const statusReport = await withStatus.json();
    assert.ok(statusReport.blocking.some((item) => item.id === 'no-remote'));

    const started = await fetch(`${base}/api/github/deploy/start`, { method: 'POST' });
    assert.equal(started.status, 200);
    const { id } = await started.json();
    const deployStatus = await fetch(`${base}/api/github/deploy/status?id=${id}`);
    assert.equal(deployStatus.status, 200);
    assert.ok((await deployStatus.json()).phase);
    const missing = await fetch(`${base}/api/github/deploy/status?id=nope`);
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
