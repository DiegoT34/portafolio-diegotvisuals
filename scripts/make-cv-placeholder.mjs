/**
 * Genera un PDF de ejemplo para el botón "Descargar CV".
 * Ejecutar: node scripts/make-cv-placeholder.mjs
 *
 * Cuando tengas tu CV real, reemplaza assets/cv/CV-DIEGOTVISUALS.pdf
 * y actualiza la ruta en js/data/site.js si cambia el nombre.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const lines = [
  { font: 'F2', size: 9, x: 56, y: 790, text: 'CURRICULUM VITAE' },
  { font: 'F2', size: 34, x: 56, y: 742, text: 'DIEGOTVISUALS' },
  {
    font: 'F1',
    size: 11,
    x: 56,
    y: 716,
    text: 'Fotografo  |  Editor de video  |  Filmmaker  |  Disenador grafico',
  },
  { font: 'F1', size: 10, x: 56, y: 660, text: 'Este es un PDF de ejemplo.' },
  {
    font: 'F1',
    size: 10,
    x: 56,
    y: 642,
    text: 'Reemplaza este archivo por tu curriculum real en assets/cv/.',
  },
  { font: 'F2', size: 9, x: 56, y: 580, text: 'CONTACTO' },
  { font: 'F1', size: 10, x: 56, y: 560, text: 'Correo: diegotvisuals@gmail.com' },
  { font: 'F1', size: 10, x: 56, y: 544, text: 'Telefono: +58 424 430 8107' },
  { font: 'F1', size: 10, x: 56, y: 528, text: 'Instagram: @diegot_visuals' },
  { font: 'F1', size: 10, x: 56, y: 512, text: 'Ciudad: Valencia, Venezuela' },
  { font: 'F2', size: 9, x: 56, y: 460, text: 'PERFIL' },
  {
    font: 'F1',
    size: 10,
    x: 56,
    y: 440,
    text: 'Fotografo y editor con experiencia en bodas, eventos, retrato,',
  },
  {
    font: 'F1',
    size: 10,
    x: 56,
    y: 424,
    text: 'producto y proyectos audiovisuales.',
  },
  { font: 'F2', size: 9, x: 56, y: 380, text: 'HERRAMIENTAS' },
  {
    font: 'F1',
    size: 10,
    x: 56,
    y: 360,
    text: 'Photoshop  |  Lightroom  |  Premiere Pro  |  DaVinci Resolve',
  },
  {
    font: 'F1',
    size: 10,
    x: 56,
    y: 344,
    text: 'CapCut  |  Illustrator  |  After Effects',
  },
  { font: 'F1', size: 8, x: 56, y: 80, text: 'Documento generado como marcador de posicion.' },
];

const escape = (text) =>
  text.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

const content = [
  'BT',
  ...lines.map(
    (line) =>
      `/${line.font} ${line.size} Tf 1 0 0 1 ${line.x} ${line.y} Tm (${escape(line.text)}) Tj`
  ),
  'ET',
].join('\n');

const objects = [
  '<< /Type /Catalog /Pages 2 0 R >>',
  '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
  '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  `<< /Length ${Buffer.byteLength(content, 'latin1')} >>\nstream\n${content}\nendstream`,
];

const header = '%PDF-1.4\n';
let pdf = header;
const offsets = [];

objects.forEach((body, index) => {
  offsets.push(Buffer.byteLength(pdf, 'latin1'));
  pdf += `${index + 1} 0 obj\n${body}\nendobj\n`;
});

const xrefStart = Buffer.byteLength(pdf, 'latin1');
pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
offsets.forEach((offset) => {
  pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
});
pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

const outDir = join(process.cwd(), 'assets', 'cv');
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'CV-DIEGOTVISUALS.pdf'), Buffer.from(pdf, 'latin1'));
console.log('CV de ejemplo creado en assets/cv/CV-DIEGOTVISUALS.pdf');
