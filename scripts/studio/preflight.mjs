import { validateContent } from './validate.mjs';
import { panelForPath } from '../../studio/overview.js';

const check = (id, label, count, detail = '', byPanel = []) => ({
  id,
  label,
  count,
  detail,
  byPanel,
});
const unique = (panels) => [...new Set(panels.filter(Boolean))];
const DIRTY_PANEL = {
  site: 'contacto',
  works: 'trabajo',
  reels: 'reels',
  services: 'servicios',
  bestWorks: 'mejores',
  skills: 'skills',
  i18n: 'traducciones',
};

export function buildPreflight({ content, library, status = {}, dirtyKeys = [], fileExists = () => true }) {
  const { errors, warnings } = validateContent({ content, library, fileExists });
  const blocking = [];
  const notices = [];
  const info = [];

  if (dirtyKeys.length) {
    blocking.push(
      check('unsaved', 'Cambios sin guardar', dirtyKeys.length, dirtyKeys.join(', '),
        unique(dirtyKeys.map((key) => DIRTY_PANEL[key])))
    );
  }
  if (errors.length) {
    blocking.push(
      check('validation', 'Errores de validación', errors.length, '',
        unique(errors.map((item) => panelForPath(item.path))))
    );
  }
  if (status.configured === false) {
    blocking.push(check('no-token', 'Token de Netlify no configurado', 1, '', ['ajustes']));
  }
  if (status.configured === true && Number(status.remaining ?? 0) <= 0) {
    blocking.push(check('no-credits', 'Sin subidas estimadas este mes', 0, '', ['ajustes']));
  }

  const pendingTranslations = warnings.filter(
    (item) =>
      (item.path.startsWith('i18n.') && item.message !== 'Idéntico al español.') ||
      /Alt pendiente/.test(item.message)
  ).length;
  if (pendingTranslations) {
    notices.push(check('translations', 'Traducciones pendientes', pendingTranslations, '', ['traducciones']));
  }
  const missingAlts = errors.filter((item) => item.path.startsWith('i18n.es.worksAlts.')).length;
  if (missingAlts) {
    notices.push(check('missing-alts', 'Fotos sin alt en español', missingAlts, '', ['trabajo']));
  }
  const large = warnings.find((item) => item.path === 'library');
  if (large) {
    const count = Number(large.message.match(/(\d+) originales/)?.[1] ?? 0);
    notices.push(check('large-originals', 'Originales que superan 8 MB', count, '', ['biblioteca']));
  }
  const identical = warnings.filter((item) => item.message === 'Idéntico al español.').length;
  if (identical) {
    notices.push(check('same-as-es', 'Textos idénticos al español', identical, '', ['traducciones']));
  }
  info.push(
    check('credits', 'Subidas estimadas este mes', Number(status.remaining ?? 0), `de ${status.limit ?? 20}`, ['ajustes'])
  );
  if (status.lastDeploy?.at) {
    info.push(check('last-deploy', 'Última subida registrada', 1, status.lastDeploy.at, ['ajustes']));
  }

  info.push({
    id: 'git-sync',
    label: 'Al publicar se actualizará el repositorio privado',
    count: 1,
    detail: '',
  });

  return { blocking, warnings: notices, info };
}
