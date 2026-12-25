import { createServer as createViteServer } from 'vite';
import { execFile } from 'node:child_process';
import { startStudioServer } from './studio/server.mjs';

const vite = await createViteServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'spa',
});

const studio = await startStudioServer({
  root: process.cwd(),
  port: Number(process.env.STUDIO_PORT ?? 4317),
  middleware: vite.middlewares,
});

console.log(`\n  Estudio: ${studio.url}/estudio-x7k2/\n`);
if (process.platform === 'win32') {
  execFile('cmd', ['/c', 'start', '', `${studio.url}/estudio-x7k2/`]);
}

async function shutdown() {
  await studio.close();
  await vite.close();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
