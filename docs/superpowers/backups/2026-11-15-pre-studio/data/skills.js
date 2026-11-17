/**
 * Herramientas y habilidades.
 *
 * `rank` usa tres valores: 1 (básico), 2 (intermedio) o 3 (avanzado).
 * `areaKey` y `nameKey` apuntan a los textos de los diccionarios i18n.
 * `aiTools` es el bloque de inteligencia artificial; cada herramienta
 * tiene su propio nivel.
 */

export const tools = [
  { id: 'photoshop', name: 'Adobe Photoshop', rank: 2, areaKey: 'photoshop' },
  { id: 'lightroom', name: 'Adobe Lightroom', rank: 3, areaKey: 'lightroom' },
  { id: 'premiere', name: 'Adobe Premiere Pro', rank: 2, areaKey: 'premiere' },
  { id: 'davinci', name: 'DaVinci Resolve', rank: 1, areaKey: 'davinci' },
  { id: 'capcut', name: 'CapCut', rank: 3, areaKey: 'capcut' },
  { id: 'illustrator', name: 'Adobe Illustrator', rank: 2, areaKey: 'illustrator' },
  { id: 'aftereffects', name: 'Adobe After Effects', rank: 1, areaKey: 'aftereffects' },
];

export const aiTools = [
  { id: 'opencode', name: 'OpenCode', rank: 3 },
  { id: 'claude', name: 'Claude', rank: 3 },
  { id: 'chatgpt', name: 'ChatGPT', rank: 3 },
  { id: 'higgsfield', name: 'Higgsfield', rank: 1 },
  { id: 'imagegen', nameKey: 'imagegen', rank: 2 },
];

export const softSkills = [
  'pose',
  'narrative',
  'color',
  'editorial',
  'detail',
  'pressure',
  'punctual',
  'communication',
];
