import { coverage } from '../state.js';

export default {
  label: 'Resumen',
  keys: [],
  mount(root, ctx) {
    const state = ctx.store.get();
    const covers = coverage(state.i18n);
    const pending = (covers.en?.pending ?? 0) + (covers.pt?.pending ?? 0);
    const alts = state.i18n?.es?.worksAlts ?? {};
    const status = ctx.netlifyStatus?.() ?? {};
    const metrics = [
      ['Fotos', state.works?.items?.length ?? 0, 'trabajo'],
      [
        'Sin alt ES',
        Object.keys(alts).filter((slug) => !String(alts[slug] ?? '').trim()).length,
        'trabajo',
      ],
      ['Traducciones pendientes', pending, 'traducciones'],
      ['Servicios', state.services?.length ?? 0, 'servicios'],
      ['Casos', state.bestWorks?.length ?? 0, 'mejores'],
      ['Reels', state.reels?.length ?? 0, 'reels'],
      [
        'Créditos Netlify',
        status.configured ? `${status.remaining ?? 0}/${status.limit ?? 20}` : 'Sin token',
        'ajustes',
      ],
      [
        'Última subida',
        status.lastDeploy?.at
          ? new Date(status.lastDeploy.at).toLocaleDateString()
          : 'Sin registro',
        'ajustes',
      ],
    ];

    root.innerHTML = `<h2>Resumen</h2><p class="hint">Estado del contenido y atajos para seguir trabajando.</p><div class="grid" id="overview-grid"></div>`;
    const grid = root.querySelector('#overview-grid');
    metrics.forEach(([label, value, panel]) => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'card metric';
      const number = document.createElement('strong');
      number.textContent = String(value);
      const caption = document.createElement('span');
      caption.textContent = label;
      card.append(number, caption);
      card.addEventListener('click', () => ctx.openPanel(panel));
      grid.append(card);
    });
  },
};
