/**
 * Migración única del contenido de módulos JS a JSON en `content/`.
 * Se ejecuta una vez; después los módulos JS quedan como envoltorios finos.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { ffprobeBinary } from './studio/binaries.mjs';
import { site } from '../js/data/site.js';
import { works, categories } from '../js/data/works.js';
import { verticalVideos } from '../js/data/videos.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';

const run = promisify(execFile);
const SOURCE = 'FOTOS PARA LA GALERIA DE IMAGENES';
const WIDTHS = [480, 1000, 1600];

const slugify = (name) =>
  name
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\.(jpe?g|png|webp)$/i, '')
    .replace(/&/g, 'y')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

async function probe(file) {
  const { stdout } = await run(ffprobeBinary, [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height',
    '-of',
    'json',
    file,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

async function writeJson(name, value) {
  await writeFile(join('content', name), JSON.stringify(value, null, 2));
}

const files = (await readdir(SOURCE)).filter((file) => /\.(jpe?g|png|webp)$/i.test(file));
const worksBySlug = new Map(works.map((work) => [work.slug, work]));
const used = new Set();
const images = [];

for (const file of files.sort((a, b) => a.localeCompare(b))) {
  let slug = slugify(file);
  let suffix = 2;
  while (used.has(slug)) slug = `${slugify(file)}-${suffix++}`;
  used.add(slug);

  const abs = join(SOURCE, file);
  // Las fotos de la galería ya tienen dimensiones verificadas en works.js:
  // se usan tal cual para no depender de la orientación EXIF de ffprobe.
  const known = worksBySlug.get(slug);
  const info = known ? { width: known.w, height: known.h } : await probe(abs);
  const stats = await stat(abs);
  images.push({
    slug,
    file,
    w: info.width,
    h: info.height,
    widths: WIDTHS,
    formats: ['avif', 'webp'],
    size: stats.size,
    mtimeMs: stats.mtimeMs,
  });
}

const missing = works.filter((work) => !used.has(work.slug));
if (missing.length) {
  throw new Error(`No se encontró el original de: ${missing.map((work) => work.slug).join(', ')}`);
}

await mkdir('content/i18n', { recursive: true });
await writeJson('manifest.json', { schemaVersion: 1 });
await writeJson('site.json', {
  ...site,
  portrait: { version: 4 },
});
await writeJson('works.json', {
  categories,
  items: works.map(({ slug, cat }) => ({ slug, cat })),
});
await writeJson('library.json', { images });
await writeJson(
  'reels.json',
  verticalVideos.map((reel) => ({
    id: reel.id,
    src: reel.src.replace(/\?v=\d+$/, ''),
    poster: reel.poster.replace(/\?v=\d+$/, ''),
    version: Number(new URL(reel.src, 'http://x').searchParams.get('v') ?? 1),
  }))
);
await writeJson('services.json', services);
await writeJson('best-works.json', bestWorks);
await writeJson('skills.json', { tools, aiTools, softSkills });
await writeJson('i18n/es.json', es);
await writeJson('i18n/en.json', en);
await writeJson('i18n/pt.json', pt);

console.log(`Migradas ${images.length} imágenes, ${works.length} fotos y 3 diccionarios.`);
