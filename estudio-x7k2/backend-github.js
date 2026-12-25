/**
 * Backend GitHub del estudio (modo serverless).
 *
 * Implementa la misma superficie de métodos que `api.js` contra el servidor
 * node, pero usando la API de GitHub + el navegador:
 * - Lectura/escritura de `content/` vía API (o archivos servidos sin token).
 * - Guardar y publicar = commit vía Git Data → GitHub Actions recompila.
 * - Imágenes/retratos/hero con canvas; vídeos con ffmpeg.wasm; QR con CDN.
 *
 * Funciones solo locales (ZIP, vista previa compilada, copias .backups,
 * npm test) avisan con un error claro.
 */
import { createGithub, getToken, setToken, repoFromLocation } from './github.js';
import {
  sha256Hex,
  readBytes,
  probeImage,
  encodeVariant,
  encodeCover,
  compressVideo,
  videoPoster,
  renderInstagramQr,
  supportsAvif,
} from './media-browser.js';
import { validateContent } from '../scripts/studio/validate.mjs';
import { buildPreflight } from '../scripts/studio/preflight.mjs';

const FILES = {
  site: 'content/site.json',
  works: 'content/works.json',
  reels: 'content/reels.json',
  services: 'content/services.json',
  bestWorks: 'content/best-works.json',
  skills: 'content/skills.json',
};
const LANGS = ['es', 'en', 'pt'];
const WIDTHS = [480, 1000, 1600];
const FORMATS = ['avif', 'webp'];
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const TRASH = 'content/.trash';
const ORIGINALS = 'FOTOS PARA LA GALERIA DE IMAGENES';
const HERO_SIZES = [
  { width: 1200, height: 800 },
  { width: 2000, height: 1333 },
];
const CV_NAMES = {
  es: 'CV-DIEGOTVISUALS.pdf',
  en: 'CV-DIEGOTVISUALS-EN.pdf',
  pt: 'CV-DIEGOTVISUALS-PT.pdf',
};
const DEEPL_KEY = 'dgv-deepl-key';
const ENDPOINT_FREE = 'https://api-free.deepl.com/v2/translate';
const ENDPOINT_PAID = 'https://api.deepl.com/v2/translate';
const LOCAL_ONLY = 'Solo en el estudio local (node).';

// --- helpers puros (copias de paths.mjs, que usa node:path) ---

function slugify(value) {
  return String(value)
    .trim()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp|mp4|mov|webm|pdf)$/i, '')
    .replace(/&/g, 'y')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function uniqueSlug(base, taken) {
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) suffix += 1;
  return `${base}-${suffix}`;
}

function timestamp(date = new Date()) {
  const pad = (value) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}-${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`;
}

async function hashValue(value) {
  return sha256Hex(new TextEncoder().encode(JSON.stringify(value)));
}

// --- backend ---

export function createGithubBackend() {
  const repo = repoFromLocation();
  const github = repo ? createGithub(repo) : null;
  const siteBase = new URL('../', location.href).href;
  const jobs = new Map();
  let lastLibrary = { images: [] };

  function requireGithub() {
    if (!github) {
      const error = new Error('El estudio no detectó owner/repo en la URL (se espera /<owner>/<repo>/studio/).');
      error.status = 400;
      throw error;
    }
    return github;
  }

  /** Lectura de texto: API con token (siempre fresca) o archivo servido. */
  async function readText(path) {
    if (getToken()) {
      try {
        return (await requireGithub().getText(path)).text;
      } catch (error) {
        if (error.status === 404) return null;
        throw error;
      }
    }
    try {
      const response = await fetch(siteBase + path);
      if (!response.ok) return null;
      return await response.text();
    } catch {
      return null;
    }
  }

  async function readJson(path, fallback) {
    const text = await readText(path);
    if (text === null) return fallback;
    try {
      return JSON.parse(text);
    } catch {
      throw Object.assign(new Error(`JSON inválido en ${path}.`), { code: 'INVALID_JSON', status: 500 });
    }
  }

  async function readContent() {
    const content = {
      manifest: await readJson('content/manifest.json', {}),
      site: await readJson('content/site.json', {}),
      works: await readJson('content/works.json', {}),
      reels: await readJson('content/reels.json', []),
      services: await readJson('content/services.json', []),
      bestWorks: await readJson('content/best-works.json', []),
      skills: await readJson('content/skills.json', {}),
      i18n: {},
    };
    for (const lang of LANGS) {
      content.i18n[lang] = await readJson(`content/i18n/${lang}.json`, {});
    }
    const library = await readJson('content/library.json', { images: [] });
    const hashes = {};
    for (const file of [...Object.values(FILES), ...LANGS.map((lang) => `content/i18n/${lang}.json`)]) {
      hashes[file] = await hashValue(await readJson(file, {}));
    }
    return { content, hashes, library };
  }

  function flattenChanges(changes) {
    const files = {};
    Object.entries(changes).forEach(([key, value]) => {
      if (key === 'i18n') {
        LANGS.forEach((lang) => {
          files[`content/i18n/${lang}.json`] = value[lang];
        });
        return;
      }
      if (!FILES[key]) throw new Error(`Colección desconocida: ${key}`);
      files[FILES[key]] = value;
    });
    return files;
  }

  async function fileExists(publicPath) {
    if (!publicPath || !publicPath.startsWith('/')) return true;
    if (!/^\/(cv|img|video)\//.test(publicPath)) return true;
    try {
      const response = await fetch(siteBase + publicPath.slice(1), { method: 'HEAD' });
      return response.ok;
    } catch {
      return false;
    }
  }

  const backend = {
    mode: 'github',
    repo: repo ? `${repo.owner}/${repo.repo}` : null,

    async load() {
      const { content, hashes, library } = await readContent();
      lastLibrary = library;
      return { content, hashes, library };
    },

    async save(changes, baseHashes) {
      const current = await readContent();
      lastLibrary = current.library;
      const merged = structuredClone(current.content);
      for (const [key, value] of Object.entries(changes)) merged[key] = value;

      const { errors } = validateContent({ content: merged, library: current.library, fileExists });
      if (errors.length) {
        const error = new Error('Contenido inválido.');
        error.code = 'VALIDATION';
        error.errors = errors;
        throw error;
      }

      const files = flattenChanges(changes);
      for (const file of Object.keys(files)) {
        if (baseHashes?.[file] && baseHashes[file] !== current.hashes[file]) {
          const error = new Error(`El archivo ${file} cambió por fuera.`);
          error.code = 'CONFLICT';
          error.file = file;
          throw error;
        }
        if (baseHashes?.[file] === undefined) {
          const error = new Error(`Falta el hash base de ${file}.`);
          error.code = 'CONFLICT';
          error.file = file;
          throw error;
        }
      }

      const gh = requireGithub();
      const now = new Date();
      const message = `content: ${Object.keys(files).map((file) => file.replace('content/', '').replace('.json', '')).join(', ')} · ${now.toISOString().slice(0, 16).replace('T', ' ')}`;
      await gh.commit(
        message,
        Object.entries(files).map(([path, value]) => ({ path, content: JSON.stringify(value, null, 2) }))
      );

      const hashes = {};
      for (const [file, value] of Object.entries(files)) {
        hashes[file] = await hashValue(value);
      }
      return { hashes, backupId: null };
    },

    async githubStatus() {
      if (!repo) {
        return {
          configured: false,
          repo: null,
          owner: null,
          site: null,
          actionsUrl: null,
          lastCommit: null,
          dirty: false,
          ahead: 0,
          outdated: null,
          error: 'URL sin /<owner>/<repo>/studio/: el estudio serverless se abre desde GitHub Pages.',
        };
      }
      const gh = createGithub(repo);
      let lastCommit = null;
      let error = null;
      try {
        const ref = await gh.head();
        const commit = await fetch(`https://api.github.com/repos/${repo.owner}/${repo.repo}/git/commits/${ref.sha}`, {
          headers: { accept: 'application/vnd.github+json' },
        }).then((response) => response.json());
        lastCommit = {
          sha: ref.sha,
          at: commit.commit?.author?.date ?? commit.author?.date ?? null,
          subject: commit.commit?.message?.split('\n')[0] ?? commit.message?.split('\n')[0] ?? '',
        };
      } catch (fetchError) {
        error = fetchError.message;
      }
      return {
        configured: true,
        repo: `${repo.owner}/${repo.repo}`,
        owner: repo.owner,
        site: { url: `https://${repo.owner.toLowerCase()}.github.io/${repo.repo}/` },
        actionsUrl: `https://github.com/${repo.owner}/${repo.repo}/actions`,
        lastCommit,
        dirty: false,
        ahead: 0,
        // En el modo serverless cada Guardar commitea: no hay "sin publicar".
        outdated: lastCommit ? false : null,
        error,
      };
    },

    async preflight(dirtyKeys = [], status = null) {
      const { content, library } = await readContent();
      return buildPreflight({ content, library, status: status ?? {}, dirtyKeys, fileExists });
    },

    async check() {
      const { content, library } = await readContent();
      const validation = validateContent({ content, library, fileExists });
      return {
        ...validation,
        tests: { ok: true, stdout: 'npm test solo corre en el estudio local.', stderr: '' },
      };
    },

    async diagnostics() {
      const avif = await supportsAvif();
      return {
        node: 'navegador',
        platform: navigator.platform || 'web',
        arch: '',
        ffmpeg: true,
        ffprobe: true,
        avif,
        cwd: repo ? `${repo.owner}/${repo.repo}` : '',
      };
    },

    revealProject() {
      if (repo) window.open(`https://github.com/${repo.owner}/${repo.repo}`, '_blank', 'noopener');
    },

    reveal() {
      this.revealProject();
    },

    build() {
      throw new Error(`Generar ZIP: ${LOCAL_ONLY}`);
    },

    startPreview() {
      throw new Error(`Vista previa compilada: ${LOCAL_ONLY}`);
    },

    stopPreview() {
      return { stopped: true };
    },

    backups() {
      return { items: [], note: `Las copias (.backups) son locales. El historial completo vive en GitHub.` };
    },

    compareBackup() {
      throw new Error(`Comparar copias: ${LOCAL_ONLY}`);
    },

    restoreBackup() {
      throw new Error(`Restaurar copia: ${LOCAL_ONLY}`);
    },

    // --- medios ---

    async uploadImage(file) {
      if (!IMAGE_EXT.test(file.name)) throw new Error('Formato de imagen no admitido.');
      if (file.size > 80 * 1024 * 1024) throw new Error('La imagen supera 80 MB.');
      const gh = requireGithub();
      const bytes = await readBytes(file);
      const hash = await sha256Hex(bytes);
      const library = await readJson('content/library.json', { images: [] });
      const duplicate = library.images.find((image) => image.sha256 === hash);
      if (duplicate) {
        const error = new Error(
          `Ya existe esta imagen en la biblioteca: ${duplicate.file} (${duplicate.slug}).`
        );
        error.code = 'DUPLICATE';
        error.status = 409;
        throw error;
      }

      const extension = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();
      const base = slugify(file.name) || 'imagen';
      let taken = new Set();
      try {
        taken = new Set(
          (await gh.listDir(ORIGINALS)).filter((entry) => entry.type === 'file').map((entry) => entry.name)
        );
      } catch {}
      let safeName = `${base}${extension}`;
      let suffix = 2;
      while (taken.has(safeName)) safeName = `${base}-${suffix++}${extension}`;
      const slug = uniqueSlug(slugify(safeName), new Set(library.images.map((image) => image.slug)));

      const { width, height } = await probeImage(file);
      const entry = {
        slug,
        file: safeName,
        w: width,
        h: height,
        widths: WIDTHS,
        formats: FORMATS,
        size: file.size,
        mtimeMs: Date.now(),
        sha256: hash,
      };
      const images = [...library.images, entry];

      const changes = [
        { path: `${ORIGINALS}/${safeName}`, content: bytes },
        { path: 'content/library.json', content: JSON.stringify({ images }, null, 2) },
      ];
      for (const variantWidth of WIDTHS) {
        for (const format of FORMATS) {
          const blob = await encodeVariant(file, variantWidth, format);
          changes.push({
            path: `assets/img/works/${slug}-${variantWidth}.${format}`,
            content: await readBytes(blob),
          });
        }
      }
      await gh.commit(`media: foto ${safeName}`, changes);
      lastLibrary = { images };
      return entry;
    },

    async deleteLibrary(slug) {
      const { content } = await readContent();
      const usages = findUsages(content, slug);
      if (usages.length) {
        const error = new Error(
          `La imagen ${slug} está en uso: ${usages.map((usage) => `${usage.type}:${usage.id}`).join(', ')}.`
        );
        error.usages = usages;
        error.code = 'IN_USE';
        error.status = 409;
        throw error;
      }
      const gh = requireGithub();
      const library = await readJson('content/library.json', { images: [] });
      const index = library.images.findIndex((image) => image.slug === slug);
      if (index === -1) throw new Error(`La imagen ${slug} no está en la biblioteca.`);
      const entry = library.images[index];

      let id = timestamp(new Date());
      let trashDirs = new Set();
      try {
        trashDirs = new Set(
          (await gh.listDir(TRASH)).filter((dir) => dir.type === 'dir').map((dir) => dir.name)
        );
      } catch {}
      let attempt = 2;
      while (trashDirs.has(id)) id = `${timestamp(new Date())}-${attempt++}`;
      const trashDir = `${TRASH}/${id}`;

      const adds = [];
      const deletes = [];
      const items = [];
      const move = async (from) => {
        try {
          const data = await gh.getBinary(from);
          const to = `${trashDir}/${from}`;
          adds.push({ path: to, content: data.bytes });
          deletes.push(from);
          items.push({ from, to });
        } catch {}
      };
      await move(`${ORIGINALS}/${entry.file}`);
      for (const variantWidth of entry.widths ?? []) {
        for (const format of entry.formats ?? []) {
          await move(`assets/img/works/${slug}-${variantWidth}.${format}`);
        }
      }

      const images = library.images.filter((image) => image.slug !== slug);
      adds.push({
        path: `${trashDir}/manifest.json`,
        content: JSON.stringify(
          { id, createdAt: new Date().toISOString(), index, entry, items },
          null,
          2
        ),
      });
      adds.push({ path: 'content/library.json', content: JSON.stringify({ images }, null, 2) });
      await gh.commit(`media: papelera ${slug}`, adds, deletes);
      lastLibrary = { images };
      return { trashId: id, items };
    },

    async trash() {
      const gh = requireGithub();
      let dirs = [];
      try {
        dirs = (await gh.listDir(TRASH)).filter((entry) => entry.type === 'dir');
      } catch {
        return { items: [] };
      }
      const manifests = [];
      for (const dir of dirs) {
        try {
          const manifest = JSON.parse(
            (await gh.getText(`${TRASH}/${dir.name}/manifest.json`))?.text ?? '{}'
          );
          manifests.push(manifest);
        } catch {}
      }
      return { items: manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt)) };
    },

    async restoreTrash(id) {
      const gh = requireGithub();
      const manifest = JSON.parse((await gh.getText(`${TRASH}/${id}/manifest.json`)).text);
      const changes = [];
      const deletes = [];
      for (const item of manifest.items ?? []) {
        try {
          const data = await gh.getBinary(item.to);
          changes.push({ path: item.from, content: data.bytes });
          deletes.push(item.to);
        } catch {}
      }
      if (manifest.entry) {
        const library = await readJson('content/library.json', { images: [] });
        if (!library.images.some((image) => image.slug === manifest.entry.slug)) {
          const at = Math.min(manifest.index ?? library.images.length, library.images.length);
          library.images.splice(at, 0, manifest.entry);
          changes.push({ path: 'content/library.json', content: JSON.stringify(library, null, 2) });
          lastLibrary = library;
        }
      }
      await gh.commit(`media: restaurar ${id}`, changes, deletes);
      return { restored: (manifest.items ?? []).length };
    },

    async emptyTrash() {
      const gh = requireGithub();
      const dirs = (await gh.listDir(TRASH).catch(() => [])).filter((entry) => entry.type === 'dir');
      const deletes = [];
      for (const dir of dirs) {
        for (const file of await listFilesRecursive(gh, `${TRASH}/${dir.name}`)) {
          deletes.push(file);
        }
      }
      if (deletes.length) await gh.commit('media: vaciar papelera', [], deletes);
      return { removed: dirs.length };
    },

    async uploadVideo(file) {
      const gh = requireGithub();
      const now = new Date();
      const name = `reel-${slugify(file.name) || 'video'}-${now.getTime()}`;
      let mp4;
      try {
        mp4 = await compressVideo(file);
      } catch {
        mp4 = await readBytes(file); // ffmpeg.wasm no disponible: commit sin comprimir
      }
      if (mp4.length > 100 * 1024 * 1024) {
        throw new Error('El vídeo supera 100 MB (límite de la API de GitHub).');
      }
      const changes = [{ path: `assets/video/${name}.mp4`, content: mp4 }];
      try {
        const poster = await videoPoster(file);
        changes.push({ path: `assets/video/${name}.webp`, content: await readBytes(poster) });
      } catch {}
      await gh.commit(`media: reel ${name}`, changes);
      return { src: `/video/${name}.mp4`, poster: `/video/${name}.webp`, version: now.getTime() };
    },

    async uploadPortrait(file) {
      if (file.size > 20 * 1024 * 1024) throw new Error('PNG demasiado grande.');
      const gh = requireGithub();
      const version = Date.now();
      const changes = [];
      for (const width of [900, 1500]) {
        const blob = await encodeVariant(file, width, 'webp');
        changes.push({ path: `assets/img/portrait-${width}.webp`, content: await readBytes(blob) });
      }
      const html = (await readText('index.html')) ?? '';
      const nextHtml = html.replace(/(portrait-(?:900|1500)\.webp)(?:\?v=\d+)?/g, `$1?v=${version}`);
      if (nextHtml !== html) changes.push({ path: 'index.html', content: nextHtml });
      await gh.commit(`media: retrato v${version}`, changes);
      return { version };
    },

    async uploadCv(file, lang) {
      if (!CV_NAMES[lang]) throw new Error('Idioma de CV desconocido.');
      const bytes = await readBytes(file);
      if (new TextDecoder().decode(bytes.subarray(0, 5)) !== '%PDF-') {
        throw new Error('El archivo no es un PDF válido.');
      }
      if (bytes.length > 20 * 1024 * 1024) throw new Error('El PDF supera 20 MB.');
      const gh = requireGithub();
      const name = CV_NAMES[lang];
      const changes = [{ path: `assets/cv/${name}`, content: bytes }];
      try {
        const previous = await gh.getBinary(`assets/cv/${name}`);
        const id = timestamp(new Date());
        changes.push({ path: `${TRASH}/${id}/assets/cv/${name}`, content: previous.bytes });
        changes.push({
          path: `${TRASH}/${id}/manifest.json`,
          content: JSON.stringify(
            {
              id,
              createdAt: new Date().toISOString(),
              items: [{ from: `assets/cv/${name}`, to: `${TRASH}/${id}/assets/cv/${name}` }],
            },
            null,
            2
          ),
        });
      } catch {}
      await gh.commit(`media: CV ${lang}`, changes);
      return { path: `/cv/${name}`, name, bytes: bytes.length };
    },

    async regenerateQr(url) {
      if (typeof url !== 'string' || !/^https?:\/\//i.test(url)) {
        throw new Error('URL de Instagram inválida.');
      }
      const gh = requireGithub();
      const svg = await renderInstagramQr(url);
      const version = Date.now();
      const html = (await readText('index.html')) ?? '';
      const nextHtml = html.replace(/(qr-instagram\.svg)(?:\?v=\d+)?/g, `$1?v=${version}`);
      const changes = [{ path: 'assets/img/qr-instagram.svg', content: svg }];
      if (nextHtml !== html) changes.push({ path: 'index.html', content: nextHtml });
      await gh.commit(`media: QR instagram v${version}`, changes);
      return { path: '/img/qr-instagram.svg', version };
    },

    async heroRevealInfo() {
      const html = (await readText('index.html')) ?? '';
      const match = html.match(/hero-reveal-1200\.webp\?v=(\d+)/);
      return { version: match ? Number(match[1]) : 1 };
    },

    async heroRevealFromBytes(bytes, now = new Date()) {
      if (bytes.length > 25 * 1024 * 1024) {
        const error = new Error('La imagen supera 25 MB.');
        error.status = 413;
        throw error;
      }
      const gh = requireGithub();
      const version = now.getTime();
      const file = new File([bytes], 'hero');
      const changes = [];
      for (const { width, height } of HERO_SIZES) {
        for (const format of FORMATS) {
          const blob = await encodeCover(file, width, height, format);
          changes.push({
            path: `assets/img/hero-reveal-${width}.${format}`,
            content: await readBytes(blob),
          });
        }
      }
      const html = (await readText('index.html')) ?? '';
      const nextHtml = html.replace(
        /(hero-reveal-(?:1200|2000)\.(?:avif|webp))(?:\?v=\d+)?/g,
        `$1?v=${version}`
      );
      if (nextHtml === html) throw new Error('No encontré las URLs del hero en index.html.');
      changes.push({ path: 'index.html', content: nextHtml });
      await gh.commit(`media: hero-reveal v${version}`, changes);
      return { version };
    },

    async uploadHeroReveal(file) {
      if (!IMAGE_EXT.test(file.name)) {
        const error = new Error('Formato de imagen no admitido.');
        error.status = 415;
        throw error;
      }
      if (file.size > 25 * 1024 * 1024) {
        const error = new Error('La imagen supera 25 MB.');
        error.status = 413;
        throw error;
      }
      return backend.heroRevealFromBytes(await readBytes(file));
    },

    async heroRevealFromLibrary(slug) {
      const library = await readJson('content/library.json', { images: [] });
      const image = library.images?.find((entry) => entry.slug === slug);
      if (!image) {
        const error = new Error(`No existe la imagen ${slug}.`);
        error.status = 404;
        throw error;
      }
      let bytes;
      try {
        bytes = (await requireGithub().getBinary(`${ORIGINALS}/${image.file}`)).bytes;
      } catch {
        const error = new Error(`Falta el archivo original de ${slug}.`);
        error.status = 404;
        throw error;
      }
      return backend.heroRevealFromBytes(bytes);
    },

    async cleanMedia() {
      const { content } = await readContent();
      const gh = requireGithub();
      const referenced = new Set();
      const add = (value) => {
        if (value) referenced.add(`assets/${String(value).replace(/^\//, '')}`);
      };
      (content.reels ?? []).forEach((reel) => {
        add(reel.src);
        add(reel.poster);
      });
      (content.services ?? []).forEach((service) => {
        (service.media ?? []).forEach((media) => {
          if (media.type === 'video') {
            add(media.src);
            add(media.poster);
          }
        });
      });
      lastLibrary.images.forEach((image) => {
        (image.widths ?? []).forEach((width) => {
          (image.formats ?? []).forEach((format) => {
            referenced.add(`assets/img/works/${image.slug}-${width}.${format}`);
          });
        });
      });
      const orphans = [];
      for (const dir of ['assets/video', 'assets/img/works']) {
        const files = (await gh.listDir(dir).catch(() => [])).filter((entry) => entry.type === 'file');
        for (const file of files) {
          const relativePath = `${dir}/${file.name}`;
          if (!referenced.has(relativePath)) orphans.push(relativePath);
        }
      }
      if (!orphans.length) return { trashId: null, moved: [] };
      const id = timestamp(new Date());
      const adds = [];
      const deletes = [];
      for (const relativePath of orphans) {
        try {
          const data = await gh.getBinary(relativePath);
          adds.push({ path: `${TRASH}/${id}/${relativePath}`, content: data.bytes });
          deletes.push(relativePath);
        } catch {}
      }
      adds.push({
        path: `${TRASH}/${id}/manifest.json`,
        content: JSON.stringify(
          {
            id,
            createdAt: new Date().toISOString(),
            items: orphans.map((path) => ({ from: path, to: `${TRASH}/${id}/${path}` })),
          },
          null,
          2
        ),
      });
      await gh.commit(`media: ${orphans.length} medio(s) a la papelera`, adds, deletes);
      return { trashId: id, moved: orphans };
    },

    async refreshLibrary() {
      const gh = requireGithub();
      const entries = (await gh.listDir(ORIGINALS).catch(() => []))
        .filter((entry) => entry.type === 'file' && IMAGE_EXT.test(entry.name))
        .sort((a, b) => a.name.localeCompare(b.name));
      const library = await readJson('content/library.json', { images: [] });
      const byFile = new Map(library.images.map((image) => [image.file, image]));
      const reserved = new Set(library.images.map((image) => image.slug));
      const used = new Set();
      const images = [];
      const changes = [];
      let indexed = 0;
      for (const entry of entries) {
        const previous = byFile.get(entry.name);
        const slug =
          previous && !used.has(previous.slug)
            ? previous.slug
            : uniqueSlug(slugify(entry.name), new Set([...used, ...reserved]));
        used.add(slug);
        const missing = [];
        for (const width of WIDTHS) {
          for (const format of FORMATS) {
            try {
              const exists = (
                await fetch(siteBase + `assets/img/works/${slug}-${width}.${format}`, { method: 'HEAD' })
              ).ok;
              if (!exists) missing.push([width, format]);
            } catch {
              missing.push([width, format]);
            }
          }
        }
        let image = previous && previous.slug === slug ? previous : undefined;
        if (!image || missing.length) {
          const bytes = (await gh.getBinary(`${ORIGINALS}/${entry.name}`)).bytes;
          if (!image) {
            const { width, height } = await probeImage(new File([bytes], entry.name));
            image = {
              slug,
              file: entry.name,
              w: width,
              h: height,
              widths: WIDTHS,
              formats: FORMATS,
              size: entry.size,
              mtimeMs: Date.now(),
              sha256: await sha256Hex(bytes),
            };
            indexed += 1;
          }
          for (const [width, format] of missing) {
            const blob = await encodeVariant(new File([bytes], entry.name), width, format);
            changes.push({
              path: `assets/img/works/${slug}-${width}.${format}`,
              content: await readBytes(blob),
            });
          }
        }
        images.push(image);
      }
      if (changes.length || indexed) {
        changes.push({ path: 'content/library.json', content: JSON.stringify({ images }, null, 2) });
        await gh.commit(
          `media: biblioteca (+${indexed} imagen(es), ${changes.length - 1} variantes)`,
          changes
        );
        lastLibrary = { images };
      }
      return { images: images.length, encoded: Math.max(0, changes.length - 1) };
    },

    // --- publicación (cada Guardar commitea; Subir comprueba el estado) ---

    async githubDeploy() {
      const status = await backend.githubStatus();
      return {
        deploy: {
          id: 'commit',
          state: 'up-to-date',
          url: status.site?.url ?? null,
          actionsUrl: status.actionsUrl ?? null,
          pushError: null,
        },
        status,
      };
    },

    githubDeployStart() {
      const id = `job-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const job = { id, phase: 'inicio', progress: 0, log: [], done: false, error: null, result: null };
      jobs.set(id, job);
      (async () => {
        try {
          const status = await backend.githubStatus();
          job.phase = 'listo';
          job.progress = 100;
          job.log.push(
            'El repositorio está al día: cada Guardar commitea y Actions publica en ~2 minutos.'
          );
          job.done = true;
          job.result = {
            deploy: {
              id: 'commit',
              state: 'up-to-date',
              url: status.site?.url ?? null,
              actionsUrl: status.actionsUrl ?? null,
              pushError: null,
            },
            status,
          };
        } catch (error) {
          job.error = error.message;
          job.phase = 'error';
        }
      })();
      return { id };
    },

    githubDeployStatus(id) {
      const job = jobs.get(id);
      if (!job) {
        const error = new Error('Trabajo no encontrado.');
        error.status = 404;
        throw error;
      }
      return { ...job, log: [...job.log] };
    },

    // --- traducción con DeepL ---

    async aiStatus() {
      let key = '';
      try {
        key = localStorage.getItem(DEEPL_KEY) ?? '';
      } catch {}
      return { configured: Boolean(key), provider: key ? 'deepl' : null, error: null };
    },

    async aiConnect(key) {
      if (typeof key !== 'string' || !key.trim()) {
        const error = new Error('Pega una clave de DeepL.');
        error.status = 400;
        throw error;
      }
      try {
        localStorage.setItem(DEEPL_KEY, key.trim());
      } catch {}
      return backend.aiStatus();
    },

    async aiDisconnect() {
      try {
        localStorage.removeItem(DEEPL_KEY);
      } catch {}
      return backend.aiStatus();
    },

    async aiTranslate(texts, target) {
      if (
        !Array.isArray(texts) ||
        !texts.length ||
        texts.length > 100 ||
        texts.some((text) => typeof text !== 'string')
      ) {
        const error = new Error('Se requieren entre 1 y 100 textos.');
        error.status = 400;
        throw error;
      }
      if (texts.some((text) => text.length > 4000)) {
        const error = new Error('Un texto supera 4000 caracteres.');
        error.status = 400;
        throw error;
      }
      if (!['EN', 'PT'].includes(target)) {
        const error = new Error('Idioma de destino no admitido.');
        error.status = 400;
        throw error;
      }
      let key = '';
      try {
        key = localStorage.getItem(DEEPL_KEY) ?? '';
      } catch {}
      if (!key) {
        const error = new Error('Configura la clave de DeepL en Ajustes.');
        error.status = 400;
        throw error;
      }
      const url = key.endsWith(':fx') ? ENDPOINT_FREE : ENDPOINT_PAID;
      const protectedTexts = texts.map(protectTokens);
      const newlines = texts.map((text) => (String(text).match(/\n/g) ?? []).length);
      const response = await fetch(url, {
        method: 'POST',
        headers: { authorization: `DeepL-Auth-Key ${key}`, 'content-type': 'application/json' },
        body: JSON.stringify({
          text: protectedTexts.map((item) => item.protectedText),
          target_lang: target,
          preserve_formatting: true,
        }),
      });
      if (!response.ok) {
        let message = `DeepL respondió ${response.status}.`;
        try {
          const data = await response.json();
          if (data?.message) message = data.message;
        } catch {}
        const error = new Error(message);
        error.status = response.status;
        throw error;
      }
      const data = await response.json();
      const translations = Array.isArray(data.translations)
        ? data.translations.map((item) => item.text)
        : [];
      if (translations.length !== texts.length) {
        throw new Error('DeepL devolvió un número de traducciones distinto.');
      }
      const restored = translations.map((text, index) => restoreTokens(text, protectedTexts[index].values));
      const placeholdersOk = restored.every((text, index) => {
        const expected = [...String(texts[index]).matchAll(/\{(\w+)\}/g)]
          .map((match) => match[1].toLowerCase())
          .sort();
        const actual = [...String(text).matchAll(/\{(\w+)\}/g)]
          .map((match) => match[1].toLowerCase())
          .sort();
        if (JSON.stringify(expected) !== JSON.stringify(actual)) return false;
        return (String(text).match(/\n/g) ?? []).length === newlines[index];
      });
      if (!placeholdersOk) {
        throw new Error(
          'La traducción cambió placeholders o saltos de línea; no se aplicó ningún cambio.'
        );
      }
      return { translations: restored };
    },
  };

  async function listFilesRecursive(gh, dir) {
    const files = [];
    for (const entry of await gh.listDir(dir).catch(() => [])) {
      if (entry.type === 'file') files.push(entry.path);
      else files.push(...(await listFilesRecursive(gh, entry.path)));
    }
    return files;
  }

  function findUsages(content, slug) {
    const usages = [];
    if (content.works?.items?.some((item) => item.slug === slug)) {
      usages.push({ type: 'gallery', id: slug });
    }
    (content.services ?? []).forEach((service) => {
      if (service.media?.some((media) => media.type === 'image' && media.slug === slug)) {
        usages.push({ type: 'service', id: service.id });
      }
    });
    (content.bestWorks ?? []).forEach((item) => {
      if (item.slug === slug) usages.push({ type: 'best', id: item.id });
    });
    return usages;
  }

  return backend;
}

// --- protección de tokens para DeepL (copias de scripts/studio/ai.mjs) ---

const TOKEN = /\b[a-z0-9][a-z0-9._-]*\b|\b\d+(?:[.,]\d+)*\b/gi;

const marker = (index) => {
  let letters = '';
  let value = index;
  do {
    letters = String.fromCharCode(97 + (value % 26)) + letters;
    value = Math.floor(value / 26) - 1;
  } while (value >= 0);
  return `⟪DG${letters}⟫`;
};

function protectTokens(text) {
  const values = [];
  const protectedText = String(text).replace(TOKEN, (match) => {
    if (/^\d+(?:[.,]\d+)*$/.test(match) || /[._-]/.test(match) || /\d/.test(match)) {
      const index = values.push(match) - 1;
      return marker(index);
    }
    return match;
  });
  return { protectedText, values };
}

function restoreTokens(text, values) {
  return String(text).replace(/⟪DG([a-z]+)⟫/g, (full, letters) => {
    let index = 0;
    for (const char of letters) {
      index = index * 26 + (char.charCodeAt(0) - 97 + 1);
    }
    return values[index - 1] ?? full;
  });
}