import { createHash } from 'node:crypto';
import { chmod, mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { homedir } from 'node:os';

export const DEFAULT_NETLIFY_SITE = 'diegotvisuals-portafolio.netlify.app';
export const MONTHLY_DEPLOY_LIMIT = 20;
const API = 'https://api.netlify.com/api/v1';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function configFile(env = process.env) {
  const base = env.LOCALAPPDATA || env.XDG_CONFIG_HOME || join(homedir(), '.config');
  return join(base, 'DiegotVisuals', 'studio-netlify.json');
}

function normalizeSite(value) {
  return String(value || DEFAULT_NETLIFY_SITE)
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');
}

function monthKey(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

function sha1(buffer) {
  return createHash('sha1').update(buffer).digest('hex');
}

async function walkFiles(dir) {
  let entries;
  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return [];
  }
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(full)).map((file) => join(entry.name, file)));
    } else if (entry.isFile()) {
      files.push(entry.name);
    }
  }
  return files;
}

export async function contentDigest(root) {
  const hash = createHash('sha1');
  const fixed = [
    'content/site.json',
    'content/works.json',
    'content/reels.json',
    'content/services.json',
    'content/best-works.json',
    'content/skills.json',
    'content/i18n/es.json',
    'content/i18n/en.json',
    'content/i18n/pt.json',
    'content/library.json',
    'index.html',
  ];
  for (const relativePath of fixed) {
    try {
      hash.update(relativePath).update('\0').update(await readFile(join(root, relativePath)));
    } catch {}
  }
  for (const dir of ['css', 'js']) {
    for (const relativePath of await walkFiles(join(root, dir))) {
      const full = join(root, dir, relativePath);
      hash.update(`${dir}/${relativePath}`).update('\0').update(await readFile(full));
    }
  }
  return hash.digest('hex');
}

function requiredFiles(value) {
  if (Array.isArray(value)) return value;
  if (Array.isArray(value?.files)) return value.files;
  return [];
}

async function readConfig(file) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    throw error;
  }
}

async function writeConfig(file, config) {
  await mkdir(dirname(file), { recursive: true });
  await writeFile(file, JSON.stringify(config, null, 2), 'utf8');
  try {
    await chmod(file, 0o600);
  } catch {}
}

async function readError(response) {
  const data = await response.json().catch(() => null);
  const message =
    data?.message ??
    data?.error ??
    (response.status === 401
      ? 'Token de Netlify inválido o sin permisos.'
      : `Netlify respondió ${response.status}.`);
  const error = new Error(message);
  error.status = response.status;
  return error;
}

async function apiFetch({
  fetchImpl = fetch,
  token,
  path,
  method = 'GET',
  body,
  headers = {},
  retries = 3,
}) {
  const url = path.startsWith('http') ? path : `${API}${path}`;
  for (let attempt = 0; attempt <= retries; attempt += 1) {
    const response = await fetchImpl(url, {
      method,
      headers: { authorization: `Bearer ${token}`, ...headers },
      body,
    });
    if (response.ok) return response;
    if ([429, 500, 502, 503].includes(response.status) && attempt < retries) {
      const retryAfter = Number(response.headers?.get?.('retry-after') ?? 2);
      await sleep(Math.min(Math.max(retryAfter, 1), 10) * 1000);
      continue;
    }
    throw await readError(response);
  }
  throw new Error('Netlify no respondió después de varios intentos.');
}

async function getDeploy({ fetchImpl, token, siteId, deployId }) {
  const response = await apiFetch({
    fetchImpl,
    token,
    path: `/sites/${encodeURIComponent(siteId)}/deploys/${encodeURIComponent(deployId)}`,
  });
  return response.json();
}

export async function connectNetlify({
  token,
  site = DEFAULT_NETLIFY_SITE,
  file = configFile(),
  fetchImpl = fetch,
  now = new Date(),
}) {
  const cleanToken = String(token || '').trim();
  if (!cleanToken) {
    const error = new Error('Falta el token de Netlify.');
    error.status = 400;
    throw error;
  }

  const slug = normalizeSite(site);
  let response;
  try {
    response = await apiFetch({
      fetchImpl,
      token: cleanToken,
      path: `/sites/${encodeURIComponent(slug)}`,
    });
  } catch (error) {
    if (error.status === 404) {
      error.message = `No encontré el sitio ${slug} con ese token. Revisa el nombre o el acceso.`;
    }
    throw error;
  }

  const data = await response.json();
  if (!data?.id) throw new Error('Netlify no devolvió un ID de sitio válido.');

  const previous = await readConfig(file);
  await writeConfig(file, {
    token: cleanToken,
    site: {
      id: data.id,
      name: data.name || slug,
      url: data.ssl_url || data.url || `https://${slug}`,
    },
    siteInput: slug,
    connectedAt: now.toISOString(),
    usage:
      previous.usage?.month === monthKey(now)
        ? previous.usage
        : { month: monthKey(now), count: 0 },
    publishedDigest: previous.publishedDigest ?? null,
    publishedAt: previous.publishedAt ?? null,
    lastDeploy: previous.lastDeploy ?? null,
  });

  return getNetlifyStatus({ file, fetchImpl, now });
}

export async function clearNetlify({ file = configFile() } = {}) {
  await rm(file, { force: true });
  return getNetlifyStatus({ file });
}

export async function getNetlifyStatus({
  file = configFile(),
  fetchImpl = fetch,
  now = new Date(),
  root = null,
} = {}) {
  const month = monthKey(now);
  let config;
  try {
    config = await readConfig(file);
  } catch (error) {
    return {
      configured: false,
      site: null,
      siteInput: DEFAULT_NETLIFY_SITE,
      limit: MONTHLY_DEPLOY_LIMIT,
      used: 0,
      remaining: MONTHLY_DEPLOY_LIMIT,
      month,
      source: 'none',
      error: `No se pudo leer la configuración local: ${error.message}`,
      outdated: null,
      externalDeploy: false,
      publishedAt: null,
      lastDeploy: null,
    };
  }

  if (!config.token || !config.site?.id) {
    return {
      configured: false,
      site: null,
      siteInput: config.siteInput || DEFAULT_NETLIFY_SITE,
      limit: MONTHLY_DEPLOY_LIMIT,
      used: 0,
      remaining: MONTHLY_DEPLOY_LIMIT,
      month,
      source: 'none',
      error: null,
      outdated: null,
      externalDeploy: false,
      publishedAt: config.publishedAt ?? null,
      lastDeploy: config.lastDeploy ?? null,
    };
  }

  let used = config.usage?.month === month ? Number(config.usage.count) || 0 : 0;
  let source = 'local';
  let error = null;
  let latestDeploy = null;

  try {
    const response = await apiFetch({
      fetchImpl,
      token: config.token,
      path: `/sites/${encodeURIComponent(config.site.id)}/deploys?per_page=100`,
    });
    const data = await response.json();
    const deploys = Array.isArray(data) ? data : data?.deploys ?? [];
    latestDeploy = deploys[0] ?? null;
    used = deploys.filter((deploy) => {
      if (!deploy?.created_at) return false;
      return monthKey(new Date(deploy.created_at)) === month;
    }).length;
    source = 'netlify';
  } catch (fetchError) {
    error = fetchError.message;
  }

  const publishedDigest = config.publishedDigest ?? null;
  const currentDigest = root ? await contentDigest(root).catch(() => null) : null;
  const externalDeploy = Boolean(
    config.lastDeploy?.id && latestDeploy?.id && latestDeploy.id !== config.lastDeploy.id
  );
  const outdated =
    !externalDeploy && publishedDigest && currentDigest
      ? currentDigest !== publishedDigest
      : null;

  return {
    configured: true,
    site: config.site,
    siteInput: config.siteInput || DEFAULT_NETLIFY_SITE,
    limit: MONTHLY_DEPLOY_LIMIT,
    used,
    remaining: Math.max(0, MONTHLY_DEPLOY_LIMIT - used),
    month,
    source,
    error,
    outdated,
    externalDeploy,
    publishedAt: config.publishedAt ?? null,
    lastDeploy: config.lastDeploy ?? null,
  };
}

async function buildManifest(distDir) {
  const files = [];

  async function walk(dir) {
    const entries = await readdir(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        await walk(full);
      } else if (entry.isFile()) {
        const buffer = await readFile(full);
        const relativePath = relative(distDir, full).split(sep).join('/');
        files.push({ path: `/${relativePath}`, sha1: sha1(buffer), file: full });
      }
    }
  }

  await walk(distDir);
  return files.sort((a, b) => a.path.localeCompare(b.path));
}

async function pollUntilReady({
  fetchImpl,
  token,
  siteId,
  deployId,
  initialRequired = [],
  deadline = Date.now() + 10 * 60 * 1000,
}) {
  let deploy = await getDeploy({ fetchImpl, token, siteId, deployId });
  let required = requiredFiles(deploy.required ?? initialRequired);

  while (!required.length && deploy.state !== 'ready') {
    if (deploy.state === 'error') {
      throw new Error(deploy.error_message || 'Netlify marcó el deploy como error.');
    }
    if (Date.now() > deadline) throw new Error('Netlify tardó demasiado en preparar el deploy.');
    await sleep(2000);
    deploy = await getDeploy({ fetchImpl, token, siteId, deployId });
    required = requiredFiles(deploy.required);
  }

  return { deploy, required };
}

async function pool(items, limit, worker) {
  let index = 0;
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const item = items[index];
      index += 1;
      await worker(item);
    }
  });
  await Promise.all(workers);
}

export async function listNetlifyDeploys({ file = configFile(), fetchImpl = fetch } = {}) {
  const config = await readConfig(file);
  if (!config.token || !config.site?.id) {
    const error = new Error('Configura el token de Netlify en Ajustes.');
    error.status = 400;
    throw error;
  }
  const response = await apiFetch({
    fetchImpl,
    token: config.token,
    path: `/sites/${encodeURIComponent(config.site.id)}/deploys?per_page=10`,
  });
  const data = await response.json();
  const list = Array.isArray(data) ? data : data?.deploys ?? [];
  return {
    deploys: list.map((deploy) => ({
      id: deploy.id,
      state: deploy.state ?? 'unknown',
      createdAt: deploy.created_at ?? null,
      context: deploy.context ?? deploy.deploy_context ?? 'production',
      url: deploy.deploy_url ?? deploy.url ?? null,
    })),
  };
}

export async function restoreNetlifyDeploy({
  file = configFile(),
  fetchImpl = fetch,
  deployId,
  now = new Date(),
} = {}) {
  if (typeof deployId !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(deployId)) {
    const error = new Error('Id de deploy inválido.');
    error.status = 400;
    throw error;
  }
  const config = await readConfig(file);
  if (!config.token || !config.site?.id) {
    const error = new Error('Configura el token de Netlify en Ajustes.');
    error.status = 400;
    throw error;
  }
  const response = await apiFetch({
    fetchImpl,
    token: config.token,
    method: 'POST',
    path: `/sites/${encodeURIComponent(config.site.id)}/deploys/${encodeURIComponent(deployId)}/restore`,
  });
  const created = await response.json().catch(() => ({}));
  let deploy = created?.id ? created : { id: deployId, state: 'ready' };
  const deadline = Date.now() + 10 * 60 * 1000;
  while (created?.id && deploy.state !== 'ready' && deploy.state !== 'error') {
    if (Date.now() > deadline) throw new Error('Netlify tardó demasiado en restaurar el deploy.');
    await new Promise((resolve) => setTimeout(resolve, 2000));
    deploy = await getDeploy({
      fetchImpl,
      token: config.token,
      siteId: config.site.id,
      deployId: created.id,
    });
  }
  if (deploy.state === 'error') {
    throw new Error(deploy.error_message || 'Netlify marcó la restauración como error.');
  }
  const nextConfig = {
    ...config,
    publishedDigest: null,
    publishedAt: null,
    lastDeploy: { id: deploy.id ?? deployId, at: now.toISOString(), url: config.site.url },
  };
  await writeConfig(file, nextConfig);
  return {
    deploy: { id: deploy.id ?? deployId, state: deploy.state ?? 'ready' },
    status: await getNetlifyStatus({ file, fetchImpl, now }),
  };
}

export async function deployToNetlify({
  root,
  file = configFile(),
  fetchImpl = fetch,
  now = new Date(),
  concurrency = 3,
  onPhase = () => {},
}) {
  const config = await readConfig(file);
  if (!config.token || !config.site?.id) {
    const error = new Error('Configura el token de Netlify en Ajustes antes de publicar.');
    error.status = 400;
    throw error;
  }

  const distDir = join(root, 'dist');
  try {
    await stat(distDir);
  } catch {
    const error = new Error('No existe dist/. Genera el build antes de publicar.');
    error.status = 400;
    throw error;
  }

  const files = await buildManifest(distDir);
  if (!files.length) throw new Error('dist/ está vacío.');
  onPhase('creando', 45, 'Creando deploy en Netlify…');

  const manifest = Object.fromEntries(files.map((fileEntry) => [fileEntry.path, fileEntry.sha1]));
  const createdResponse = await apiFetch({
    fetchImpl,
    token: config.token,
    path: `/sites/${encodeURIComponent(config.site.id)}/deploys`,
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ files: manifest, async: true }),
  });
  const created = await createdResponse.json();
  if (!created?.id) throw new Error('Netlify no devolvió un ID de deploy.');

  const deadline = Date.now() + 10 * 60 * 1000;
  const prepared = await pollUntilReady({
    fetchImpl,
    token: config.token,
    siteId: config.site.id,
    deployId: created.id,
    initialRequired: requiredFiles(created.required),
    deadline,
  });

  let { deploy, required } = prepared;
  if (required.length) {
    const bySha = new Map(files.map((fileEntry) => [fileEntry.sha1, fileEntry]));
    const uploads = required.map((digest) => {
      const fileEntry = bySha.get(digest);
      if (!fileEntry) throw new Error(`Netlify pidió un archivo que no está en dist: ${digest}`);
      return fileEntry;
    });

    let uploaded = 0;
    await pool(uploads, concurrency, async (fileEntry) => {
      uploaded += 1;
      onPhase(
        'subiendo',
        Math.min(90, 50 + Math.round((uploaded / uploads.length) * 40)),
        `Subiendo archivos (${uploaded}/${uploads.length})…`
      );
      const encodedPath = fileEntry.path.split('/').map(encodeURIComponent).join('/');
      const buffer = await readFile(fileEntry.file);
      await apiFetch({
        fetchImpl,
        token: config.token,
        path: `/deploys/${encodeURIComponent(created.id)}/files${encodedPath}`,
        method: 'PUT',
        headers: { 'content-type': 'application/octet-stream' },
        body: buffer,
      });
      // Respeta el límite general de 500 peticiones/minuto con margen.
      await sleep(400);
    });

    onPhase('esperando', 92, 'Esperando a Netlify…');
    while (deploy.state !== 'ready') {
      if (deploy.state === 'error') {
        throw new Error(deploy.error_message || 'Netlify marcó el deploy como error.');
      }
      if (Date.now() > deadline) throw new Error('Netlify tardó demasiado en publicar el deploy.');
      await sleep(2000);
      deploy = await getDeploy({
        fetchImpl,
        token: config.token,
        siteId: config.site.id,
        deployId: created.id,
      });
    }
  }

  if (deploy.state !== 'ready') {
    throw new Error(`El deploy quedó en estado ${deploy.state}.`);
  }

  const month = monthKey(now);
  const usedBefore = config.usage?.month === month ? Number(config.usage.count) || 0 : 0;
  const statusBefore = await getNetlifyStatus({ file, fetchImpl, now, root });
  const usedAfter = Math.max(usedBefore + 1, statusBefore.used);
  const publishedDigest = await contentDigest(root).catch(() => null);
  const nextConfig = {
    ...config,
    usage: { month, count: usedAfter },
    publishedDigest,
    publishedAt: now.toISOString(),
    lastDeploy: { id: created.id, at: now.toISOString(), url: config.site.url },
  };
  await writeConfig(file, nextConfig);

  return {
    deploy: {
      id: created.id,
      state: deploy.state,
      url: config.site.url,
      deployUrl: deploy.deploy_url ?? null,
    },
    status: {
      ...statusBefore,
      used: usedAfter,
      remaining: Math.max(0, MONTHLY_DEPLOY_LIMIT - usedAfter),
      outdated: false,
      externalDeploy: false,
      publishedAt: now.toISOString(),
      lastDeploy: nextConfig.lastDeploy,
    },
  };
}
