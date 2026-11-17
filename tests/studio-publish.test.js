import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { tarArgs, createZip, previewArgs } from '../scripts/studio/publish.mjs';

const run = promisify(execFile);

test('tarArgs comprime el contenido de dist con rutas internas', () => {
  const args = tarArgs({
    distDir: 'C:/proyecto/dist',
    zipPath: 'C:/proyecto/publish/x.zip',
  });
  assert.deepEqual(args, [
    '-a',
    '-c',
    '-f',
    'C:/proyecto/publish/x.zip',
    '-C',
    'C:/proyecto/dist',
    '.',
  ]);
});

test('createZip genera un ZIP legible y cuenta entradas', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-zip-'));
  const dist = join(root, 'dist');
  await mkdir(join(dist, 'assets'), { recursive: true });
  await writeFile(join(dist, 'index.html'), '<h1>hola</h1>');
  await writeFile(join(dist, 'assets', 'app.js'), 'console.log(1)');
  const zipPath = join(root, 'publish', 'portafolio.zip');

  const result = await createZip({ distDir: dist, zipPath });
  assert.ok(result.bytes > 0);
  assert.ok(result.entries >= 2);

  const list = await run('tar.exe', ['-tf', zipPath]);
  assert.match(list.stdout, /index\.html/);
  assert.match(list.stdout, /assets\/app\.js/);
});

test('previewArgs usa el puerto estricto', () => {
  assert.deepEqual(previewArgs({ port: 4174 }), [
    'preview',
    '--port',
    '4174',
    '--strictPort',
  ]);
});
