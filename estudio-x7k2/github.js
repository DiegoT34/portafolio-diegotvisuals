/**
 * Cliente de GitHub para el modo serverless del estudio.
 *
 * Cuando el estudio se abre desde GitHub Pages (sin servidor node), todo se
 * resuelve contra la API de GitHub: lectura de `content/`, commits vía Git
 * Data (blobs → tree → commit → ref) y subidas de archivos.
 *
 * El token (PAT) vive en localStorage (`dgv-gh-token`); sin token el estudio
 * funciona en solo lectura (el repo es público).
 */

const TOKEN_KEY = 'dgv-gh-token';

export function getToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? '';
  } catch {
    return '';
  }
}

export function setToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {}
}

/**
 * owner/repo desde la URL actual del estudio.
 * - Página de proyecto en Pages: /<repo>/studio/ (el owner vive en el dominio,
 *   <owner>.github.io).
 * - Cualquier otra ruta con /<owner>/<repo>/studio/ (p. ej. un clon local
 *   servido bajo esas rutas).
 */
export function repoFromLocation() {
  const path = location.pathname;
  if (location.hostname.endsWith('.github.io')) {
    const project = path.match(/^\/([^/]+)\/estudio-x7k2\/?$/);
    if (project) return { owner: location.hostname.split('.')[0], repo: project[1] };
  }
  const nested = path.match(/^\/([^/]+)\/([^/]+)\/estudio-x7k2\/?/);
  if (nested) return { owner: nested[1], repo: nested[2] };
  return null;
}

function toBase64(buffer) {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function fromBase64(base64) {
  const binary = atob(base64.replace(/\s/g, ''));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export function createGithub({ owner, repo }) {
  const root = `https://api.github.com/repos/${owner}/${repo}`;

  const headers = () => {
    const token = getToken();
    return {
      accept: 'application/vnd.github+json',
      'x-studio': 'diegotvisuals',
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    };
  };

  async function request(path, options = {}) {
    const response = await fetch(`${root}${path}`, { ...options, headers: { ...headers(), ...(options.headers ?? {}) } });
    if (response.ok) return response.json();
    let message = `GitHub respondió ${response.status}.`;
    try {
      const data = await response.json();
      if (data?.message) message = data.message;
    } catch {}
    if (response.status === 401) message = 'Token de GitHub inválido o expirado.';
    if (response.status === 404) message = `No encontrado: ${path}.`;
    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  const encodePath = (path) =>
    path
      .split('/')
      .map((part) => encodeURIComponent(part))
      .join('/');

  return {
    owner,
    repo,

    /** SHA del commit actual de master + árbol base para commits. */
    async head() {
      const ref = await request(`/git/refs/heads/master`);
      const commit = await request(`/git/commits/${ref.object.sha}`);
      return { sha: ref.object.sha, tree: commit.tree.sha };
    },

    /** Archivo de texto (JSON, HTML…) → { text, sha, size }. */
    async getText(path) {
      const data = await request(`/contents/${encodePath(path)}?ref=master`);
      return { text: new TextDecoder().decode(fromBase64(data.content ?? '')), sha: data.sha, size: data.size };
    },

    /** Archivo binario (imagen, video, PDF) → { bytes, sha, size }. */
    async getBinary(path) {
      const data = await request(`/contents/${encodePath(path)}?ref=master`);
      return { bytes: fromBase64(data.content ?? ''), sha: data.sha, size: data.size };
    },

    /** Lista una carpeta → entradas [{ name, path, size, sha, type }]. */
    async listDir(path) {
      const data = await request(`/contents/${encodePath(path)}?ref=master`);
      const list = Array.isArray(data) ? data : [];
      return list.map((entry) => ({
        name: entry.name,
        path: entry.path,
        size: entry.size ?? 0,
        sha: entry.sha ?? null,
        type: entry.type === 'dir' ? 'dir' : 'file',
      }));
    },

    /**
     * Commit multi-archivo atómico vía Git Data.
     * changes: [{ path, content: string | Uint8Array }] · deletes: [path]
     */
    async commit(message, changes = [], deletes = []) {
      const { sha: parent, tree: baseTree } = await this.head();
      const tree = [];
      for (const change of changes) {
        const body =
          typeof change.content === 'string'
            ? new TextEncoder().encode(change.content)
            : change.content;
        const blob = await request('/git/blobs', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ content: toBase64(body), encoding: 'base64' }),
        });
        tree.push({ path: change.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      for (const path of deletes) {
        tree.push({ path, mode: '100644', type: 'blob', sha: null });
      }
      const nextTree = await request('/git/trees', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ base_tree: baseTree, tree }),
      });
      const commit = await request('/git/commits', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ message, tree: nextTree.sha, parents: [parent] }),
      });
      await request('/git/refs/heads/master', {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sha: commit.sha }),
      });
      return { sha: commit.sha };
    },
  };
}