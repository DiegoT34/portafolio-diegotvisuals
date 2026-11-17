import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, cp, readFile, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readContent, saveContent, listBackups, restoreBackup } from '../scripts/studio/content.mjs';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'dgv-store-'));
  await cp('content', join(root, 'content'), { recursive: true });
  await cp('assets/cv', join(root, 'assets', 'cv'), { recursive: true });
  await rm(join(root, 'content', '.backups'), { recursive: true, force: true });
  await rm(join(root, 'content', '.trash'), { recursive: true, force: true });
  return root;
}

const options = (root) => ({ root, fileExists: () => true });

test('readContent devuelve contenido, hashes y biblioteca', async () => {
  const root = await fixture();
  const { content, hashes, library } = await readContent(root);
  assert.equal(content.site.email, 'diegotvisuals@gmail.com');
  const source = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.ok(library.images.length > 0);
  assert.equal(library.images.length, source.images.length);
  assert.match(hashes['content/site.json'], /^[a-f0-9]{64}$/);
});

test('un cambio inválido no escribe ni crea copia', async () => {
  const root = await fixture();
  const { hashes } = await readContent(root);
  await assert.rejects(
    () =>
      saveContent({
        ...options(root),
        changes: { site: { email: 'roto' } },
        baseHashes: hashes,
      }),
    (error) => error.code === 'VALIDATION'
  );
  const site = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(site.email, 'diegotvisuals@gmail.com');
  assert.deepEqual(await listBackups(root), []);
});

test('un cambio válido escribe, copia y devuelve hashes nuevos', async () => {
  const root = await fixture();
  const before = await readContent(root);
  const site = { ...before.content.site, email: 'nuevo@ejemplo.com' };
  const result = await saveContent({
    ...options(root),
    changes: { site },
    baseHashes: before.hashes,
  });

  const saved = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(saved.email, 'nuevo@ejemplo.com');
  assert.notEqual(result.hashes['content/site.json'], before.hashes['content/site.json']);

  const backups = await listBackups(root);
  assert.equal(backups.length, 1);
  const old = JSON.parse(
    await readFile(join(root, 'content', '.backups', backups[0].id, 'content', 'site.json'), 'utf8')
  );
  assert.equal(old.email, 'diegotvisuals@gmail.com');
});

test('detecta conflicto si el archivo cambió por fuera', async () => {
  const root = await fixture();
  const before = await readContent(root);
  const path = join(root, 'content', 'site.json');
  const external = JSON.parse(await readFile(path, 'utf8'));
  external.email = 'externo@ejemplo.com';
  await writeFile(path, JSON.stringify(external, null, 2));

  await assert.rejects(
    () =>
      saveContent({
        ...options(root),
        changes: { site: { ...before.content.site, email: 'propio@ejemplo.com' } },
        baseHashes: before.hashes,
      }),
    (error) => error.code === 'CONFLICT'
  );
  const site = JSON.parse(await readFile(path, 'utf8'));
  assert.equal(site.email, 'externo@ejemplo.com');
});

test('restaura una copia completa', async () => {
  const root = await fixture();
  const before = await readContent(root);
  await saveContent({
    ...options(root),
    changes: { site: { ...before.content.site, email: 'nuevo@ejemplo.com' } },
    baseHashes: before.hashes,
  });
  const [backup] = await listBackups(root);
  await restoreBackup({ root, id: backup.id });
  const site = JSON.parse(await readFile(join(root, 'content', 'site.json'), 'utf8'));
  assert.equal(site.email, 'diegotvisuals@gmail.com');
});
