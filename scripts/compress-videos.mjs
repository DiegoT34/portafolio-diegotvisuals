/**
 * Comprime los reels y genera sus pósters para la vista previa de servicios.
 * Ejecutar: node scripts/compress-videos.mjs
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import { ffmpegBinary } from './studio/binaries.mjs';

const run = promisify(execFile);
const ROOT = process.cwd();
const SRC = join(ROOT, 'FOTOS PARA LA GALERIA DE IMAGENES');
const OUT = join(ROOT, 'assets', 'video');

const jobs = [
  {
    input: 'REEL 1.MOV',
    output: 'reel-1.mp4',
    filter: "scale=-2:'min(960,ih)'",
    poster: 'reel-1.jpg',
  },
  {
    input: 'REEL 2.mp4',
    output: 'reel-2.mp4',
    filter: "scale=-2:'min(960,ih)'",
    poster: 'reel-2.jpg',
  },
];

const encode = (job) =>
  run(ffmpegBinary, [
    '-y', '-loglevel', 'error',
    '-i', join(SRC, job.input),
    '-vf', job.filter,
    '-c:v', 'libx264',
    '-preset', 'slower',
    '-crf', '28',
    '-maxrate', '300k',
    '-bufsize', '600k',
    '-profile:v', 'high',
    '-pix_fmt', 'yuv420p',
    '-an',
    '-movflags', '+faststart',
    join(OUT, job.output),
  ]);

const poster = (job) =>
  run(ffmpegBinary, [
    '-y', '-loglevel', 'error',
    '-ss', '1',
    '-i', join(SRC, job.input),
    '-vf', job.filter,
    '-frames:v', '1',
    '-q:v', '3',
    join(OUT, job.poster),
  ]);

async function main() {
  await mkdir(OUT, { recursive: true });

  for (const job of jobs) {
    console.log(`Comprimiendo ${job.input}…`);
    await encode(job);
    await poster(job);
  }

  console.log('Videos y pósters listos en assets/video/');
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
