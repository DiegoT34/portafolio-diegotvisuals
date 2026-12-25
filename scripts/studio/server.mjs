import { execFile } from 'node:child_process';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createWriteStream, existsSync } from 'node:fs';
import { mkdir, readFile, rm } from 'node:fs/promises';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { extname, join } from 'node:path';
import { readContent, saveContent, listBackups, restoreBackup, compareBackup } from './content.mjs';
import { validateContent } from './validate.mjs';
import { buildPreflight } from './preflight.mjs';
import { publish, previewArgs } from './publish.mjs';
import { createJob, runDeployJob, getJob } from './deploy-job.mjs';
import { gitSync as syncGitRepo } from './git-sync.mjs';
import { assertInside } from './paths.mjs';
import { syncLibrary } from './library.mjs';
import { probe, encodeImage } from './ffmpeg.mjs';
import { ffmpegBinary, ffprobeBinary } from './binaries.mjs';
import {
  clearNetlify,
  connectNetlify,
  deployToNetlify,
  getNetlifyStatus,
  listNetlifyDeploys,
  restoreNetlifyDeploy,
} from './netlify.mjs';
import {
  aiConfigFile,
  getAiStatus,
  connectAi,
  disconnectAi,
  translateTexts,
} from './ai.mjs';
import {
  saveImage,
  deleteLibraryImage,
  listTrash,
  restoreTrash,
  emptyTrash,
  saveReel,
  savePortrait,
  saveCv,
  saveInstagramQr,
  cleanOrphanMedia,
  saveHeroReveal,
  saveHeroRevealFromLibrary,
  readHeroRevealVersion,
} from './media.mjs';

const MAX_JSON = 2 * 1024 * 1024;
const MAX_VIDEO = 1536 * 1024 * 1024;
let previewProcess = null;

function isLocalOrigin(origin) {
  if (!origin) return true;
  try {
    const url = new URL(origin);
    return ['127.0.0.1', 'localhost', '::1'].includes(url.hostname);
  } catch {
    return false;
  }
}

function send(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'content-length': Buffer.byteLength(data),
    'cache-control': 'no-store',
  });
  res.end(data);
}

async function readJsonBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_JSON) throw Object.assign(new Error('Cuerpo demasiado grande.'), { status: 413 });
    chunks.push(chunk);
  }
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw Object.assign(new Error('JSON inválido.'), { status: 400 });
  }
}

function fileExistsFor(root) {
  return (publicPath) => {
    if (!publicPath || !publicPath.startsWith('/')) return false;
    if (publicPath.startsWith('/cv/')) return existsSync(join(root, 'assets', publicPath));
    if (publicPath.startsWith('/img/')) return existsSync(join(root, 'assets', publicPath));
    if (publicPath.startsWith('/video/')) return existsSync(join(root, 'assets', publicPath));
    return false;
  };
}

function toolAvailable(command) {
  return new Promise((resolve) => {
    execFile(command, ['-version'], (error) => resolve(!error));
  });
}

export async function startStudioServer({
  root,
  port = 4317,
  host = '127.0.0.1',
  middleware = (req, res) => res.end(''),
  deps = {},
}) {
  const fileExists = deps.fileExists ?? fileExistsFor(root);
  const heroRevealSave = deps.saveHeroReveal ?? saveHeroReveal;
  const heroRevealFromLibrary = deps.saveHeroRevealFromLibrary ?? saveHeroRevealFromLibrary;
  const heroRevealVersion = deps.readHeroRevealVersion ?? readHeroRevealVersion;
  const netlifyFetch = deps.netlifyFetch ?? fetch;
  const netlifyDeps = {
    fetchImpl: netlifyFetch,
    ...(deps.netlifyFile ? { file: deps.netlifyFile } : {}),
  };
  const aiFile = deps.aiFile ?? aiConfigFile();
  let chain = Promise.resolve();
  const serialize = (task) => {
    const next = chain.then(task, task);
    chain = next.catch(() => {});
    return next;
  };

  const server = createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname.startsWith('/api/')) {
      if (!isLocalOrigin(req.headers.origin)) {
        return send(res, 403, { error: 'Origen no permitido.' });
      }

      try {
        if (url.pathname === '/api/netlify/deploy/start' && req.method === 'POST') {
          const { id } = createJob();
          runDeployJob({
            id,
            root,
            publishImpl: deps.publishImpl ?? publish,
            deployImpl: (args) => deployToNetlify({ root, ...netlifyDeps, ...args }),
            gitSync: deps.gitSync ?? ((args) => syncGitRepo(args)),
            onPhase: () => {},
          }).catch(() => {});
          return send(res, 200, { id });
        }
        if (url.pathname === '/api/netlify/deploy/status' && req.method === 'GET') {
          const job = getJob(url.searchParams.get('id') ?? '');
          if (!job) return send(res, 404, { error: 'Trabajo no encontrado.' });
          return send(res, 200, job);
        }

        return await serialize(async () => {
          if (url.pathname === '/api/content' && req.method === 'GET') {
            const { content, hashes, library } = await readContent(root);
            return send(res, 200, { content, hashes, library });
          }

          if (url.pathname === '/api/content' && req.method === 'PUT') {
            const body = await readJsonBody(req);
            const result = await saveContent({
              root,
              changes: body.changes ?? {},
              baseHashes: body.baseHashes ?? {},
              fileExists,
            });
            return send(res, 200, result);
          }

          if (
            url.pathname === '/api/upload' &&
            req.method === 'POST' &&
            url.searchParams.get('kind') === 'image'
          ) {
            const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
            if (!filename) return send(res, 400, { error: 'Falta x-filename.' });
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 80 * 1024 * 1024) {
                return send(res, 413, { error: 'Imagen demasiado grande.' });
              }
              chunks.push(chunk);
            }
            const entry = await saveImage({ root, filename, buffer: Buffer.concat(chunks) });
            return send(res, 200, { entry });
          }

          if (
            url.pathname === '/api/upload' &&
            req.method === 'POST' &&
            url.searchParams.get('kind') === 'video'
          ) {
            if (Number(req.headers['content-length'] ?? 0) > MAX_VIDEO) {
              return send(res, 413, { error: 'Video demasiado grande.' });
            }
            const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
            if (!filename) return send(res, 400, { error: 'Falta x-filename.' });
            const extension = extname(filename).toLowerCase();
            if (!['.mp4', '.mov', '.webm'].includes(extension)) {
              return send(res, 400, { error: 'Formato de video no admitido.' });
            }
            const tempDir = join(root, 'content', '.tmp');
            await mkdir(tempDir, { recursive: true });
            const temp = join(tempDir, `upload-${Date.now()}${extension}`);
            let received = 0;
            const limit = new Transform({
              transform(chunk, _encoding, callback) {
                received += chunk.length;
                if (received > MAX_VIDEO) {
                  callback(Object.assign(new Error('Video demasiado grande.'), { status: 413 }));
                  return;
                }
                callback(null, chunk);
              },
            });
            try {
              await pipeline(req, limit, createWriteStream(temp));
              const reel = await saveReel({ root, filename, tempPath: temp });
              return send(res, 200, { reel });
            } finally {
              await rm(temp, { force: true });
            }
          }

          if (url.pathname === '/api/portrait' && req.method === 'POST') {
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 20 * 1024 * 1024) {
                return send(res, 413, { error: 'PNG demasiado grande.' });
              }
              chunks.push(chunk);
            }
            const result = await savePortrait({ root, buffer: Buffer.concat(chunks) });
            return send(res, 200, result);
          }

          if (url.pathname === '/api/hero-reveal' && req.method === 'GET') {
            const html = await readFile(join(root, 'index.html'), 'utf8');
            return send(res, 200, { version: heroRevealVersion(html) });
          }

          if (url.pathname === '/api/hero-reveal' && req.method === 'POST') {
            const filename = decodeURIComponent(req.headers['x-filename'] ?? '');
            if (!filename) {
              req.resume();
              return send(res, 400, { error: 'Falta x-filename.' });
            }
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 25 * 1024 * 1024) {
                return send(res, 413, { error: 'Imagen demasiado grande.' });
              }
              chunks.push(chunk);
            }
            return send(
              res,
              200,
              await heroRevealSave({ root, filename, buffer: Buffer.concat(chunks) })
            );
          }

          if (url.pathname === '/api/hero-reveal/library' && req.method === 'POST') {
            const body = await readJsonBody(req);
            if (typeof body.slug !== 'string' || !body.slug) {
              return send(res, 400, { error: 'Falta el slug de la imagen.' });
            }
            return send(res, 200, await heroRevealFromLibrary({ root, slug: body.slug }));
          }

          if (
            url.pathname === '/api/upload' &&
            req.method === 'POST' &&
            url.searchParams.get('kind') === 'cv'
          ) {
            const lang = url.searchParams.get('lang');
            const chunks = [];
            let size = 0;
            for await (const chunk of req) {
              size += chunk.length;
              if (size > 20 * 1024 * 1024) {
                return send(res, 413, { error: 'PDF demasiado grande.' });
              }
              chunks.push(chunk);
            }
            const result = await saveCv({ root, lang, buffer: Buffer.concat(chunks) });
            return send(res, 200, result);
          }

          if (url.pathname === '/api/qr' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const target =
              typeof body.url === 'string' && /^https?:\/\//i.test(body.url) ? body.url : null;
            if (!target) return send(res, 400, { error: 'URL de Instagram inválida.' });
            return send(res, 200, await saveInstagramQr({ root, url: target }));
          }

          if (url.pathname === '/api/media/clean' && req.method === 'POST') {
            const { content } = await readContent(root);
            return send(res, 200, await cleanOrphanMedia({ root, content }));
          }

          if (url.pathname === '/api/library/refresh' && req.method === 'POST') {
            const result = await syncLibrary({
              sourceDir: join(root, 'FOTOS PARA LA GALERIA DE IMAGENES'),
              outDir: join(root, 'assets', 'img', 'works'),
              libraryFile: join(root, 'content', 'library.json'),
              probe,
              encode: encodeImage,
            });
            return send(res, 200, {
              images: result.images.length,
              encoded: result.encoded.length,
            });
          }

          if (url.pathname === '/api/backups' && req.method === 'GET') {
            return send(res, 200, { items: await listBackups(root) });
          }

          if (url.pathname === '/api/backups/restore' && req.method === 'POST') {
            const body = await readJsonBody(req);
            return send(res, 200, await restoreBackup({ root, id: body.id }));
          }

          if (url.pathname === '/api/diagnostics' && req.method === 'GET') {
            const [ffmpeg, ffprobe] = await Promise.all([
              toolAvailable(ffmpegBinary),
              toolAvailable(ffprobeBinary),
            ]);
            return send(res, 200, {
              node: process.version,
              platform: process.platform,
              arch: process.arch,
              ffmpeg,
              ffprobe,
              cwd: root,
            });
          }

          if (url.pathname === '/api/reveal-project' && req.method === 'POST') {
            execFile('explorer.exe', [root]);
            return send(res, 200, { ok: true });
          }

          if (url.pathname === '/api/check' && req.method === 'POST') {
            const { content, library } = await readContent(root);
            const validation = validateContent({ content, library, fileExists });
            const tests = await new Promise((resolveTests) => {
              execFile(
                process.execPath,
                ['--test'],
                { cwd: root, timeout: 300000, maxBuffer: 10 * 1024 * 1024 },
                (error, stdout, stderr) => {
                  resolveTests({ ok: !error, stdout, stderr });
                }
              );
            });
            return send(res, 200, { ...validation, tests });
          }

          if (url.pathname === '/api/build' && req.method === 'POST') {
            return send(res, 200, await publish({ root }));
          }

          if (url.pathname === '/api/reveal' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const target = assertInside(join(root, 'publish'), join(root, 'publish', body.name));
            execFile('explorer.exe', ['/select,', target]);
            return send(res, 200, { ok: true });
          }

          if (url.pathname === '/api/preview/start' && req.method === 'POST') {
            if (previewProcess) return send(res, 200, { url: 'http://127.0.0.1:4174' });
            previewProcess = spawn(
              process.execPath,
              [join(root, 'node_modules', 'vite', 'bin', 'vite.js'), ...previewArgs({ port: 4174 })],
              { cwd: root, stdio: 'ignore' }
            );
            previewProcess.on('exit', () => {
              previewProcess = null;
            });
            return send(res, 200, { url: 'http://127.0.0.1:4174' });
          }

          if (url.pathname === '/api/preview/stop' && req.method === 'POST') {
            previewProcess?.kill();
            previewProcess = null;
            return send(res, 200, { stopped: true });
          }

          if (url.pathname === '/api/library/delete' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const { content } = await readContent(root);
            const result = await deleteLibraryImage({ root, content, slug: body.slug });
            return send(res, 200, result);
          }

          if (url.pathname === '/api/trash' && req.method === 'GET') {
            return send(res, 200, { items: await listTrash(root) });
          }

          if (url.pathname === '/api/trash/restore' && req.method === 'POST') {
            const body = await readJsonBody(req);
            return send(res, 200, await restoreTrash({ root, id: body.id }));
          }

          if (url.pathname === '/api/trash/empty' && req.method === 'POST') {
            return send(res, 200, await emptyTrash(root));
          }

          if (url.pathname === '/api/netlify' && req.method === 'GET') {
            return send(res, 200, await getNetlifyStatus({ root, ...netlifyDeps }));
          }

          if (url.pathname === '/api/netlify/connect' && req.method === 'POST') {
            const body = await readJsonBody(req);
            return send(
              res,
              200,
              await connectNetlify({ token: body.token, site: body.site, ...netlifyDeps })
            );
          }

          if (url.pathname === '/api/netlify/disconnect' && req.method === 'POST') {
            return send(res, 200, await clearNetlify(netlifyDeps));
          }

          if (url.pathname === '/api/netlify/deploy' && req.method === 'POST') {
            const zip = await publish({ root });
            const deployed = await deployToNetlify({ root, ...netlifyDeps });
            return send(res, 200, { ...deployed, zip });
          }

          if (url.pathname === '/api/netlify/deploys' && req.method === 'GET') {
            return send(res, 200, await listNetlifyDeploys(netlifyDeps));
          }

          if (url.pathname === '/api/netlify/restore' && req.method === 'POST') {
            const body = await readJsonBody(req);
            if (typeof body.deployId !== 'string' || !body.deployId) {
              return send(res, 400, { error: 'Falta el id del deploy.' });
            }
            return send(res, 200, await restoreNetlifyDeploy({ ...netlifyDeps, deployId: body.deployId }));
          }

          if (url.pathname === '/api/ai/status' && req.method === 'GET') {
            return send(res, 200, await getAiStatus({ file: aiFile }));
          }

          if (url.pathname === '/api/ai/connect' && req.method === 'POST') {
            const body = await readJsonBody(req);
            return send(res, 200, await connectAi({ key: body.key, file: aiFile }));
          }

          if (url.pathname === '/api/ai/disconnect' && req.method === 'POST') {
            return send(res, 200, await disconnectAi({ file: aiFile }));
          }

          if (url.pathname === '/api/ai/translate' && req.method === 'POST') {
            const body = await readJsonBody(req);
            return send(
              res,
              200,
              await translateTexts({
                texts: body.texts,
                target: body.target,
                file: aiFile,
                fetchImpl: deps.aiFetch ?? fetch,
              })
            );
          }

          if (url.pathname === '/api/backups/compare' && req.method === 'GET') {
            const id = url.searchParams.get('id') ?? '';
            if (!id) return send(res, 400, { error: 'Falta el id de la copia.' });
            return send(res, 200, await compareBackup({ root, id }));
          }

          if (url.pathname === '/api/preflight' && req.method === 'POST') {
            const body = await readJsonBody(req);
            const dirtyKeys = Array.isArray(body.dirtyKeys)
              ? body.dirtyKeys.filter((key) => typeof key === 'string')
              : [];
            const { content, library } = await readContent(root);
            const status =
              body.status && typeof body.status === 'object' ? body.status : undefined;
            return send(res, 200, buildPreflight({ content, library, status, dirtyKeys, fileExists }));
          }

          return send(res, 404, { error: 'Ruta no encontrada.' });
        });
      } catch (error) {
        const status =
          error.code === 'VALIDATION' ? 422 : error.code === 'CONFLICT' ? 409 : error.status ?? 500;
        return send(res, status, {
          error: error.message,
          code: error.code,
          errors: error.errors,
        });
      }
    }

    return middleware(req, res, () => send(res, 404, { error: 'No encontrado.' }));
  });

  const listen = (candidate) =>
    new Promise((resolveListen, reject) => {
      const onError = (error) => {
        server.off('listening', onListening);
        reject(error);
      };
      const onListening = () => {
        server.off('error', onError);
        resolveListen();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(candidate, host);
    });

  let actualPort = port;
  for (const candidate of [port, 4318, 4319]) {
    try {
      await listen(candidate);
      // Con port 0 el sistema asigna uno libre; se lee el real del socket.
      const address = server.address();
      actualPort = typeof address === 'object' && address ? address.port : candidate;
      break;
    } catch (error) {
      if (error.code !== 'EADDRINUSE') throw error;
    }
  }
  if (!server.listening) throw new Error('No hay puerto libre para el estudio.');

  return {
    server,
    url: `http://${host}:${actualPort}`,
    close: () => new Promise((resolveClose) => server.close(resolveClose)),
  };
}
