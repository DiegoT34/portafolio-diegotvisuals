/**
 * Resuelve rutas de la carpeta pública (`assets/`) contra el base del sitio.
 *
 * El sitio vive en GitHub Pages: https://diegot34.github.io/portafolio-diegotvisuals/
 * Por eso todas las URLs absolutas (`/img/…`, `/video/…`, `/cv/…`, `/sw.js`)
 * deben pasar por `asset()`. Vite define `import.meta.env.BASE_URL` con el
 * `base` configurado en `vite.config.js` (también en el estudio, que usa el
 * mismo pipeline de Vite en middleware mode).
 *
 * Fuera de Vite (pruebas con `node --test`) no hay `import.meta.env`: el
 * guardián devuelve '/' y las rutas quedan absolutas como antes.
 */
export function asset(path) {
  const env = import.meta.env;
  let base = env && env.BASE_URL;
  if (!base && typeof location !== 'undefined') {
    // Estudio serverless: los módulos js/ se sirven junto al sitio, desde
    // /<owner>/<repo>/estudio-x7k2/. El base se deduce de la propia URL.
    const match = location.pathname.match(/^(.*\/)estudio-x7k2\/?/);
    base = match ? match[1] : '/';
  }
  return `${base || '/'}${String(path).replace(/^\/+/, '')}`;
}