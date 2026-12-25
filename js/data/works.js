/**
 * Datos de la galería "Mi trabajo".
 * La fuente de verdad es `content/works.json` (orden y categoría) y
 * `content/library.json` (dimensiones de cada imagen).
 * Edita el contenido con `npm run studio`.
 */
import worksData from '../../content/works.json' with { type: 'json' };
import library from '../../content/library.json' with { type: 'json' };
import { asset } from '../asset.js';

const dimensions = new Map(library.images.map((image) => [image.slug, image]));

export const categories = worksData.categories;

export const works = worksData.items.map((item) => {
  const image = dimensions.get(item.slug);
  return {
    ...item,
    w: image?.w ?? 1600,
    h: image?.h ?? 1600,
  };
});

export const getWorkImage = (slug, width = 1000, format = 'webp') =>
  asset(`/img/works/${slug}-${width}.${format}`);
