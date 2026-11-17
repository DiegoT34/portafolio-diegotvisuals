import { writeFile, mkdir } from 'node:fs/promises';
import { site } from '../js/data/site.js';
import { works, categories } from '../js/data/works.js';
import { verticalVideos } from '../js/data/videos.js';
import { services } from '../js/data/services.js';
import { bestWorks } from '../js/data/best-works.js';
import { tools, aiTools, softSkills } from '../js/data/skills.js';
import es from '../js/i18n/es.js';
import en from '../js/i18n/en.js';
import pt from '../js/i18n/pt.js';

const snapshot = {
  site,
  works,
  categories,
  reels: verticalVideos,
  services,
  bestWorks,
  skills: { tools, aiTools, softSkills },
  i18n: { es, en, pt },
};

await mkdir('tests/fixtures', { recursive: true });
await writeFile(
  'tests/fixtures/legacy-content.json',
  JSON.stringify(snapshot, null, 2)
);
console.log('Snapshot guardado en tests/fixtures/legacy-content.json');
