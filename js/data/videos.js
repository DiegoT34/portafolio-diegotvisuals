/**
 * Carrusel de formatos verticales (9:16).
 * La fuente de verdad es `content/reels.json`; la versión invalida la caché.
 */
import reels from '../../content/reels.json' with { type: 'json' };
import { asset } from '../asset.js';

export const verticalVideos = reels.map(({ version, ...reel }) => ({
  ...reel,
  src: `${asset(reel.src)}?v=${version}`,
  poster: `${asset(reel.poster)}?v=${version}`,
}));
