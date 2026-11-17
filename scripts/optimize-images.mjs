/**
 * Sincroniza la biblioteca de imágenes del portafolio.
 *
 * Uso:  npm run optimize
 *
 * - Lee los originales de "FOTOS PARA LA GALERIA DE IMAGENES" sin modificarlos.
 * - Genera en assets/img/works/ las variantes que falten (480, 1000 y 1600 en
 *   WebP y AVIF).
 * - Escribe content/library.json con dimensiones, peso y fecha de cada original.
 *
 * Requiere ffmpeg y ffprobe disponibles en el PATH. El retrato del hero se
 * gestiona desde el estudio (`npm run studio`), no desde este script.
 */
import { join } from 'node:path';
import { syncLibrary } from './studio/library.mjs';
import { probe, encodeImage } from './studio/ffmpeg.mjs';

const { images, encoded } = await syncLibrary({
  sourceDir: 'FOTOS PARA LA GALERIA DE IMAGENES',
  outDir: join('assets', 'img', 'works'),
  libraryFile: join('content', 'library.json'),
  probe,
  encode: encodeImage,
});

console.log(`Biblioteca: ${images.length} imágenes; ${encoded.length} variantes nuevas.`);
