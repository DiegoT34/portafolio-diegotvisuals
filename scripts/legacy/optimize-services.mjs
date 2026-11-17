/**
 * OBSOLETO: las imágenes de servicios usan la biblioteca única (1000 px).
 * Se conserva solo como referencia histórica.
 *
 * Optimiza las imágenes de la vista previa de servicios (diseño, branding,
 * edición) en AVIF y WebP.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

const run = promisify(execFile);
const ROOT = process.cwd();
const SRC = join(ROOT, 'FOTOS PARA LA GALERIA DE IMAGENES');
const OUT = join(ROOT, 'assets', 'img', 'services');
const WIDTHS = [800, 1200];

const jobs = [
  { input: 'DISEÑO GRAFICO.jpg', slug: 'diseno-grafico' },
  { input: 'BRANDING.png', slug: 'branding' },
  { input: 'EDICION.jpg', slug: 'edicion' },
];

async function exists(file) {
  try {
    return (await stat(file)).size > 1000;
  } catch {
    return false;
  }
}

async function encode(input, output, width, format) {
  const common = [
    '-y', '-loglevel', 'error',
    '-i', input,
    '-vf', `scale='min(${width},iw)':-2`,
    '-map_metadata', '-1',
  ];

  if (format === 'avif') {
    await run('ffmpeg', [
      ...common,
      '-c:v', 'libsvtav1',
      '-preset', '8',
      '-crf', '26',
      '-still-picture', '1',
      '-pix_fmt', 'yuv420p',
      '-svtav1-params', 'pred-struct=1',
      output,
    ]);
  } else {
    await run('ffmpeg', [
      ...common,
      '-c:v', 'libwebp',
      '-quality', '82',
      '-compression_level', '5',
      '-preset', 'photo',
      output,
    ]);
  }
}

async function main() {
  await mkdir(OUT, { recursive: true });

  for (const job of jobs) {
    console.log(`Optimizando ${job.input}…`);
    for (const width of WIDTHS) {
      for (const format of ['avif', 'webp']) {
        const output = join(OUT, `${job.slug}-${width}.${format}`);
        if (await exists(output)) continue;
        await encode(join(SRC, job.input), output, width, format);
      }
    }
  }

  console.log('Imágenes de servicios listas en assets/img/services/');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
