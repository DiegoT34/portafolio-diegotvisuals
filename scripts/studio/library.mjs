import { createHash } from 'node:crypto';
import { mkdir, readdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { slugify, uniqueSlug } from './paths.mjs';

export const WIDTHS = [480, 1000, 1600];
export const FORMATS = ['avif', 'webp'];
const IMAGE_EXT = /\.(jpe?g|png|webp)$/i;
const MIN_BYTES = 1000;
// Copiar o descomprimir un ZIP redondea mtime hasta ~2 s sin cambiar el
// contenido. Sin tolerancia, cada subida recodificaría todas las variantes.
const MTIME_TOLERANCE_MS = 2500;

export function planVariants(entry) {
  return WIDTHS.flatMap((width) =>
    FORMATS.map((format) => ({
      width,
      format,
      file: `${entry.slug}-${width}.${format}`,
    }))
  );
}

async function size(file) {
  try {
    return (await stat(file)).size;
  } catch {
    return 0;
  }
}

export async function syncLibrary({ sourceDir, outDir, libraryFile, probe, encode }) {
  await mkdir(outDir, { recursive: true });
  const files = (await readdir(sourceDir)).filter((file) => IMAGE_EXT.test(file));

  let previous = { images: [] };
  try {
    previous = JSON.parse(await readFile(libraryFile, 'utf8'));
  } catch {}

  const previousByFile = new Map(previous.images.map((image) => [image.file, image]));
  const reserved = new Set(previous.images.map((image) => image.slug));
  const used = new Set();
  const images = [];
  const encoded = [];

  for (const file of files.sort((a, b) => a.localeCompare(b))) {
    const previousEntry = previousByFile.get(file);
    // Los slugs ya asignados se reservan: borrar o renombrar un archivo no
    // hace que otro herede su slug (y su caché). Los archivos conocidos
    // conservan siempre el slug que ya tenían.
    const slug =
      previousEntry && !used.has(previousEntry.slug)
        ? previousEntry.slug
        : uniqueSlug(slugify(file), new Set([...used, ...reserved]));
    used.add(slug);

    const abs = join(sourceDir, file);
    const stats = await stat(abs);
    let entry = previousEntry && previousEntry.slug === slug ? previousEntry : undefined;
    const changed =
      !entry ||
      entry.size !== stats.size ||
      Math.abs(entry.mtimeMs - stats.mtimeMs) > MTIME_TOLERANCE_MS;

    if (changed) {
      const { width, height } = await probe(abs);
      entry = {
        slug,
        file,
        w: width,
        h: height,
        widths: WIDTHS,
        formats: FORMATS,
        size: stats.size,
        mtimeMs: stats.mtimeMs,
      };
    }
    // Las entradas antiguas no tenían hash: se rellena al sincronizar.
    if (!entry.sha256) {
      entry.sha256 = createHash('sha256').update(await readFile(abs)).digest('hex');
    }

    for (const width of WIDTHS) {
      for (const format of FORMATS) {
        const output = join(outDir, `${slug}-${width}.${format}`);
        // Si el original cambió, se regeneran todas sus variantes.
        if (!changed && (await size(output)) > MIN_BYTES) continue;
        await encode({ input: abs, output, width, format });
        encoded.push(output);
      }
    }

    images.push(entry);
  }

  const temp = `${libraryFile}.tmp-${process.pid}`;
  await writeFile(temp, JSON.stringify({ images }, null, 2));
  await rename(temp, libraryFile);
  return { images, encoded };
}
