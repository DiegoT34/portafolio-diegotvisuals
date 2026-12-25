import { createHash } from 'node:crypto';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { slugify, timestamp } from './paths.mjs';
import { syncLibrary } from './library.mjs';
import { probe, encodeImage, encodeHeroReveal } from './ffmpeg.mjs';
import { ffmpegBinary } from './binaries.mjs';
import { renderInstagramQr } from './qr.mjs';

const run = promisify(execFile);
const TRASH = 'content/.trash';

const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const MAX_IMAGE = 80 * 1024 * 1024;

async function filesIn(dir) {
  try {
    return await readdir(dir);
  } catch {
    return [];
  }
}

function sha256(buffer) {
  return createHash('sha256').update(buffer).digest('hex');
}

async function findDuplicate({ root, libraryFile, hash }) {
  let library = { images: [] };
  try {
    library = JSON.parse(await readFile(libraryFile, 'utf8'));
  } catch {}
  const known = library.images.find((image) => image.sha256 === hash);
  if (known) return known;
  // Entradas anteriores al hash: se comparan contra el original en disco.
  for (const image of library.images) {
    if (image.sha256) continue;
    const source = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES', image.file);
    try {
      if (sha256(await readFile(source)) === hash) return image;
    } catch {}
  }
  return null;
}

export async function saveImage({
  root,
  filename,
  buffer,
  probeImage = probe,
  encode = encodeImage,
}) {
  if (!IMAGE_EXT.test(filename)) throw new Error('Formato de imagen no admitido.');
  if (buffer.length > MAX_IMAGE) throw new Error('La imagen supera 80 MB.');

  const sourceDir = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES');
  const outDir = join(root, 'assets', 'img', 'works');
  const libraryFile = join(root, 'content', 'library.json');
  const hash = sha256(buffer);
  const duplicate = await findDuplicate({ root, libraryFile, hash });
  if (duplicate) {
    const error = new Error(
      `Ya existe esta imagen en la biblioteca: ${duplicate.file} (${duplicate.slug}).`
    );
    error.code = 'DUPLICATE';
    error.status = 409;
    throw error;
  }
  await mkdir(sourceDir, { recursive: true });
  await mkdir(outDir, { recursive: true });

  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  const base = slugify(filename) || 'imagen';
  // Se reserva un nombre de archivo único, no un slug: syncLibrary decide el
  // slug final y así una subida nunca puede "robar" el slug de otra imagen.
  const takenFiles = new Set(await filesIn(sourceDir));
  let safeName = `${base}${extension}`;
  let suffix = 2;
  while (takenFiles.has(safeName)) safeName = `${base}-${suffix++}${extension}`;
  const destination = join(sourceDir, safeName);

  await writeFile(destination, buffer);
  try {
    const { images } = await syncLibrary({
      sourceDir,
      outDir,
      libraryFile,
      probe: probeImage,
      encode,
    });

    const entry = images.find((image) => image.file === safeName);
    if (!entry) throw new Error('No se pudo indexar la imagen.');
    return entry;
  } catch (error) {
    // Si el archivo no era una imagen válida, no deja basura en la carpeta.
    await rm(destination, { force: true });
    throw error;
  }
}

export function findUsages(content, slug) {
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

async function move(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await rename(from, to);
}

export async function deleteLibraryImage({ root, content, slug, now = new Date() }) {
  const usages = findUsages(content, slug);
  if (usages.length) {
    const error = new Error(
      `La imagen ${slug} está en uso: ${usages.map((u) => `${u.type}:${u.id}`).join(', ')}.`
    );
    error.usages = usages;
    error.code = 'IN_USE';
    error.status = 409;
    throw error;
  }

  const libraryFile = join(root, 'content', 'library.json');
  const library = JSON.parse(await readFile(libraryFile, 'utf8'));
  const index = library.images.findIndex((image) => image.slug === slug);
  if (index === -1) throw new Error(`La imagen ${slug} no está en la biblioteca.`);
  const entry = library.images[index];

  let id = timestamp(now);
  let trashDir = join(root, TRASH, id);
  let attempt = 2;
  while (await stat(trashDir).then(() => true, () => false)) {
    id = `${timestamp(now)}-${attempt++}`;
    trashDir = join(root, TRASH, id);
  }
  const items = [];

  const sourceDir = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES');
  const originals = await readdir(sourceDir);
  if (originals.includes(entry.file)) {
    const from = join(sourceDir, entry.file);
    const to = join(trashDir, 'FOTOS PARA LA GALERIA DE IMAGENES', entry.file);
    await move(from, to);
    items.push({ from: relative(root, from), to: relative(root, to) });
  }

  for (const width of entry.widths ?? []) {
    for (const format of entry.formats ?? []) {
      const name = `${slug}-${width}.${format}`;
      const from = join(root, 'assets', 'img', 'works', name);
      try {
        await stat(from);
        const to = join(trashDir, 'assets', 'img', 'works', name);
        await move(from, to);
        items.push({ from: relative(root, from), to: relative(root, to) });
      } catch {}
    }
  }

  // La biblioteca se edita directamente: no hace falta ffmpeg ni reescanear.
  library.images.splice(index, 1);
  const tempLibrary = `${libraryFile}.tmp-${process.pid}`;
  await writeFile(tempLibrary, JSON.stringify(library, null, 2));
  await rename(tempLibrary, libraryFile);
  await mkdir(trashDir, { recursive: true });
  await writeFile(
    join(trashDir, 'manifest.json'),
    JSON.stringify({ id, createdAt: now.toISOString(), index, entry, items }, null, 2)
  );

  return { trashId: id, items };
}

export async function listTrash(root) {
  try {
    const dir = join(root, TRASH);
    const entries = await readdir(dir);
    const manifests = [];
    for (const id of entries) {
      try {
        manifests.push(JSON.parse(await readFile(join(dir, id, 'manifest.json'), 'utf8')));
      } catch {}
    }
    return manifests.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch {
    return [];
  }
}

export async function restoreTrash({ root, id }) {
  const dir = join(root, TRASH, id);
  const manifest = JSON.parse(await readFile(join(dir, 'manifest.json'), 'utf8'));
  for (const item of manifest.items) {
    const source = join(root, item.to);
    const destination = join(root, item.from);
    await mkdir(dirname(destination), { recursive: true });
    await rename(source, destination);
  }

  if (manifest.entry) {
    const libraryFile = join(root, 'content', 'library.json');
    const library = JSON.parse(await readFile(libraryFile, 'utf8'));
    if (!library.images.some((image) => image.slug === manifest.entry.slug)) {
      const at = Math.min(manifest.index ?? library.images.length, library.images.length);
      library.images.splice(at, 0, manifest.entry);
      const tempLibrary = `${libraryFile}.tmp-${process.pid}`;
      await writeFile(tempLibrary, JSON.stringify(library, null, 2));
      await rename(tempLibrary, libraryFile);
    }
  }

  await rm(dir, { recursive: true, force: true });
  return { restored: manifest.items.length };
}

export async function emptyTrash(root) {
  const dir = join(root, TRASH);
  const entries = await readdir(dir).catch(() => []);
  for (const entry of entries) await rm(join(dir, entry), { recursive: true, force: true });
  return { removed: entries.length };
}

export function buildReelArgs({ input, output }) {
  return [
    '-y',
    '-loglevel',
    'error',
    '-i',
    input,
    '-vf',
    "scale=-2:'min(960,ih)'",
    '-c:v',
    'libx264',
    '-preset',
    'slow',
    '-crf',
    '28',
    '-maxrate',
    '300k',
    '-bufsize',
    '600k',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-an',
    '-movflags',
    '+faststart',
    output,
  ];
}

export function buildPosterArgs({ input, output }) {
  return [
    '-y',
    '-loglevel',
    'error',
    '-ss',
    '0.5',
    '-i',
    input,
    '-frames:v',
    '1',
    '-vf',
    "scale=-2:'min(960,ih)'",
    '-c:v',
    'libwebp',
    '-quality',
    '80',
    output,
  ];
}

export async function saveReel({ root, filename, tempPath, now = new Date() }) {
  const name = `reel-${slugify(filename) || 'video'}-${now.getTime()}`;
  const output = join(root, 'assets', 'video', `${name}.mp4`);
  const poster = join(root, 'assets', 'video', `${name}.webp`);
  await mkdir(dirname(output), { recursive: true });

  try {
    await run(ffmpegBinary, buildReelArgs({ input: tempPath, output }));
    await run(ffmpegBinary, buildPosterArgs({ input: output, output: poster }));
    const info = await stat(output);
    if (info.size < 1000) throw new Error('El video quedó vacío.');
    return {
      src: `/video/${name}.mp4`,
      poster: `/video/${name}.webp`,
      version: now.getTime(),
    };
  } catch (error) {
    await rm(output, { force: true });
    await rm(poster, { force: true });
    throw error;
  }
}

export function bumpPortraitVersion(html, version) {
  return String(html).replace(/(portrait-(?:900|1500)\.webp)(?:\?v=\d+)?/g, `$1?v=${version}`);
}

async function writeIndexHtml(root, html) {
  const target = join(root, 'index.html');
  const temp = `${target}.tmp-${process.pid}`;
  await writeFile(temp, html);
  try {
    await rename(temp, target);
  } catch (error) {
    await rm(temp, { force: true });
    throw error;
  }
}

export async function savePortrait({ root, buffer, now = new Date() }) {
  const source = join(root, 'content', '.portrait-source.png');
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(source, buffer);

  const temps = [];
  const pending = [];
  try {
    for (const width of [900, 1500]) {
      const output = join(root, 'assets', 'img', `portrait-${width}.webp`);
      const temp = `${output}.tmp-${process.pid}.webp`;
      temps.push(temp);
      await run(ffmpegBinary, [
        '-y',
        '-loglevel',
        'error',
        '-i',
        source,
        '-vf',
        `scale=${width}:-2`,
        '-c:v',
        'libwebp',
        '-quality',
        '90',
        '-pix_fmt',
        'yuva420p',
        '-compression_level',
        '6',
        temp,
      ]);
      pending.push([temp, output]);
    }
    for (const [temp, output] of pending) await rename(temp, output);
  } catch (error) {
    for (const temp of temps) await rm(temp, { force: true });
    throw error;
  }

  const version = now.getTime();
  const indexPath = join(root, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeIndexHtml(root, bumpPortraitVersion(html, version));
  return { version };
}

const CV_NAMES = {
  es: 'CV-DIEGOTVISUALS.pdf',
  en: 'CV-DIEGOTVISUALS-EN.pdf',
  pt: 'CV-DIEGOTVISUALS-PT.pdf',
};

export async function saveCv({ root, lang, buffer, now = new Date() }) {
  if (!CV_NAMES[lang]) throw new Error('Idioma de CV desconocido.');
  if (buffer.subarray(0, 5).toString() !== '%PDF-') throw new Error('El archivo no es un PDF válido.');
  if (buffer.length > 20 * 1024 * 1024) throw new Error('El PDF supera 20 MB.');

  const name = CV_NAMES[lang];
  const dir = join(root, 'assets', 'cv');
  const target = join(dir, name);
  await mkdir(dir, { recursive: true });

  // El CV anterior se conserva en la papelera antes de sobrescribirlo.
  const previous = await readFile(target).catch(() => null);
  if (previous) {
    const id = timestamp(now);
    const trashDir = join(root, TRASH, id);
    const saved = join(trashDir, 'assets', 'cv', name);
    await mkdir(dirname(saved), { recursive: true });
    await writeFile(saved, previous);
    await writeFile(
      join(trashDir, 'manifest.json'),
      JSON.stringify(
        {
          id,
          createdAt: now.toISOString(),
          items: [{ from: `assets/cv/${name}`, to: `${TRASH}/${id}/assets/cv/${name}` }],
        },
        null,
        2
      )
    );
  }

  const temp = `${target}.tmp-${process.pid}`;
  await writeFile(temp, buffer);
  await rename(temp, target);
  return { path: `/cv/${name}`, name, bytes: buffer.length };
}

export async function saveInstagramQr({ root, url, now = new Date() }) {
  const svg = await renderInstagramQr(url);
  const output = join(root, 'assets', 'img', 'qr-instagram.svg');
  await mkdir(dirname(output), { recursive: true });
  await writeFile(output, svg, 'utf8');

  // La regla /img/* de _headers es immutable: se sube ?v= en index.html
  // para que el QR regenerado no se quede cacheado en la misma URL.
  const version = now.getTime();
  const indexPath = join(root, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  await writeFile(
    indexPath,
    html.replace(/(qr-instagram\.svg)(?:\?v=\d+)?/g, `$1?v=${version}`)
  );
  return { path: '/img/qr-instagram.svg', version };
}

export async function findOrphanMedia({ root, content }) {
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
  let library = { images: [] };
  try {
    library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  } catch {}
  library.images.forEach((image) => {
    (image.widths ?? []).forEach((width) => {
      (image.formats ?? []).forEach((format) => {
        referenced.add(`assets/img/works/${image.slug}-${width}.${format}`);
      });
    });
  });

  const orphans = [];
  for (const dir of ['assets/video', 'assets/img/works']) {
    const files = await readdir(join(root, dir)).catch(() => []);
    for (const file of files) {
      const relativePath = `${dir}/${file}`;
      if (!referenced.has(relativePath)) orphans.push(relativePath);
    }
  }
  return orphans;
}

export async function cleanOrphanMedia({ root, content, now = new Date() }) {
  const orphans = await findOrphanMedia({ root, content });
  if (!orphans.length) return { trashId: null, moved: [] };

  const id = timestamp(now);
  const trashDir = join(root, TRASH, id);
  for (const relativePath of orphans) {
    await move(join(root, relativePath), join(trashDir, relativePath));
  }
  await writeFile(
    join(trashDir, 'manifest.json'),
    JSON.stringify(
      {
        id,
        createdAt: now.toISOString(),
        items: orphans.map((relativePath) => ({
          from: relativePath,
          to: `${TRASH}/${id}/${relativePath}`,
        })),
      },
      null,
      2
    )
  );
  return { trashId: id, moved: orphans };
}

const HERO_REVEAL_SIZES = [
  { width: 1200, height: 800 },
  { width: 2000, height: 1333 },
];
const HERO_REVEAL_FORMATS = ['avif', 'webp'];
const HERO_REVEAL_MAX = 25 * 1024 * 1024;

export function bumpHeroRevealVersion(html, version) {
  return String(html).replace(
    /(hero-reveal-(?:1200|2000)\.(?:avif|webp))(?:\?v=\d+)?/g,
    `$1?v=${version}`
  );
}

export function readHeroRevealVersion(html) {
  const match = String(html).match(/hero-reveal-1200\.webp\?v=(\d+)/);
  return match ? Number(match[1]) : 1;
}

async function writeHeroReveal({ root, buffer, extension, now }) {
  if (buffer.length > HERO_REVEAL_MAX) {
    const error = new Error('La imagen supera 25 MB.');
    error.status = 413;
    throw error;
  }
  const source = join(root, 'content', `.hero-reveal-source${extension}`);
  await mkdir(join(root, 'content'), { recursive: true });
  await mkdir(join(root, 'assets', 'img'), { recursive: true });
  await writeFile(source, buffer);

  const temps = [];
  const pending = [];
  try {
    for (const { width, height } of HERO_REVEAL_SIZES) {
      for (const format of HERO_REVEAL_FORMATS) {
        const output = join(root, 'assets', 'img', `hero-reveal-${width}.${format}`);
        const temp = `${output}.tmp-${process.pid}.${format}`;
        temps.push(temp);
        await encodeHeroReveal({ input: source, output: temp, width, height, format });
        pending.push([temp, output]);
      }
    }
    for (const [temp, output] of pending) await rename(temp, output);
  } catch (error) {
    for (const temp of temps) await rm(temp, { force: true });
    const friendly = new Error(
      'No se pudo procesar la imagen. Usa un JPG, PNG o WebP válido.'
    );
    friendly.status = 422;
    friendly.cause = error;
    throw friendly;
  } finally {
    await rm(source, { force: true });
  }

  const version = now.getTime();
  const indexPath = join(root, 'index.html');
  const html = await readFile(indexPath, 'utf8');
  const nextHtml = bumpHeroRevealVersion(html, version);
  if (nextHtml === html) {
    const error = new Error('No encontré las URLs del hero en index.html.');
    error.status = 500;
    throw error;
  }
  await writeIndexHtml(root, nextHtml);
  return { version };
}

export async function saveHeroReveal({ root, buffer, filename, now = new Date() }) {
  if (!IMAGE_EXT.test(filename)) {
    const error = new Error('Formato de imagen no admitido.');
    error.status = 415;
    throw error;
  }
  if (buffer.length > HERO_REVEAL_MAX) {
    const error = new Error('La imagen supera 25 MB.');
    error.status = 413;
    throw error;
  }
  const extension = filename.slice(filename.lastIndexOf('.')).toLowerCase();
  return writeHeroReveal({ root, buffer, extension, now });
}

export async function saveHeroRevealFromLibrary({ root, slug, now = new Date() }) {
  let library = { images: [] };
  try {
    library = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  } catch {}
  const image = library.images?.find((entry) => entry.slug === slug);
  if (!image) {
    const error = new Error(`No existe la imagen ${slug}.`);
    error.status = 404;
    throw error;
  }
  const source = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES', image.file);
  let buffer;
  try {
    buffer = await readFile(source);
  } catch {
    const error = new Error(`Falta el archivo original de ${slug}.`);
    error.status = 404;
    throw error;
  }
  const extension = image.file.slice(image.file.lastIndexOf('.')).toLowerCase();
  return writeHeroReveal({ root, buffer, extension, now });
}


