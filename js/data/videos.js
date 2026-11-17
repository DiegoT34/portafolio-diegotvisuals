/**
 * Carrusel de formatos verticales (9:16).
 * La fuente de verdad es `content/reels.json`; la versión invalida la caché.
 */
import reels from '../../content/reels.json' with { type: 'json' };

export const verticalVideos = reels.map(({ version, ...reel }) => ({
  ...reel,
  src: `${reel.src}?v=${version}`,
  poster: `${reel.poster}?v=${version}`,
}));
