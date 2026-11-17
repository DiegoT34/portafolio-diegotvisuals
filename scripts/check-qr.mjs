import { readFileSync } from 'node:fs';
import { PNG } from 'pngjs';
import jsQR from 'jsqr';

const file = process.argv[2] ?? 'qr-scan.png';
const png = PNG.sync.read(readFileSync(file));
const result = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);

if (!result) {
  console.log('QR no detectado');
  process.exitCode = 1;
} else {
  console.log('QR:', result.data);
}
