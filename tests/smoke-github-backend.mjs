/**
 * Smoke test del backend GitHub del estudio (modo serverless).
 * Simula en node el entorno del navegador y ejercita:
 * load, githubStatus, preflight, check, IA, deploy y save (commit real).
 *
 * Ejecutar con:  node tests/smoke-github-backend.mjs
 */

// --- globals de navegador ---
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};
globalThis.location = {
  pathname: '/portafolio-diegotvisuals/estudio-x7k2/',
  hostname: 'diegot34.github.io',
  href: 'https://diegot34.github.io/portafolio-diegotvisuals/estudio-x7k2/',
};
// node 24 ya trae navigator (con platform); no hace falta shim.

const { createGithubBackend } = await import('../estudio-x7k2/backend-github.js');

const assert = (condition, label) => {
  if (!condition) throw new Error(`FALLO: ${label}`);
  console.log(`ok · ${label}`);
};

const token = process.env.GITHUB_TOKEN;
if (token) localStorage.setItem('dgv-gh-token', token);
const backend = createGithubBackend();

// 1. Estado del repo
const status = await backend.githubStatus();
assert(status.configured === true, 'githubStatus detecta el repo');
assert(status.repo === 'diegot34/portafolio-diegotvisuals', 'githubStatus devuelve owner/repo');
assert(status.site?.url === 'https://diegot34.github.io/portafolio-diegotvisuals/', 'githubStatus construye la URL del sitio en minúsculas');
assert(status.actionsUrl === 'https://github.com/diegot34/portafolio-diegotvisuals/actions', 'githubStatus enlaza Actions');
assert(Boolean(status.lastCommit?.sha), 'githubStatus trae el último commit');

// 2. Carga de contenido (con token → API; sin token → archivos servidos)
const loaded = await backend.load();
assert(loaded.content.site?.email === 'diegotvisuals@gmail.com', 'load lee content/site.json');
assert(loaded.library.images.length > 0, `load lee la biblioteca (${loaded.library.images.length} imágenes)`);
assert(loaded.hashes['content/site.json'], 'load calcula hashes');

// 3. Preflight y check
const pre = await backend.preflight(['works'], status);
assert(pre.blocking.some((item) => item.id === 'unsaved'), 'preflight bloquea cambios sin guardar');
const check = await backend.check();
assert(Array.isArray(check.errors) && Array.isArray(check.warnings), 'check valida el contenido');
assert(/npm test/.test(check.tests.stdout), 'check avisa que npm test es solo local');

// 4. IA (localStorage)
assert((await backend.aiStatus()).configured === false, 'aiStatus sin clave');
await backend.aiConnect('deepl-clave-prueba');
assert((await backend.aiStatus()).configured === true, 'aiConnect guarda la clave');
await backend.aiDisconnect();
assert((await backend.aiStatus()).configured === false, 'aiDisconnect la borra');

// 5. Deploy (trabajo asíncrono)
const { id } = backend.githubDeployStart();
let job = backend.githubDeployStatus(id);
while (!job.done && !job.error) {
  await new Promise((resolve) => setTimeout(resolve, 150));
  job = backend.githubDeployStatus(id);
}
assert(job.done === true, 'githubDeployStart completa el trabajo');
assert(job.result?.deploy?.url === 'https://diegot34.github.io/portafolio-diegotvisuals/', 'el trabajo devuelve la URL del sitio');

// 6. Save con token → commit real vía API
if (token) {
  const site = structuredClone(loaded.content.site);
  const saved = await backend.save({ site }, loaded.hashes);
  assert(saved.hashes['content/site.json'], 'save devuelve hashes nuevos');
  assert(saved.backupId === null, 'save no crea copias locales');
  const fresh = await fetch(
    'https://api.github.com/repos/DiegoT34/portafolio-diegotvisuals/contents/content/site.json?ref=master',
    { headers: { accept: 'application/vnd.github.raw' } }
  );
  const updated = await fresh.json();
  assert(updated.email === site.email, 'el commit quedó en GitHub (contenido verificado)');
  const lastCommit = await backend.githubStatus();
  assert(/^content: site/.test(lastCommit.lastCommit?.subject ?? ''), `save commitea: "${lastCommit.lastCommit?.subject}"`);
} else {
  console.log('· save con token omitido (define GITHUB_TOKEN)');
}

console.log('\nSmoke test del backend GitHub: TODO OK');