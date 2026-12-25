import { enqueue } from './upload-queue.js';
import { createGithubBackend } from './backend-github.js';

async function request(url, options = {}) {
  const response = await fetch(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error(data.error ?? `Error ${response.status}`);
    error.status = response.status;
    error.code = data.code;
    error.errors = data.errors;
    throw error;
  }
  return data;
}

const upload = (type, label, run) => enqueue({ label, type, run });

/** Backend HTTP: el estudio corre con su servidor node local. */
const httpBackend = {
  mode: 'server',
  load: () => request('/api/content'),
  save: (changes, baseHashes) =>
    request('/api/content', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ changes, baseHashes }),
    }),
  uploadImage(file) {
    return upload('foto', file.name, () =>
      request('/api/upload?kind=image', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  deleteLibrary: (slug) =>
    request('/api/library/delete', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug }),
    }),
  uploadVideo(file) {
    return upload('video', file.name, () =>
      request('/api/upload?kind=video', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  uploadPortrait(file) {
    return upload('retrato', file.name, () =>
      request('/api/portrait', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  uploadCv(file, lang) {
    return upload('cv', `${file.name} (${lang.toUpperCase()})`, () =>
      request(`/api/upload?kind=cv&lang=${lang}`, {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  regenerateQr(url) {
    return request('/api/qr', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  },
  backups: () => request('/api/backups'),
  compareBackup: (id) => request(`/api/backups/compare?id=${encodeURIComponent(id)}`),
  restoreBackup: (id) =>
    request('/api/backups/restore', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
  trash: () => request('/api/trash'),
  restoreTrash: (id) =>
    request('/api/trash/restore', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ id }),
    }),
  emptyTrash: () => request('/api/trash/empty', { method: 'POST' }),
  diagnostics: () => request('/api/diagnostics'),
  cleanMedia: () => request('/api/media/clean', { method: 'POST' }),
  refreshLibrary: () => request('/api/library/refresh', { method: 'POST' }),
  revealProject: () => request('/api/reveal-project', { method: 'POST' }),
  check: () => request('/api/check', { method: 'POST' }),
  build: () => request('/api/build', { method: 'POST' }),
  reveal: (name) =>
    request('/api/reveal', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
    }),
  startPreview: () => request('/api/preview/start', { method: 'POST' }),
  stopPreview: () => request('/api/preview/stop', { method: 'POST' }),
  heroRevealInfo: () => request('/api/hero-reveal'),
  uploadHeroReveal(file) {
    return upload('hero', file.name, () =>
      request('/api/hero-reveal', {
        method: 'POST',
        headers: { 'x-filename': encodeURIComponent(file.name) },
        body: file,
      })
    );
  },
  heroRevealFromLibrary(slug) {
    return request('/api/hero-reveal/library', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ slug }),
    });
  },
  githubStatus: () => request('/api/github'),
  preflight: (dirtyKeys = [], status = null) =>
    request('/api/preflight', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ dirtyKeys, status }),
    }),
  githubDeploy: () => request('/api/github/deploy', { method: 'POST' }),
  githubDeployStart: () => request('/api/github/deploy/start', { method: 'POST' }),
  githubDeployStatus: (id) =>
    request(`/api/github/deploy/status?id=${encodeURIComponent(id)}`),
  aiStatus: () => request('/api/ai/status'),
  aiConnect: (key) =>
    request('/api/ai/connect', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ key }),
    }),
  aiDisconnect: () => request('/api/ai/disconnect', { method: 'POST' }),
  aiTranslate: (texts, target) =>
    request('/api/ai/translate', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ texts, target }),
    }),
};

let backend = null;

/**
 * Elige el backend al arrancar el estudio:
 * - con servidor node (`/api/content` responde JSON) → modo local completo;
 * - sin servidor (estudio serverless en GitHub Pages) → API de GitHub.
 */
export async function initBackend() {
  if (backend) return backend;
  try {
    const response = await fetch('/api/content', { headers: { accept: 'application/json' } });
    if (response.ok && (response.headers.get('content-type') ?? '').includes('json')) {
      backend = httpBackend;
    }
  } catch {
    // Sin servidor: se usará el backend de GitHub.
  }
  if (!backend) backend = createGithubBackend();
  return backend;
}

/** Fachada: delega en el backend elegido por initBackend(). */
export const api = new Proxy(
  {},
  {
    get(_target, property) {
      if (property === 'mode') return backend?.mode ?? null;
      if (property === 'then') return undefined;
      if (typeof property !== 'string') return undefined;
      return (...args) => {
        if (!backend) throw new Error('El estudio aún no inicializa su backend.');
        return backend[property](...args);
      };
    },
  }
);
