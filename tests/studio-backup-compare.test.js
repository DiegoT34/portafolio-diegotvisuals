import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareBackup } from '../scripts/studio/content.mjs';

test('compareBackup marca iguales, distintos y missing', async () => {
  const root = await mkdtemp(join(tmpdir(), 'dgv-compare-'));
  await mkdir(join(root, 'content', '.backups', 'copia-1', 'content'), { recursive: true });
  await writeFile(join(root, 'content', 'site.json'), '{"a":1}');
  await writeFile(join(root, 'content', 'works.json'), '{"items":[]}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'content', 'site.json'), '{"a":1}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'content', 'works.json'), '{"items":[1]}');
  await writeFile(join(root, 'content', '.backups', 'copia-1', 'content', 'reels.json'), '[]');
  await writeFile(
    join(root, 'content', '.backups', 'copia-1', 'manifest.json'),
    JSON.stringify({
      id: 'copia-1',
      createdAt: '2026-11-17T00:00:00Z',
      files: ['content/site.json', 'content/works.json', 'content/reels.json'],
    })
  );
  try {
    const result = await compareBackup({ root, id: 'copia-1' });
    assert.deepEqual(
      result.files.map((item) => item.status),
      ['equal', 'different', 'missing']
    );
    assert.equal(result.files[0].backupSize, result.files[0].currentSize);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
