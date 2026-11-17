import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { getAiStatus, connectAi, disconnectAi, translateTexts } from '../scripts/studio/ai.mjs';

function response(body, status = 200) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  };
}

test('connectAi guarda la clave sin exponerla en el estado', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  const status = await connectAi({ key: 'clave-secreta', file });
  assert.equal(status.configured, true);
  assert.equal('key' in status, false);
  const saved = JSON.parse(await readFile(file, 'utf8'));
  assert.equal(saved.key, 'clave-secreta');
  assert.equal((await getAiStatus({ file })).configured, true);
  await disconnectAi({ file });
  assert.equal((await getAiStatus({ file })).configured, false);
});

test('translateTexts conserva placeholders y rechaza cambios', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc:fx', file });
  const calls = [];
  const fetchImpl = async (url, options) => {
    calls.push({ url, options });
    return response({
      translations: JSON.parse(options.body).text.map((text) => ({
        text: text.replaceAll('{count}', '{COUNT}'),
      })),
    });
  };
  const result = await translateTexts({
    texts: ['Hola {count}'],
    target: 'EN',
    file,
    fetchImpl,
  });
  assert.match(calls[0].url, /api-free\.deepl\.com/);
  assert.equal(result.translations[0], 'Hola {COUNT}');

  await assert.rejects(
    translateTexts({
      texts: ['Hola {count}'],
      target: 'EN',
      file,
      fetchImpl: async () => response({ translations: [{ text: 'Hola {otro}' }] }),
    }),
    /placeholders/i
  );
});

test('protectTokens conserva slugs y números aunque DeepL los altere', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc:fx', file });
  const original = 'La foto mg-0004 del 2024 tiene 1200 px y {count}';
  const result = await translateTexts({
    texts: [original],
    target: 'EN',
    file,
    fetchImpl: async (_url, options) => ({
      ok: true,
      status: 200,
      json: async () => {
        let translated = JSON.parse(options.body).text[0];
        translated = translated.replace(/\d+/g, '99');
        return { translations: [{ text: translated }] };
      },
    }),
  });
  assert.match(result.translations[0], /mg-0004/);
  assert.match(result.translations[0], /2024/);
  assert.match(result.translations[0], /1200/);
  assert.match(result.translations[0], /\{count\}/i);
});

test('translateTexts valida lote y target', async () => {
  const file = join(await mkdtemp(join(tmpdir(), 'dgv-ai-')), 'ai.json');
  await connectAi({ key: 'abc', file });
  await assert.rejects(
    translateTexts({ texts: [], target: 'EN', file, fetchImpl: async () => response({}) }),
    /textos/i
  );
  await assert.rejects(
    translateTexts({ texts: ['a'], target: 'XX', file, fetchImpl: async () => response({}) }),
    /idioma/i
  );
});
