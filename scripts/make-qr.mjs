/**
 * Genera el QR de Instagram como SVG con fondo transparente y sube su `?v=`
 * en index.html. Ejecutar: node scripts/make-qr.mjs
 *
 * La URL sale de `content/site.json`; el estudio usa el mismo guardado.
 */
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { saveInstagramQr } from './studio/media.mjs';

let url = 'https://www.instagram.com/diegot_visuals';
try {
  const site = JSON.parse(await readFile(join('content', 'site.json'), 'utf8'));
  if (site.instagram) url = site.instagram;
} catch {}

const result = await saveInstagramQr({ root: process.cwd(), url });
console.log(`QR generado en assets/img/qr-instagram.svg (v=${result.version})`);
