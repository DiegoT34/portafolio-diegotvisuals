import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { ffmpegBinary, ffprobeBinary } from './binaries.mjs';

const run = promisify(execFile);

export async function probe(file) {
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

export async function encodeImage({ input, output, width, format }) {
  const common = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    input,
    '-vf',
    `scale='min(${width},iw)':-2`,
    '-map_metadata',
    '-1',
  ];
  if (format === 'webp') {
    await run(ffmpegBinary, [
      ...common,
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-compression_level',
      '5',
      '-preset',
      'photo',
      output,
    ]);
    return;
  }
  await run(ffmpegBinary, [
    ...common,
    '-c:v',
    'libsvtav1',
    '-preset',
    '8',
    '-crf',
    '26',
    '-still-picture',
    '1',
    '-pix_fmt',
    'yuv420p',
    '-svtav1-params',
    'pred-struct=1',
    output,
  ]);
}

export async function encodeHeroReveal({ input, output, width, height, format }) {
  const common = [
    '-y',
    '-loglevel',
    'error',
    '-i',
    input,
    '-vf',
    `scale=${width}:${height}:force_original_aspect_ratio=increase,crop=${width}:${height}`,
    '-map_metadata',
    '-1',
  ];
  if (format === 'webp') {
    await run(ffmpegBinary, [
      ...common,
      '-c:v',
      'libwebp',
      '-quality',
      '82',
      '-compression_level',
      '5',
      '-preset',
      'photo',
      output,
    ]);
    return;
  }
  await run(ffmpegBinary, [
    ...common,
    '-c:v',
    'libsvtav1',
    '-preset',
    '8',
    '-crf',
    '26',
    '-still-picture',
    '1',
    '-pix_fmt',
    'yuv420p',
    '-svtav1-params',
    'pred-struct=1',
    output,
  ]);
}
