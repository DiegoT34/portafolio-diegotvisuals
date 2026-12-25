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
  const base = (env && env.BASE_URL) || '/';
  return `${base}${String(path).replace(/^\/+/, '')}`;
}