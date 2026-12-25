import { siteUrl } from '../site-url.js';
import {
  textField,
  titleField,
  chipsField,
  languageTabs,
  copySectionFromEs,
  translateSectionFromEs,
} from '../fields.js';
import { openPicker } from '../pickers.js';

const LANGS = ['es', 'en', 'pt'];

export default {
  label: 'Inicio',
  keys: ['site', 'i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('inicio', 'es');
    const state = () => ctx.store.get();
    root.innerHTML = `<h2>Inicio</h2><div id="home"></div>`;
    const box = root.querySelector('#home');
    let heroVersion = 1;
    ctx.api
      .heroRevealInfo()
      .then(({ version }) => {
        heroVersion = version;
        const image = box.querySelector('#hero-bg-preview');
        if (image) image.src = siteUrl(`/img/hero-reveal-1200.webp?v=${version}`);
      })
      .catch(() => {});

    function updateI18n(path, value) {
      ctx.store.update('i18n', (i18n) => {
        const keys = path.split('.');
        let node = i18n[lang];
        for (const key of keys.slice(0, -1)) node = node[key];
        node[keys.at(-1)] = value;
      });
    }

    function seoField(key, max, label, multiline = false) {
      const esValue = state().i18n.es.meta[key] ?? '';
      const field = textField({
        label,
        value: state().i18n[lang].meta[key] ?? '',
        multiline,
        path: `meta.${key}`,
        onLive: ctx.previewText,
        reference: lang === 'es' ? '' : esValue,
        onCopy: lang === 'es' ? null : () => esValue,
        onChange: (value) => updateI18n(`meta.${key}`, value),
      });
      const count = document.createElement('small');
      count.className = 'hint';
      const refresh = () => {
        const length = field.input.value.length;
        count.textContent = `${length}/${max}${length > max ? ' · demasiado largo' : ''}`;
      };
      field.input.addEventListener('input', refresh);
      refresh();
      field.append(count);
      return field;
    }

    function render() {
      box.innerHTML = '';
      box.append(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('inicio', next);
          render();
        })
      );
      if (lang !== 'es') {
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo desde ES';
        copyAll.addEventListener('click', () => {
          copySectionFromEs(
            ctx,
            state().i18n,
            lang,
            ['hero', 'nav', 'marquee', 'footer', 'meta']
          );
          render();
        });
        box.append(copyAll);
        const translateAll = document.createElement('button');
        translateAll.type = 'button';
        translateAll.textContent = 'Traducir desde ES';
        translateAll.addEventListener('click', async () => {
          await translateSectionFromEs(ctx, lang, ['hero', 'nav', 'marquee', 'footer', 'meta']);
          render();
        });
        box.append(translateAll);
      }

      const hero = document.createElement('fieldset');
      hero.className = 'field';
      hero.innerHTML = '<legend>Hero</legend>';
      const heroFields = [
        ['label', 'Etiqueta'],
        ['rolesText', 'Roles'],
        ['available', 'Disponibilidad'],
        ['lineSmall', 'Línea pequeña'],
        ['lineBig', 'Línea grande'],
        ['scroll', 'Texto de scroll'],
      ];
      heroFields.forEach(([key, label]) => {
        const esValue = state().i18n.es.hero[key] ?? '';
        hero.append(
          textField({
            label,
            value: state().i18n[lang].hero[key] ?? '',
            path: `hero.${key}`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esValue,
            onCopy: lang === 'es' ? null : () => esValue,
            onFocus: () => ctx.highlightPreview?.(`hero.${key}`),
            onChange: (value) => updateI18n(`hero.${key}`, value),
          })
        );
      });
      box.append(hero);

      const esRoles = state().i18n.es.marquee.roles ?? [];
      const marquee = document.createElement('fieldset');
      marquee.className = 'field';
      marquee.innerHTML = '<legend>Marquesina</legend>';
      marquee.append(
        chipsField({
          label: 'Roles de la marquesina',
          values: state().i18n[lang].marquee.roles ?? [],
          reference: lang === 'es' ? null : esRoles,
          onCopy: lang === 'es' ? null : () => esRoles,
          onChange: (values) => updateI18n('marquee.roles', values),
        })
      );
      box.append(marquee);

      const nav = document.createElement('fieldset');
      nav.className = 'field';
      nav.innerHTML = '<legend>Navegación</legend>';
      ['work', 'services', 'best', 'skills', 'about', 'contact', 'talk', 'foot'].forEach((key) => {
        const esValue = state().i18n.es.nav[key] ?? '';
        nav.append(
          textField({
            label: key,
            value: state().i18n[lang].nav[key] ?? '',
            path: `nav.${key}`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esValue,
            onCopy: lang === 'es' ? null : () => esValue,
            onFocus: () => ctx.highlightPreview?.(`nav.${key}`),
            onChange: (value) => updateI18n(`nav.${key}`, value),
          })
        );
      });
      box.append(nav);

      const seo = document.createElement('fieldset');
      seo.className = 'field';
      seo.innerHTML = '<legend>SEO y metadatos</legend>';
      seo.append(
        seoField('title', 60, 'Título'),
        seoField('description', 160, 'Descripción', true),
        seoField('ogTitle', 60, 'Título OG'),
        seoField('ogDescription', 160, 'Descripción OG', true)
      );
      box.append(seo);

      const footer = document.createElement('fieldset');
      footer.className = 'field';
      footer.innerHTML = '<legend>Pie</legend>';
      ['mid', 'backToTop'].forEach((key) => {
        const esValue = state().i18n.es.footer[key] ?? '';
        footer.append(
          textField({
            label: key,
            value: state().i18n[lang].footer[key] ?? '',
            path: `footer.${key}`,
            onLive: ctx.previewText,
            reference: lang === 'es' ? '' : esValue,
            onCopy: lang === 'es' ? null : () => esValue,
            onFocus: () => ctx.highlightPreview?.(`footer.${key}`),
            onChange: (value) => updateI18n(`footer.${key}`, value),
          })
        );
      });
      box.append(footer);

      const heroBackground = document.createElement('fieldset');
      heroBackground.className = 'field';
      heroBackground.innerHTML = '<legend>Fondo del hero</legend>';

      const heroPreview = document.createElement('img');
      heroPreview.id = 'hero-bg-preview';
      heroPreview.className = 'case-preview hero-bg-preview';
      heroPreview.src = siteUrl(`/img/hero-reveal-1200.webp?v=${heroVersion}`);
      heroPreview.alt = '';
      heroBackground.append(heroPreview);

      const heroActions = document.createElement('div');
      heroActions.className = 'toolbar';

      const heroUploadLabel = document.createElement('label');
      heroUploadLabel.className = 'upload';
      heroUploadLabel.textContent = 'Subir fondo';
      const heroUploadInput = document.createElement('input');
      heroUploadInput.type = 'file';
      heroUploadInput.accept = 'image/jpeg,image/png,image/webp';
      heroUploadInput.hidden = true;
      heroUploadLabel.append(heroUploadInput);
      heroActions.append(heroUploadLabel);

      const heroLibrary = document.createElement('button');
      heroLibrary.type = 'button';
      heroLibrary.textContent = 'Elegir de biblioteca';
      heroActions.append(heroLibrary);
      heroBackground.append(heroActions);

      const heroHint = document.createElement('p');
      heroHint.className = 'hint';
      heroHint.textContent =
        'Se recorta a 3:2 y se genera AVIF/WebP para 1200 y 2000 px. Se mantiene el efecto de revelado con el cursor.';
      heroBackground.append(heroHint);
      box.append(heroBackground);

      heroUploadInput.addEventListener('change', async () => {
        const file = heroUploadInput.files?.[0];
        if (!file) return;
        heroUploadInput.disabled = true;
        ctx.toast('Procesando fondo del hero…');
        try {
          const { version } = await ctx.api.uploadHeroReveal(file);
          heroVersion = version;
          heroPreview.src = siteUrl(`/img/hero-reveal-1200.webp?v=${version}`);
          ctx.toast('Fondo actualizado. Publícalo para que salga en la web.');
          ctx.refreshPreview({ section: 'inicio' });
          ctx.refreshGithubStatus();
        } catch (error) {
          ctx.toast(error.message);
        } finally {
          heroUploadInput.disabled = false;
          heroUploadInput.value = '';
        }
      });

      heroLibrary.addEventListener('click', () => {
        openPicker({
          ctx,
          mode: 'images',
          multiple: false,
          title: 'Elegir fondo del hero',
          onSelect: async ([image]) => {
            if (!image) return;
            ctx.toast('Procesando fondo del hero…');
            try {
              const { version } = await ctx.api.heroRevealFromLibrary(image.slug);
              heroVersion = version;
              heroPreview.src = siteUrl(`/img/hero-reveal-1200.webp?v=${version}`);
              ctx.toast('Fondo actualizado. Publícalo para que salga en la web.');
              ctx.refreshPreview({ section: 'inicio' });
              ctx.refreshGithubStatus();
            } catch (error) {
              ctx.toast(error.message);
            }
          },
        });
      });

      const portrait = document.createElement('fieldset');
      portrait.className = 'field';
      portrait.innerHTML = '<legend>Retrato del hero</legend>';
      const preview = document.createElement('img');
      preview.src = siteUrl(`/img/portrait-900.webp?v=${state().site.portrait?.version ?? 4}`);
      preview.alt = '';
      preview.className = 'case-preview';
      const upload = document.createElement('label');
      upload.className = 'upload';
      upload.textContent = 'Subir PNG con transparencia';
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/png';
      input.hidden = true;
      upload.append(input);
      input.addEventListener('change', async () => {
        const file = input.files?.[0];
        if (!file) return;
        input.disabled = true;
        ctx.toast('Procesando retrato…');
        try {
          const { version } = await ctx.api.uploadPortrait(file);
          ctx.store.update('site', (site) => {
            site.portrait = { version };
          });
          ctx.toast('Retrato actualizado. Guarda para publicarlo.');
          ctx.refreshPreview({ section: 'inicio' });
          ctx.refreshGithubStatus();
          render();
        } catch (error) {
          ctx.toast(error.message);
        } finally {
          input.disabled = false;
          input.value = '';
        }
      });
      const hint = document.createElement('p');
      hint.className = 'hint';
      hint.textContent =
        'Usa un PNG con fondo transparente y el encuadre ya resuelto. Se generan 900 y 1500 px sin recorte automático.';
      portrait.append(preview, upload, hint);
      box.append(portrait);
    }

    render();
  },
};
