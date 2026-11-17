import {
  textField,
  titleField,
  languageTabs,
  copySectionFromEs,
} from '../fields.js';

const PILLARS = ['editorial', 'process', 'punctual'];

export default {
  label: 'Sobre mí',
  keys: ['site', 'i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('about', 'es');
    const state = () => ctx.store.get();
    root.innerHTML = `<h2>Sobre mí</h2><div id="about"></div>`;
    const box = root.querySelector('#about');

    function update(path, value) {
      ctx.store.update('i18n', (i18n) => {
        const keys = path.split('.');
        let node = i18n[lang];
        for (const key of keys.slice(0, -1)) node = node[key];
        node[keys.at(-1)] = value;
      });
    }

    function render() {
      box.innerHTML = '';
      box.append(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('about', next);
          render();
        })
      );
      if (lang !== 'es') {
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo desde ES';
        copyAll.addEventListener('click', () => {
          copySectionFromEs(ctx, state().i18n, lang, ['about']);
          render();
        });
        box.append(copyAll);
      }
      const about = state().i18n[lang].about;
      const esAbout = state().i18n.es.about;
      const copy = (value) => (lang === 'es' ? null : () => value);
      const ref = (value) => (lang === 'es' ? '' : value);

      const texts = document.createElement('fieldset');
      texts.className = 'field';
      texts.innerHTML = '<legend>Textos</legend>';
      texts.append(
        textField({
          label: 'Etiqueta',
          value: about.eyebrow,
          path: 'about.eyebrow',
          onLive: ctx.previewText,
          reference: ref(esAbout.eyebrow),
          onCopy: copy(esAbout.eyebrow),
          onChange: (value) => update('about.eyebrow', value),
        }),
        titleField({
          label: 'Título',
          value: about.titleHtml,
          path: 'about.titleHtml',
          onLive: ctx.previewText,
          reference: ref(esAbout.titleHtml),
          onCopy: copy(esAbout.titleHtml),
          onChange: (value) => update('about.titleHtml', value),
        }),
        textField({
          label: 'Pie de foto',
          value: about.caption,
          path: 'about.caption',
          onLive: ctx.previewText,
          reference: ref(esAbout.caption),
          onCopy: copy(esAbout.caption),
          onChange: (value) => update('about.caption', value),
        })
      );
      box.append(texts);

      const paragraphs = document.createElement('fieldset');
      paragraphs.className = 'field';
      paragraphs.innerHTML = '<legend>Párrafos</legend>';
      about.paragraphs.forEach((paragraph, index) => {
        const esParagraph = esAbout.paragraphs?.[index] ?? '';
        paragraphs.append(
          textField({
            label: `Párrafo ${index + 1}`,
            value: paragraph,
            multiline: true,
            path: `about.paragraphs.${index}`,
            onLive: ctx.previewText,
            reference: ref(esParagraph),
            onCopy: copy(esParagraph),
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].about.paragraphs[index] = value;
              }),
          })
        );
      });
      box.append(paragraphs);

      const statsLabels = document.createElement('fieldset');
      statsLabels.className = 'field';
      statsLabels.innerHTML = '<legend>Etiquetas de las cifras</legend>';
      ['experience', 'projects', 'clients'].forEach((id) => {
        const esValue = esAbout.stats?.[id] ?? '';
        statsLabels.append(
          textField({
            label: id,
            value: about.stats?.[id] ?? '',
            path: `about.stats.${id}`,
            onLive: ctx.previewText,
            reference: ref(esValue),
            onCopy: copy(esValue),
            onChange: (value) => update(`about.stats.${id}`, value),
          })
        );
      });
      box.append(statsLabels);

      const stats = document.createElement('fieldset');
      stats.className = 'field';
      stats.innerHTML = '<legend>Cifras</legend>';
      (state().site.stats ?? []).forEach((stat, index) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const label = document.createElement('strong');
        label.textContent = stat.id;
        const value = document.createElement('input');
        value.type = 'number';
        value.min = '0';
        value.value = stat.value;
        value.addEventListener('change', () => {
          ctx.store.update('site', (site) => {
            site.stats[index].value = Number(value.value);
          });
        });
        const suffix = document.createElement('input');
        suffix.value = stat.suffix;
        suffix.addEventListener('change', () => {
          ctx.store.update('site', (site) => {
            site.stats[index].suffix = suffix.value;
          });
        });
        row.append(label, value, suffix);
        stats.append(row);
      });
      box.append(stats);

      const pillars = document.createElement('fieldset');
      pillars.className = 'field';
      pillars.innerHTML = '<legend>Pilares</legend>';
      PILLARS.forEach((key) => {
        const esTitle = esAbout.pillars?.[key]?.title ?? '';
        const esText = esAbout.pillars?.[key]?.text ?? '';
        pillars.append(
          textField({
            label: `${key} · título`,
            value: about.pillars?.[key]?.title ?? '',
            path: `about.pillars.${key}.title`,
            onLive: ctx.previewText,
            reference: ref(esTitle),
            onCopy: copy(esTitle),
            onChange: (value) => update(`about.pillars.${key}.title`, value),
          }),
          textField({
            label: `${key} · texto`,
            value: about.pillars?.[key]?.text ?? '',
            multiline: true,
            path: `about.pillars.${key}.text`,
            onLive: ctx.previewText,
            reference: ref(esText),
            onCopy: copy(esText),
            onChange: (value) => update(`about.pillars.${key}.text`, value),
          })
        );
      });
      box.append(pillars);
    }

    render();
  },
};
