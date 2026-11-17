import { createHash } from 'node:crypto';
import {
  copyFile,
  mkdir,
  readFile,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { validateContent } from './validate.mjs';
import { timestamp } from './paths.mjs';

const FILES = {
  site: 'content/site.json',
  works: 'content/works.json',
  reels: 'content/reels.json',
  services: 'content/services.json',
  bestWorks: 'content/best-works.json',
  skills: 'content/skills.json',
};
const LANGS = ['es', 'en', 'pt'];
const MAX_BACKUPS = 50;

const fsDefault = { copyFile, mkdir, readFile, readdir, rename, rm, stat, writeFile };

export function hashValue(value) {
  return createHash('sha256').update(JSON.stringify(value)).digest('hex');
}

async function readJson(file, fallback) {
  try {
    const text = await fsDefault.readFile(file, 'utf8');
    return JSON.parse(text);
  } catch (error) {
    if (error.code === 'ENOENT') return fallback;
    throw Object.assign(new Error(`JSON inválido en ${file}.`), {
      code: 'INVALID_JSON',
      status: 500,
    });
  }
}

export async function readContent(root) {
  const content = {
    manifest: await readJson(join(root, 'content/manifest.json'), {}),
    site: await readJson(join(root, 'content/site.json'), {}),
    works: await readJson(join(root, 'content/works.json'), {}),
    reels: await readJson(join(root, 'content/reels.json'), []),
    services: await readJson(join(root, 'content/services.json'), []),
    bestWorks: await readJson(join(root, 'content/best-works.json'), []),
    skills: await readJson(join(root, 'content/skills.json'), {}),
    i18n: {},
  };
  for (const lang of LANGS) {
    content.i18n[lang] = await readJson(join(root, `content/i18n/${lang}.json`), {});
  }
  const library = await readJson(join(root, 'content/library.json'), { images: [] });

  const hashes = {};
  for (const file of Object.values(FILES)) {
    hashes[file] = hashValue(await readJson(join(root, file), {}));
  }
  for (const lang of LANGS) {
    const file = `content/i18n/${lang}.json`;
    hashes[file] = hashValue(await readJson(join(root, file), {}));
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

export async function saveContent({
  root,
  changes,
  baseHashes,
  now = new Date(),
  fs = fsDefault,
  fileExists = () => true,
}) {
  const current = await readContent(root);
  const merged = structuredClone(current.content);
  for (const [key, value] of Object.entries(changes)) {
    merged[key] = value;
  }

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

  let id = timestamp(now);
  let backupDir = join(root, 'content', '.backups', id);
  let attempt = 2;
  while (await fs.stat(backupDir).then(() => true, () => false)) {
    id = `${timestamp(now)}-${attempt++}`;
    backupDir = join(root, 'content', '.backups', id);
  }
  const manifest = { id, createdAt: now.toISOString(), files: Object.keys(files) };
  for (const file of Object.keys(files)) {
    const target = join(backupDir, file);
    await fs.mkdir(dirname(target), { recursive: true });
    await fs.copyFile(join(root, file), target);
  }
  await fs.mkdir(backupDir, { recursive: true });
  await fs.writeFile(join(backupDir, 'manifest.json'), JSON.stringify(manifest, null, 2));

  // Conserva solo las 50 copias más recientes (orden cronológico por id).
  const backupRoot = join(root, 'content', '.backups');
  const existing = (await fs.readdir(backupRoot)).sort();
  for (const old of existing.slice(0, Math.max(0, existing.length - MAX_BACKUPS))) {
    await fs.rm(join(backupRoot, old), { recursive: true, force: true });
  }

  const temps = [];
  try {
    for (const [file, value] of Object.entries(files)) {
      const temp = `${join(root, file)}.tmp-${process.pid}-${temps.length}`;
      await fs.writeFile(temp, JSON.stringify(value, null, 2));
      temps.push([temp, join(root, file)]);
    }
    for (const [temp, target] of temps) {
      await fs.rename(temp, target);
    }
  } catch (cause) {
    for (const [temp, target] of temps) {
      await fs.rm(temp, { force: true });
      const backup = join(backupDir, target.slice(root.length + 1));
      try {
        await fs.copyFile(backup, target);
      } catch {}
    }
    throw cause;
  }

  const hashes = {};
  for (const file of Object.keys(files)) {
    hashes[file] = hashValue(JSON.parse(await fs.readFile(join(root, file), 'utf8')));
  }
  return { hashes, backupId: id };
}

export async function listBackups(root) {
  const dir = join(root, 'content', '.backups');
  try {
    const entries = await readdir(dir);
    const backups = [];
    for (const id of entries) {
      try {
        const manifest = JSON.parse(await readFile(join(dir, id, 'manifest.json'), 'utf8'));
        backups.push(manifest);
      } catch {}
    }
    return backups.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function compareBackup({ root, id }) {
  if (typeof id !== 'string' || !/^[a-zA-Z0-9_-]+$/.test(id)) {
    const error = new Error('Id de copia inválido.');
    error.status = 400;
    throw error;
  }
  const dir = join(root, 'content', '.backups', id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  const files = [];
  for (const file of manifest.files ?? []) {
    let backupBuffer = null;
    let currentBuffer = null;
    try {
      backupBuffer = await readFile(join(dir, file));
    } catch {}
    try {
      currentBuffer = await readFile(join(root, file));
    } catch {}
    const status = !currentBuffer || !backupBuffer
      ? 'missing'
      : backupBuffer.equals(currentBuffer)
        ? 'equal'
        : 'different';
    files.push({
      path: file,
      status,
      backupSize: backupBuffer?.length ?? 0,
      currentSize: currentBuffer?.length ?? 0,
    });
  }
  return { id, createdAt: manifest.createdAt, files };
}

export async function restoreBackup({ root, id }) {
  const dir = join(root, 'content', '.backups', id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  for (const file of manifest.files) {
    await copyFile(join(dir, file), join(root, file));
  }
  return { restored: manifest.files };
}
