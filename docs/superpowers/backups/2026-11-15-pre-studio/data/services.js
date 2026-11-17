/**
 * Servicios ofrecidos.
 *
 * `media` define lo que se muestra en el panel de vista previa:
 *  - image: src AVIF y fallback WebP.
 *  - video: mp4 muteado y póster.
 * Los textos alternativos viven en los diccionarios de i18n.
 *
 * `rotate` activa la rotación automática mientras el cursor está sobre
 * el servicio: `interval` fijo (ms) o `range` aleatorio [min, max].
 */

const work = (slug, width = 1000) => ({
  type: 'image',
  src: `/img/works/${slug}-${width}.avif`,
  fallback: `/img/works/${slug}-${width}.webp`,
});

const service = (slug) => ({
  type: 'image',
  src: `/img/services/${slug}-800.avif`,
  fallback: `/img/services/${slug}-800.webp`,
});

export const services = [
  {
    id: 'portrait',
    number: '01',
    tagCount: 3,
    media: [work('mg-7832-1')],
  },
  {
    id: 'wedding',
    number: '02',
    tagCount: 3,
    media: [work('mg-3378-1')],
  },
  {
    id: 'video',
    number: '03',
    tagCount: 3,
    media: [
      {
        type: 'video',
        src: '/video/reel-1.mp4',
        poster: '/video/reel-1.jpg',
      },
      {
        type: 'video',
        src: '/video/reel-2.mp4',
        poster: '/video/reel-2.jpg',
      },
      service('edicion'),
    ],
    rotate: { range: [3000, 5000] },
  },
  {
    id: 'design',
    number: '04',
    tagCount: 3,
    media: [service('diseno-grafico'), service('branding')],
    rotate: { interval: 1500 },
  },
  {
    id: 'film',
    number: '05',
    tagCount: 3,
    media: [work('mg-8926')],
  },
];
