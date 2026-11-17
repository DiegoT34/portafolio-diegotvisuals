/**
 * Genera versiones optimizadas (WebP) de las fotografías del portafolio.
 *
 * Uso:  npm run optimize
 *
 * - Lee los originales de "FOTOS PARA LA GALERIA DE IMAGENES" sin modificarlos.
 * - Escribe derivados en assets/img/works/ con tres anchos (480, 1000, 1600).
 * - Genera el retrato del hero (con transparencia) en assets/img/.
 * - Escribe scripts/works-manifest.json con dimensiones y slugs.
 *
 * Requiere ffmpeg y ffprobe disponibles en el PATH.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, readdir, writeFile, stat } from 'node:fs/promises';
import { join, extname, parse } from 'node:path';

const run = promisify(execFile);
const ROOT = process.cwd();
const SOURCE = join(ROOT, 'FOTOS PARA LA GALERIA DE IMAGENES');
const OUT = join(ROOT, 'assets', 'img', 'works');
const HERO_OUT = join(ROOT, 'assets', 'img');
const WIDTHS = [480, 1000, 1600];
const EXTENSIONS = new Set(['.jpg', '.jpeg', '.png']);
const CONCURRENCY = 3;
const AVIF_CRF = 26;

const slugify = (name) =>
  name
    .toLowerCase()
    .replace(/\.(jpe?g|png)$/i, '')
    .replace(/&/g, 'y')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

const exists = async (file) => {
  try {
    const stats = await stat(file);
    return stats.size > 1000;
  } catch {
    return false;
  }
};

async function probe(file) {
  const { stdout } = await run('ffprobe', [
    '-v', 'error',
    '-select_streams', 'v:0',
    '-show_entries', 'stream=width,height',
    '-of', 'json',
    file,
  ]);
  const stream = JSON.parse(stdout).streams[0];
  return { width: stream.width, height: stream.height };
}

async function encode(input, output, width) {
  await run('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-vf', `scale='min(${width},iw)':-2`,
    '-c:v', 'libwebp',
    '-quality', '82',
    '-compression_level', '5',
    '-preset', 'photo',
    output,
  ]);
}

async function encodeAvif(input, output, width) {
  await run('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-vf', `scale='min(${width},iw)':-2`,
    '-c:v', 'libsvtav1',
    '-preset', '8',
    '-crf', String(AVIF_CRF),
    '-still-picture', '1',
    '-pix_fmt', 'yuv420p',
    '-svtav1-params', 'pred-struct=1',
    '-map_metadata', '-1',
    output,
  ]);
}

async function processImage(file) {
  const slug = slugify(file);
  const input = join(SOURCE, file);
  const { width, height } = await probe(input);

  const variants = [];
  for (const w of WIDTHS) {
    const webp = join(OUT, `${slug}-${w}.webp`);
    if (!(await exists(webp))) {
      await encode(input, webp, w);
    }

    const avif = join(OUT, `${slug}-${w}.avif`);
    if (!(await exists(avif))) {
      try {
        await encodeAvif(input, avif, w);
      } catch {
        console.warn(`\n  AVIF omitido: ${slug}-${w}`);
      }
    }

    variants.push(w);
  }

  return { slug, file, width, height, variants };
}

async function pool(items, limit, worker) {
  const results = [];
  let index = 0;

  async function next() {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
      process.stdout.write(`\r  ${index}/${items.length} imágenes procesadas`);
    }
  }

  await Promise.all(Array.from({ length: limit }, next));
  process.stdout.write('\n');
  return results;
}

async function buildHero() {
  const input = join(ROOT, 'MI FOTO.png');
  // Recorte del área con transparencia (detectado del PNG original).
  const filter = 'crop=2352:2124:131:466';
  for (const width of [900, 1500]) {
    const output = join(HERO_OUT, `portrait-${width}.webp`);
    if (await exists(output)) continue;
    await run('ffmpeg', [
      '-y', '-loglevel', 'error',
      '-i', input,
      '-vf', `${filter},scale=${width}:-2`,
      '-c:v', 'libwebp',
      '-quality', '90',
      '-pix_fmt', 'yuva420p',
      '-compression_level', '6',
      output,
    ]);
  }
  console.log('  Retrato del hero listo.');
}

async function main() {
  await mkdir(OUT, { recursive: true });
  await mkdir(HERO_OUT, { recursive: true });

  const files = (await readdir(SOURCE)).filter((f) =>
    EXTENSIONS.has(extname(f).toLowerCase())
  );

  console.log(`Optimizando ${files.length} fotografías…`);
  const works = await pool(files, CONCURRENCY, processImage);
  works.sort((a, b) => a.file.localeCompare(b.file));

  await buildHero();

  await writeFile(
    join(ROOT, 'scripts', 'works-manifest.json'),
    JSON.stringify(works, null, 2),
    'utf8'
  );

  const total = files.length * WIDTHS.length;
  console.log(`\nListo: ${total} imágenes en WebP y AVIF dentro de assets/img/works/`);
}

main().catch((error) => {
  console.error('\nError:', error);
  process.exitCode = 1;
});
