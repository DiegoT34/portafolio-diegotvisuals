import { existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// Los binarios se incluyen en tools/ para no depender de PATH. Si no están,
// se mantiene el comportamiento anterior de buscarlos en el PATH.
const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const suffix = process.platform === 'win32' ? '.exe' : '';

function resolve(name) {
  const bundled = join(root, 'tools', `${name}${suffix}`);
  return existsSync(bundled) ? bundled : name;
}

export const ffmpegBinary = resolve('ffmpeg');
export const ffprobeBinary = resolve('ffprobe');
