import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  DEFAULT_NETLIFY_SITE,
  clearNetlify,
  connectNetlify,
  contentDigest,
  deployToNetlify,
  getNetlifyStatus,
  listNetlifyDeploys,
  restoreNetlifyDeploy,
} from '../scripts/studio/netlify.mjs';

const now = new Date('2026-11-16T12:00:00Z');
const sha1 = (value) => createHash('sha1').update(value).digest('hex');

function response(status, body, headers = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
    headers: { get: (key) => headers[String(key).toLowerCase()] ?? null },
  };
}

async function configPath() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-netlify-'));
  return join(root, 'netlify.json');
}

function siteResponse() {
  return response(200, {
    id: 'site-1',
    name: 'diegotvisuals-portafolio',
    ssl_url: 'https://diegotvisuals-portafolio.netlify.app',
  });
}

test('conecta el sitio con el token y no devuelve el token', async () => {
  const file = await configPath();
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.includes('/sites/diegotvisuals-portafolio.netlify.app')) return siteResponse();
    if (url.includes('/deploys?per_page=100')) return response(200, []);
    throw new Error(`URL inesperada: ${url}`);
  };

  const status = await connectNetlify({
    token: 'secret-token',
    site: DEFAULT_NETLIFY_SITE,
    file,
    fetchImpl,
    now,
  });

  assert.equal(status.configured, true);
  assert.equal(status.site.id, 'site-1');
  assert.equal(status.site.url, 'https://diegotvisuals-portafolio.netlify.app');
  assert.equal(status.used, 0);
  assert.equal(status.remaining, 20);
  assert.equal('token' in status, false);

  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.token, 'secret-token');
  assert.ok(calls.some((call) => call.options.headers.authorization === 'Bearer secret-token'));
});

test('cuenta los deploys del mes del sitio y calcula las restantes', async () => {
  const file = await configPath();
  let deployList = [
    { id: 'a', created_at: '2026-11-02T10:00:00Z', state: 'ready' },
    { id: 'b', created_at: '2026-11-15T10:00:00Z', state: 'ready' },
    { id: 'c', created_at: '2026-10-31T10:00:00Z', state: 'ready' },
  ];
  const fetchImpl = async (url) => {
    if (url.includes('/sites/diegotvisuals-portafolio.netlify.app')) return siteResponse();
    if (url.includes('/deploys?per_page=100')) return response(200, deployList);
    throw new Error(`URL inesperada: ${url}`);
  };

  await connectNetlify({ token: 'secret-token', file, fetchImpl, now });
  const status = await getNetlifyStatus({ file, fetchImpl, now });
  assert.equal(status.used, 2);
  assert.equal(status.remaining, 18);
  assert.equal(status.source, 'netlify');

  deployList = [];
  const fallback = await getNetlifyStatus({ file, fetchImpl, now });
  assert.equal(fallback.used, 0);
});

test('publica por digest, sube solo lo requerido y actualiza el contador', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-deploy-'));
  const dist = join(root, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'index.html'), '<h1>hola</h1>');
  await writeFile(join(dist, 'assets', 'app.js'), 'console.log(1)');
  const file = join(root, 'netlify.json');
  await writeFile(
    file,
    JSON.stringify({
      token: 'secret-token',
      site: {
        id: 'site-1',
        name: 'diegotvisuals-portafolio',
        url: 'https://diegotvisuals-portafolio.netlify.app',
      },
      siteInput: DEFAULT_NETLIFY_SITE,
      usage: { month: '2026-11', count: 0 },
    })
  );

  const indexSha = sha1('<h1>hola</h1>');
  let uploaded = false;
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (url.endsWith('/sites/site-1/deploys') && options.method === 'POST') {
      const body = JSON.parse(options.body);
      assert.equal(body.async, true);
      assert.equal(body.files['/index.html'], indexSha);
      return response(200, { id: 'deploy-1', state: 'preparing' });
    }
    if (url.endsWith('/sites/site-1/deploys/deploy-1')) {
      return response(
        200,
        uploaded
          ? { id: 'deploy-1', state: 'ready' }
          : { id: 'deploy-1', state: 'prepared', required: [indexSha] }
      );
    }
    if (url.includes('/deploys/deploy-1/files/index.html')) {
      assert.equal(options.method, 'PUT');
      assert.equal(options.headers['content-type'], 'application/octet-stream');
      uploaded = true;
      return response(200, {});
    }
    if (url.includes('/deploys?per_page=100')) {
      return response(
        200,
        uploaded ? [{ id: 'deploy-1', created_at: now.toISOString(), state: 'ready' }] : []
      );
    }
    throw new Error(`URL inesperada: ${url}`);
  };

  const result = await deployToNetlify({ root, file, fetchImpl, now });
  assert.equal(result.deploy.id, 'deploy-1');
  assert.equal(result.deploy.state, 'ready');
  assert.equal(result.status.used, 1);
  assert.equal(result.status.remaining, 19);
  assert.ok(calls.some((call) => call.url.includes('/deploys/deploy-1/files/index.html')));

  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.usage.count, 1);
  assert.equal(saved.lastDeploy.id, 'deploy-1');
  assert.match(saved.publishedDigest, /^[a-f0-9]{40}$/);
  assert.ok(saved.publishedAt);
});

test('rechaza un token inválido y permite desconectar', async () => {
  const file = await configPath();
  const fetchImpl = async () => response(401, { message: 'invalid token' });
  await assert.rejects(
    () => connectNetlify({ token: 'bad', file, fetchImpl, now }),
    /inválido|permisos|invalid/i
  );

  const status = await getNetlifyStatus({ file, fetchImpl, now });
  assert.equal(status.configured, false);
  assert.equal(status.remaining, 20);

  await connectNetlify({
    token: 'secret-token',
    file,
    fetchImpl: async (url) => {
      if (url.includes('/sites/')) return siteResponse();
      return response(200, []);
    },
    now,
  });
  await clearNetlify({ file });
  const cleared = await getNetlifyStatus({ file, fetchImpl, now });
  assert.equal(cleared.configured, false);
});

test('marca cambios sin publicar comparando el digest', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-digest-'));
  await mkdir(join(root, 'content', 'i18n'), { recursive: true });
  await mkdir(join(root, 'css'), { recursive: true });
  await mkdir(join(root, 'js'), { recursive: true });
  await writeFile(join(root, 'content', 'site.json'), '{"name":"A"}');
  await writeFile(join(root, 'content', 'works.json'), '{"items":[]}');
  await writeFile(join(root, 'content', 'library.json'), '{"images":[]}');
  await writeFile(join(root, 'index.html'), '<html></html>');
  await writeFile(join(root, 'css', 'base.css'), 'body{}');
  await writeFile(join(root, 'js', 'main.js'), 'console.log(1)');

  const digest = await contentDigest(root);
  const file = join(root, 'netlify.json');
  await writeFile(
    file,
    JSON.stringify({
      token: 'secret-token',
      site: { id: 'site-1', name: 'x', url: 'https://x' },
      siteInput: 'x',
      usage: { month: '2026-11', count: 0 },
      publishedDigest: digest,
      publishedAt: now.toISOString(),
      lastDeploy: { id: 'studio-1', at: now.toISOString(), url: 'https://x' },
    })
  );
  let deployList = [{ id: 'studio-1', created_at: now.toISOString(), state: 'ready' }];
  const fetchImpl = async (url) => {
    if (url.includes('/deploys?per_page=100')) return response(200, deployList);
    throw new Error(`URL inesperada: ${url}`);
  };

  const published = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(published.outdated, false);
  assert.equal(published.publishedAt, now.toISOString());

  await writeFile(join(root, 'content', 'site.json'), '{"name":"B"}');
  const changed = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(changed.outdated, true);

  deployList = [{ id: 'drop-1', created_at: now.toISOString(), state: 'ready' }];
  const external = await getNetlifyStatus({ file, fetchImpl, now, root });
  assert.equal(external.outdated, null);
  assert.equal(external.externalDeploy, true);
});

test('listNetlifyDeploys devuelve sólo datos públicos del historial', async () => {
  const file = await configPath();
  await connectNetlify({
    token: 'token-de-prueba',
    file,
    fetchImpl: async () => siteResponse(),
  });
  const deploys = [
    {
      id: 'd2',
      state: 'ready',
      created_at: now.toISOString(),
      deploy_url: 'https://d2.netlify.app',
      context: 'production',
    },
    { id: 'd1', state: 'error', created_at: now.toISOString(), url: 'https://d1.netlify.app' },
  ];
  const history = await listNetlifyDeploys({ file, fetchImpl: async () => response(200, deploys) });
  assert.deepEqual(
    history.deploys.map((item) => item.id),
    ['d2', 'd1']
  );
  assert.equal(history.deploys[0].state, 'ready');
  assert.equal(history.deploys[0].context, 'production');
  assert.ok(!JSON.stringify(history).includes('token-de-prueba'));
});

test('restoreNetlifyDeploy actualiza lastDeploy y borra publishedDigest', async () => {
  const file = await configPath();
  await connectNetlify({
    token: 'token-de-prueba',
    file,
    fetchImpl: async () => siteResponse(),
  });
  const result = await restoreNetlifyDeploy({
    file,
    deployId: 'deploy-antiguo',
    now,
    fetchImpl: async (url) =>
      url.endsWith('/restore')
        ? response(200, { id: 'restore-1', state: 'ready' })
        : response(200, [{ id: 'restore-1', created_at: now.toISOString(), state: 'ready' }]),
  });
  assert.equal(result.deploy.id, 'restore-1');
  assert.equal(result.status.outdated, null);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.lastDeploy.id, 'restore-1');
  assert.equal(saved.publishedDigest, null);
  assert.equal(saved.publishedAt, null);
});
