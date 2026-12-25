import { siteUrl } from '../site-url.js';

const LANGS = [
  ['es', 'Español'],
  ['en', 'Inglés'],
  ['pt', 'Portugués'],
];

export default {
  label: 'CV',
  keys: ['site'],
  mount(root, ctx) {
    const state = () => ctx.store.get();
    root.innerHTML = `<h2>CV</h2><p class="hint">Los PDFs se suben ya maquetados; el estudio no edita su contenido. Al reemplazar uno, el anterior queda en la papelera.</p><div class="grid" id="cvs"></div>`;
    const grid = root.querySelector('#cvs');

    async function render() {
      grid.innerHTML = '';
      for (const [lang, label] of LANGS) {
        const card = document.createElement('article');
        card.className = 'card';
        const title = document.createElement('strong');
        title.textContent = `${label} (${lang.toUpperCase()})`;
        const name = document.createElement('span');
        name.textContent = state().site.cvName?.[lang] ?? state().site.cv?.[lang] ?? 'Sin CV';
        const size = document.createElement('span');
        size.textContent = '—';
        const link = document.createElement('a');
        const cvPath = state().site.cv?.[lang];
        link.href = cvPath ? siteUrl(cvPath) : '#';
        link.target = '_blank';
        link.rel = 'noopener';
        link.textContent = 'Ver PDF';
        const upload = document.createElement('label');
        upload.className = 'upload';
        upload.textContent = 'Subir / Reemplazar';
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = 'application/pdf';
        input.hidden = true;
        upload.append(input);
        input.addEventListener('change', async () => {
          const file = input.files?.[0];
          if (!file) return;
          input.disabled = true;
          ctx.toast('Subiendo CV…');
          try {
            const result = await ctx.api.uploadCv(file, lang);
            ctx.store.update('site', (site) => {
              site.cv[lang] = result.path;
              site.cvName[lang] = result.name;
            });
            ctx.toast('CV actualizado. Guarda para publicarlo.');
            ctx.refreshPreview({ section: 'contacto' });
            ctx.refreshGithubStatus();
            await render();
          } catch (error) {
            ctx.toast(error.message);
          } finally {
            input.disabled = false;
            input.value = '';
          }
        });
        card.append(title, name, size, link, upload);
        grid.append(card);
        fetch(link.href, { method: 'HEAD' })
          .then((response) => {
            const bytes = Number(response.headers.get('content-length') ?? 0);
            const date = response.headers.get('last-modified');
            if (bytes) size.textContent = `${Math.round(bytes / 1024)} KB`;
            if (date) size.textContent += ` · ${new Date(date).toLocaleDateString()}`;
          })
          .catch(() => {});
      }
    }

    render();
  },
};
