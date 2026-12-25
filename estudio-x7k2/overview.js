export const SECTION_BY_PANEL = {
  inicio: 'inicio',
  trabajo: 'trabajo',
  reels: 'reels',
  servicios: 'servicios',
  mejores: 'mejores',
  skills: 'skills',
  about: 'sobre-mi',
  contacto: 'contacto',
  cv: 'contacto',
  biblioteca: null,
  resumen: null,
  traducciones: null,
  ajustes: null,
};

export const PANEL_BY_SECTION = {
  meta: 'inicio',
  nav: 'inicio',
  hero: 'inicio',
  marquee: 'inicio',
  footer: 'inicio',
  work: 'trabajo',
  worksAlts: 'trabajo',
  reels: 'reels',
  services: 'servicios',
  best: 'mejores',
  skills: 'skills',
  about: 'about',
  contact: 'contacto',
  language: null,
};

export function badgeCountsFor(report, panel) {
  const counts = { errors: 0, warnings: 0 };
  if (!report) return counts;
  const allChecks = [
    ...(report.blocking ?? []),
    ...(report.warnings ?? []),
    ...(report.info ?? []),
  ];
  if (!allChecks.some((check) => check && check.byPanel)) {
    (report.errors ?? []).forEach((item) => {
      if (panelForPath(item.path) === panel) counts.errors += 1;
    });
    (report.warnings ?? []).forEach((item) => {
      if (panelForPath(item.path) === panel) counts.warnings += 1;
    });
    return counts;
  }
  (report.blocking ?? [])
    .filter((check) => check.byPanel?.includes(panel))
    .forEach((check) => {
      counts.errors += check.count ?? 0;
    });
  (report.warnings ?? [])
    .filter((check) => check.byPanel?.includes(panel))
    .forEach((check) => {
      counts.warnings += check.count ?? 0;
    });
  return counts;
}

export function panelForPath(path) {
  if (!path) return null;
  if (path.startsWith('i18n.')) {
    const parts = path.split('.');
    const section = ['es', 'en', 'pt'].includes(parts[1]) ? parts[2] : parts[1];
    return PANEL_BY_SECTION[section] ?? null;
  }
  if (path.startsWith('site.')) return 'contacto';
  if (path.startsWith('works.')) return 'trabajo';
  if (path.startsWith('reels')) return 'reels';
  if (path.startsWith('services')) return 'servicios';
  if (path.startsWith('bestWorks')) return 'mejores';
  if (path.startsWith('skills.')) return 'skills';
  return null;
}
