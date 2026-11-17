/**
 * Carrusel de formatos verticales (9:16).
 * Mientras llegan las piezas definitivas, se reutilizan los reels locales.
 * Las URLs llevan versión para invalidar la caché del service worker.
 * Los títulos y categorías viven en los diccionarios de i18n.
 */

export const verticalVideos = [
  {
    id: 'brand',
    src: '/video/reel-1.mp4?v=2',
    poster: '/video/reel-poster-1.webp',
  },
  {
    id: 'live',
    src: '/video/reel-2.mp4?v=2',
    poster: '/video/reel-poster-2.webp',
  },
  {
    id: 'vertical',
    src: '/video/reel-1.mp4?v=2',
    poster: '/video/reel-poster-3.webp',
  },
  {
    id: 'product',
    src: '/video/reel-2.mp4?v=2',
    poster: '/video/reel-poster-4.webp',
  },
  {
    id: 'aftermovie',
    src: '/video/reel-1.mp4?v=2',
    poster: '/video/reel-poster-5.webp',
  },
];
