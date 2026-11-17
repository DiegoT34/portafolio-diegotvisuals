import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  findUsages,
  deleteLibraryImage,
  listTrash,
  restoreTrash,
  emptyTrash,
} from '../scripts/studio/media.mjs';

const content = () => ({
  works: { items: [{ slug: 'usada', cat: 'retrato' }] },
  services: [{ id: 's1', media: [{ type: 'image', slug: 'usada' }] }],
  bestWorks: [{ id: 'c1', slug: 'usada' }],
});

test('findUsages detecta galería, servicios y casos', () => {
  const usages = findUsages(content(), 'usada');
  assert.deepEqual(usages.map((usage) => usage.type).sort(), ['best', 'gallery', 'service']);
  assert.deepEqual(findUsages(content(), 'libre'), []);
});

test('deleteLibraryImage bloquea si está en uso', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-trash-'));
  await assert.rejects(
    () => deleteLibraryImage({ root, content: content(), slug: 'usada' }),
    /en uso/
  );
});

test('deleteLibraryImage mueve original y variantes, y permite restaurar', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-trash-'));
  const source = join(root, 'FOTOS PARA LA GALERIA DE IMAGENES');
  const variants = join(root, 'assets', 'img', 'works');
  await mkdir(source, { recursive: true });
  await mkdir(variants, { recursive: true });
  await writeFile(join(source, 'libre.jpg'), 'original');
  await writeFile(join(variants, 'libre-1000.webp'), 'variant');
  await mkdir(join(root, 'content'), { recursive: true });
  await writeFile(
    join(root, 'content', 'library.json'),
    JSON.stringify({
      images: [
        {
          slug: 'libre',
          file: 'libre.jpg',
          w: 10,
          h: 10,
          widths: [1000],
          formats: ['webp'],
          size: 8,
          mtimeMs: 1,
        },
      ],
    })
  );

  const result = await deleteLibraryImage({
    root,
    content: { works: { items: [] }, services: [], bestWorks: [] },
    slug: 'libre',
  });
  assert.ok(result.trashId);
  assert.deepEqual(await readdir(source), []);
  assert.deepEqual(await readdir(variants), []);
  const afterDelete = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.deepEqual(afterDelete.images, []);

  const trash = await listTrash(root);
  assert.equal(trash.length, 1);
  assert.equal(trash[0].entry.slug, 'libre');
  assert.equal(trash[0].index, 0);

  await restoreTrash({ root, id: result.trashId });
  assert.deepEqual(await readdir(source), ['libre.jpg']);
  assert.deepEqual(await readdir(variants), ['libre-1000.webp']);
  const afterRestore = JSON.parse(await readFile(join(root, 'content', 'library.json'), 'utf8'));
  assert.equal(afterRestore.images[0].slug, 'libre');

  await deleteLibraryImage({
    root,
    content: { works: { items: [] }, services: [], bestWorks: [] },
    slug: 'libre',
  });
  await emptyTrash(root);
  assert.deepEqual(await listTrash(root), []);
});
