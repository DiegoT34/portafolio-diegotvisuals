/**
 * Resuelve una ruta del sitio (img/, video/, cv/) según dónde corre el estudio:
 * - local: http://127.0.0.1:4317/studio/ → base http://127.0.0.1:4317/
 * - Pages: https://<owner>.github.io/<repo>/estudio-x7k2/ → base …/<repo>/
 * El estudio siempre vive un nivel bajo la base del sitio, así que `../`
 * desde su propia URL funciona en los dos modos.
 */
export function siteUrl(path) {
  const base = new URL('../', location.href);
  return new URL(String(path).replace(/^\/+/, ''), base).href;
}