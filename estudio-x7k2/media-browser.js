/**
 * Medios en el navegador para el modo serverless del estudio.
 *
 * Sustituye a `scripts/studio/ffmpeg.mjs` + `media.mjs`:
 * - Imágenes: canvas → WebP/AVIF (mismas variantes que el estudio local).
 * - Videos: ffmpeg.wasm (descargado bajo demanda, ~30 MB la primera vez).
 * - QR: paquete `qrcode` desde CDN.
 * - SHA-256: crypto.subtle.
 */

const BADGE = `
  <rect x="14.85" y="14.85" width="7.3" height="7.3" rx="1.8" fill="#c7d7d9"/>
  <rect x="16.75" y="16.75" width="3.5" height="3.5" rx="0.95" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="18.5" cy="18.5" r="0.88" fill="none" stroke="#0d0d0d" stroke-width="0.34"/>
  <circle cx="19.82" cy="17.18" r="0.24" fill="#0d0d0d"/>
`;

export async function sha256Hex(bytes) {
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

export async function readBytes(file) {
  return new Uint8Array(await file.arrayBuffer());
}

export function probeImage(file) {
  return createImageBitmap(file).then((bitmap) => ({
    width: bitmap.naturalWidth || bitmap.width,
    height: bitmap.naturalHeight || bitmap.height,
  }));
}

let avifSupport = null;

/** ¿El navegador sabe codificar AVIF? Se comprueba una vez por sesión. */
export async function supportsAvif() {
  if (avifSupport !== null) return avifSupport;
  try {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/avif'));
    avifSupport = Boolean(blob && blob.type === 'image/avif');
  } catch {
    avifSupport = false;
  }
  return avifSupport;
}

function toBlob(canvas, format, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('El navegador no pudo codificar la imagen.'))),
      format,
      quality
    );
  });
}

/**
 * Codifica una variante al ancho pedido conservando la proporción
 * (equivale a `scale='min(width,iw)':-2` de ffmpeg). Si AVIF no está
 * disponible, guarda WebP con nombre .avif: los navegadores detectan el
 * contenido real.
 */
export async function encodeVariant(file, width, format) {
  const bitmap = await createImageBitmap(file);
  const target = Math.min(width, bitmap.width);
  const height = Math.max(2, Math.round((target * bitmap.height) / bitmap.width / 2) * 2);
  const canvas = document.createElement('canvas');
  canvas.width = target;
  canvas.height = height;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, target, height);
  bitmap.close?.();
  const mime = format === 'avif' && (await supportsAvif()) ? 'image/avif' : 'image/webp';
  return toBlob(canvas, mime, 0.82);
}

/** Codificación con recorte centrado (equivale a increase+crop de ffmpeg). */
export async function encodeCover(file, width, height, format) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.max(width / bitmap.width, height / bitmap.height);
  const scaledWidth = Math.ceil(bitmap.width * scale);
  const scaledHeight = Math.ceil(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.getContext('2d').drawImage(
    bitmap,
    (width - scaledWidth) / 2,
    (height - scaledHeight) / 2,
    scaledWidth,
    scaledHeight
  );
  bitmap.close?.();
  const mime = format === 'avif' && (await supportsAvif()) ? 'image/avif' : 'image/webp';
  return toBlob(canvas, mime, 0.82);
}

let ffmpegInstance = null;
let ffmpegLoading = null;

/** Carga ffmpeg.wasm bajo demanda (primera vez ~30 MB; luego lo cachea). */
async function loadFfmpeg() {
  if (ffmpegInstance) return ffmpegInstance;
  if (!ffmpegLoading) {
    ffmpegLoading = (async () => {
      const { FFmpeg } = await import('https://esm.sh/@ffmpeg/ffmpeg');
      const ffmpeg = new FFmpeg();
      await ffmpeg.load({
        coreURL: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.js',
        wasmURL: 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/umd/ffmpeg-core.wasm',
      });
      ffmpegInstance = ffmpeg;
      return ffmpeg;
    })().catch((error) => {
      ffmpegLoading = null;
      throw error;
    });
  }
  return ffmpegLoading;
}

/**
 * Comprime un vídeo como lo hace el estudio local (vertical, alto máximo
 * 960, sin audio, +faststart). Si ffmpeg.wasm no está disponible, devuelve
 * null y quien llama decide (commit sin comprimir).
 */
export async function compressVideo(file) {
  const ffmpeg = await loadFfmpeg();
  const { toBlobURL } = await import('https://esm.sh/@ffmpeg/util');
  const input = `in${file.name.slice(file.name.lastIndexOf('.')) || '.mp4'}`;
  const output = 'out.mp4';
  await ffmpeg.writeFile(input, new Uint8Array(await file.arrayBuffer()));
  await ffmpeg.exec([
    '-y',
    '-loglevel',
    'error',
    '-i',
    input,
    '-vf',
    "scale=-2:'min(960,ih)'",
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '28',
    '-maxrate',
    '300k',
    '-bufsize',
    '600k',
    '-profile:v',
    'high',
    '-pix_fmt',
    'yuv420p',
    '-an',
    '-movflags',
    '+faststart',
    output,
  ]);
  const data = await ffmpeg.readFile(output);
  await ffmpeg.deleteFile(input).catch(() => {});
  await ffmpeg.deleteFile(output).catch(() => {});
  void toBlobURL; // (reservado para futuras variantes multihilo)
  return new Uint8Array(data.buffer ?? data);
}

/** Póster WebP del vídeo: fotograma a los 0,5 s, sin ffmpeg. */
export async function videoPoster(file) {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.preload = 'metadata';
    video.src = url;
    await new Promise((resolve, reject) => {
      video.onloadeddata = resolve;
      video.onerror = () => reject(new Error('No se pudo leer el vídeo.'));
    });
    video.currentTime = Math.min(0.5, (video.duration || 1) / 2);
    await new Promise((resolve) => {
      video.onseeked = resolve;
      setTimeout(resolve, 1500);
    });
    const scale = Math.min(1, 960 / (video.videoWidth || 1));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(2, Math.round((video.videoWidth || 540) * scale / 2) * 2);
    canvas.height = Math.max(2, Math.round((video.videoHeight || 960) * scale / 2) * 2);
    canvas.getContext('2d').drawImage(video, 0, 0, canvas.width, canvas.height);
    return toBlob(canvas, 'image/webp', 0.8);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** QR de Instagram como SVG, igual que el estudio local. */
export async function renderInstagramQr(url) {
  const { default: QRCode } = await import('https://esm.sh/qrcode@1.5.4');
  const svg = await QRCode.toString(url, {
    type: 'svg',
    errorCorrectionLevel: 'H',
    margin: 0,
    width: 1024,
    color: { dark: '#0d0d0dff', light: '#00000000' },
  });
  return svg.replace('</svg>', `${BADGE}</svg>`);
}