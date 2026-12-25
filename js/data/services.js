/**
 * Servicios ofrecidos. La fuente de verdad es `content/services.json`.
 * Las imágenes se referencian por slug de la biblioteca y los videos por
 * su URL base + versión; aquí se resuelven a URLs listas para el DOM.
 */
import servicesData from '../../content/services.json' with { type: 'json' };
import es from '../../content/i18n/es.json' with { type: 'json' };
import { asset } from '../asset.js';

const image = (slug, width = 1000) => ({
  type: 'image',
  src: asset(`/img/works/${slug}-${width}.avif`),
  fallback: asset(`/img/works/${slug}-${width}.webp`),
});

const withVersion = (value, version) =>
  `${value}${value.includes('?') ? '&' : '?'}v=${version}`;

export const services = servicesData.map((service, index) => ({
  ...service,
  number: String(index + 1).padStart(2, '0'),
  tagCount: es.services.items[service.id]?.tags?.length ?? 0,
  media: service.media.map((item) => {
    if (item.type === 'image') return { ...item, ...image(item.slug) };
    const version = item.version ?? 1;
    return {
      ...item,
      src: withVersion(asset(item.src), version),
      poster: withVersion(asset(item.poster), version),
    };
  }),
}));
