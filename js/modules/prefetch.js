import { bestWorks } from '../data/best-works.js';
import { services } from '../data/services.js';
import { getWorkImage } from '../data/works.js';

/**
 * Precarga en segundo plano los recursos que no son de la galería:
 * casos destacados e imágenes de servicios. Se ejecuta con prioridad baja,
 * poca concurrencia y después de que la portada haya tenido tiempo de cargar.
 */
export function prefetchExtras() {
  const connection = navigator.connection;
  if (
    connection?.saveData ||
    /(^|-)2g$/.test(connection?.effectiveType ?? '')
  ) {
    return;
  }

  const start = () => {
    const urls = [
      ...bestWorks.map((work) => getWorkImage(work.slug, 1600, 'avif')),
      ...services.flatMap((service) =>
        service.media
          .filter((item) => item.type === 'image')
          .map((item) => item.src)
      ),
    ];

    const unique = [...new Set(urls)];
    const CONCURRENCY = 2;
    let index = 0;
    let active = 0;

    const next = () => {
      while (active < CONCURRENCY && index < unique.length) {
        const url = unique[index++];
        active += 1;

        fetch(url, { priority: 'low' })
          .then((response) => (response.ok ? response.arrayBuffer() : null))
          .catch(() => null)
          .finally(() => {
            active -= 1;
            next();
          });
      }
    };

    next();
  };

  // Dar margen a la portada y a la primera pantalla antes de usar la red.
  setTimeout(() => {
    if ('requestIdleCallback' in window) {
      requestIdleCallback(start, { timeout: 6000 });
    } else {
      start();
    }
  }, 8000);
}
