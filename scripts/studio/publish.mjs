import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { mkdir, stat } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { zipName } from './paths.mjs';

const run = promisify(execFile);

export function buildArgs({ root }) {
  return [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), 'build'];
}

export function tarArgs({ distDir, zipPath }) {
  return ['-a', '-c', '-f', zipPath, '-C', distDir, '.'];
}

export function previewArgs({ port = 4174 } = {}) {
  return ['preview', '--port', String(port), '--strictPort'];
}

export async function createZip({ distDir, zipPath, tar = 'tar.exe' }) {
  await mkdir(dirname(zipPath), { recursive: true });
  await run(tar, tarArgs({ distDir, zipPath }));
  const bytes = (await stat(zipPath)).size;
  const listing = await run(tar, ['-tf', zipPath]);
  const entries = listing.stdout.trim().split(/\r?\n/).filter(Boolean).length;
  return { zipPath, bytes, entries };
}

export async function buildSite({ root, runBuild = run }) {
  const started = Date.now();
  await runBuild(process.execPath, buildArgs({ root }), {
    cwd: root,
    maxBuffer: 10 * 1024 * 1024,
  });
  return { durationMs: Date.now() - started };
}

export async function publish({ root, now = new Date(), runBuild }) {
  const build = await buildSite({ root, runBuild });
  const zip = await createZip({
    distDir: join(root, 'dist'),
    zipPath: join(root, 'publish', zipName(now)),
  });
  return { ...build, ...zip };
}
