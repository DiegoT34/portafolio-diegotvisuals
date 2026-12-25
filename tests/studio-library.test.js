import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { syncLibrary, planVariants } from '../scripts/studio/library.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-library-'));
  const sourceDir = join(root, 'source');
  const outDir = join(root, 'out');
  const libraryFile = join(root, 'library.json');
  await mkdir(sourceDir, { recursive: true });
  await writeFile(join(sourceDir, 'DISEÑO GRAFICO.jpg'), 'x');
  await writeFile(join(sourceDir, 'foto.jpg'), 'x');
  await writeFile(join(sourceDir, 'foto.png'), 'x');
  return { root, sourceDir, outDir, libraryFile };
}

const probe = async () => ({ width: 4000, height: 3000 });

test('planVariants genera 3 anchos x 2 formatos', () => {
  const variants = planVariants({ slug: 'foto' });
  assert.equal(variants.length, 6);
  assert.ok(variants.some((variant) => variant.file === 'foto-1000.avif'));
});

test('syncLibrary crea variantes, resuelve colisiones y es idempotente', async () => {
  const { sourceDir, outDir, libraryFile } = await fixture();
  let encodes = 0;
  const encode = async ({ output }) => {
    encodes += 1;
    // Supera MIN_BYTES para que la segunda sincronización no recodifique.
    await writeFile(output, 'variant'.padEnd(1200, 'x'));
  };

  const first = await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(first.images.length, 3);
  assert.equal(encodes, 18);
  assert.ok(first.images.every((image) => /^[a-f0-9]{64}$/.test(image.sha256)));
  assert.ok(first.images.some((image) => image.slug === 'diseno-grafico'));

  const second = await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(second.images.length, 3);
  assert.equal(encodes, 18);

  const files = await readdir(outDir);
  assert.equal(files.length, 18);
});

test('syncLibrary no recodifica si el mtime se desplaza al copiar o descomprimir', async () => {
  const { sourceDir, outDir, libraryFile } = await fixture();
  let encodes = 0;
  const encode = async ({ output }) => {
    encodes += 1;
    await writeFile(output, 'variant'.padEnd(1200, 'x'));
  };

  await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(encodes, 18);

  // ZIP y copias redondean/ desplazan mtime hasta ~2 s sin tocar el contenido.
  const stored = JSON.parse(await readFile(libraryFile, 'utf8'));
  stored.images.forEach((image) => {
    image.mtimeMs += 1500;
  });
  await writeFile(libraryFile, JSON.stringify(stored));

  const again = await syncLibrary({ sourceDir, outDir, libraryFile, probe, encode });
  assert.equal(again.images.length, 3);
  assert.equal(encodes, 18, 'las variantes existentes no deben recodificarse');
});
