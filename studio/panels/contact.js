import {
  textField,
  titleField,
  languageTabs,
  copySectionFromEs,
} from '../fields.js';

const CARDS = ['instagram', 'whatsapp', 'phone', 'gmail'];

export default {
  label: 'Contacto',
  keys: ['site', 'i18n'],
  mount(root, ctx) {
    let lang = ctx.ui.lang('contacto', 'es');
    const state = () => ctx.store.get();
    root.innerHTML = `<h2>Contacto</h2><div id="contact"></div>`;
    const box = root.querySelector('#contact');
    let warning;

    const setSite = (key, value) => {
      ctx.store.update('site', (site) => {
        site[key] = value;
      });
      refreshWarning();
    };

    function updateI18n(path, value) {
      ctx.store.update('i18n', (i18n) => {
        const keys = path.split('.');
        let node = i18n[lang];
        for (const key of keys.slice(0, -1)) node = node[key];
        node[keys.at(-1)] = value;
      });
    }

    function refreshWarning() {
      if (!warning) return;
      const site = state().site;
      const problems = [];
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(site.email ?? '')) problems.push('email');
      if (!/^tel:\+?[0-9().\-\s]{6,}$/.test(site.phoneHref ?? '')) problems.push('tel:');
      if (!/^https?:\/\/\S+$/i.test(site.whatsapp ?? '')) problems.push('WhatsApp');
      if (!/^https?:\/\/\S+$/i.test(site.instagram ?? '')) problems.push('Instagram');
      warning.textContent = problems.length ? `Revisa: ${problems.join(', ')}` : '';
    }

    function render() {
      box.innerHTML = '';
      box.append(
        languageTabs(lang, (next) => {
          lang = next;
          ctx.ui.setLang('contacto', next);
          render();
        })
      );
      if (lang !== 'es') {
        const copyAll = document.createElement('button');
        copyAll.type = 'button';
        copyAll.textContent = 'Copiar todo desde ES';
        copyAll.addEventListener('click', () => {
          copySectionFromEs(ctx, state().i18n, lang, ['contact']);
          render();
        });
        box.append(copyAll);
      }

      const siteBox = document.createElement('fieldset');
      siteBox.className = 'field';
      siteBox.innerHTML = '<legend>Identidad y contacto</legend>';
      const siteFields = [
        ['name', 'Nombre'],
        ['initials', 'Iniciales'],
        ['city', 'Ciudad'],
        ['email', 'Email'],
        ['phoneLabel', 'Teléfono visible'],
        ['phoneHref', 'Enlace tel:'],
        ['whatsapp', 'URL de WhatsApp'],
        ['whatsappLabel', 'Etiqueta de WhatsApp'],
        ['instagram', 'URL de Instagram'],
        ['instagramLabel', 'Etiqueta de Instagram'],
      ];
      const rules = { email: 'email', phoneHref: 'tel', whatsapp: 'url', instagram: 'url' };
      siteFields.forEach(([key, label]) => {
        siteBox.append(
          textField({
            label,
            value: state().site[key] ?? '',
            path: `site.${key}`,
            onLive: ctx.previewText,
            rule: rules[key] ?? '',
            onChange: (value) => setSite(key, value),
          })
        );
      });
      const available = document.createElement('label');
      available.className = 'field';
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = Boolean(state().site.available);
      check.addEventListener('change', () => {
        ctx.store.update('site', (site) => {
          site.available = check.checked;
        });
      });
      available.append(check, document.createTextNode(' Disponible para proyectos'));
      siteBox.append(available);
      warning = document.createElement('p');
      warning.className = 'warn';
      siteBox.append(warning);
      box.append(siteBox);
      refreshWarning();

      const contact = state().i18n[lang].contact;
      const esContact = state().i18n.es.contact;
      const ref = (value) => (lang === 'es' ? '' : value);
      const copy = (value) => (lang === 'es' ? null : () => value);
      const texts = document.createElement('fieldset');
      texts.className = 'field';
      texts.innerHTML = '<legend>Textos de la sección</legend>';
      texts.append(
        textField({
          label: 'Etiqueta',
          value: contact.eyebrow,
          path: 'contact.eyebrow',
          onLive: ctx.previewText,
          reference: ref(esContact.eyebrow),
          onCopy: copy(esContact.eyebrow),
          onChange: (value) => updateI18n('contact.eyebrow', value),
        }),
        titleField({
          label: 'Título',
          value: contact.titleHtml,
          path: 'contact.titleHtml',
          onLive: ctx.previewText,
          reference: ref(esContact.titleHtml),
          onCopy: copy(esContact.titleHtml),
          onChange: (value) => updateI18n('contact.titleHtml', value),
        }),
        textField({
          label: 'Llamada',
          value: contact.label,
          path: 'contact.label',
          onLive: ctx.previewText,
          reference: ref(esContact.label),
          onCopy: copy(esContact.label),
          onChange: (value) => updateI18n('contact.label', value),
        }),
        textField({
          label: 'Nota',
          value: contact.note,
          multiline: true,
          path: 'contact.note',
          onLive: ctx.previewText,
          reference: ref(esContact.note),
          onCopy: copy(esContact.note),
          onChange: (value) => updateI18n('contact.note', value),
        }),
        textField({
          label: 'Botón de CV',
          value: contact.downloadCv,
          path: 'contact.downloadCv',
          onLive: ctx.previewText,
          reference: ref(esContact.downloadCv),
          onCopy: copy(esContact.downloadCv),
          onChange: (value) => updateI18n('contact.downloadCv', value),
        }),
        textField({
          label: 'Etiqueta del QR',
          value: contact.qrLabel,
          path: 'contact.qrLabel',
          onLive: ctx.previewText,
          reference: ref(esContact.qrLabel),
          onCopy: copy(esContact.qrLabel),
          onChange: (value) => updateI18n('contact.qrLabel', value),
        }),
        textField({
          label: 'Texto del QR',
          value: contact.qrText,
          path: 'contact.qrText',
          onLive: ctx.previewText,
          reference: ref(esContact.qrText),
          onCopy: copy(esContact.qrText),
          onChange: (value) => updateI18n('contact.qrText', value),
        }),
        textField({
          label: 'Marquesina',
          value: contact.marquee,
          path: 'contact.marquee',
          onLive: ctx.previewText,
          reference: ref(esContact.marquee),
          onCopy: copy(esContact.marquee),
          onChange: (value) => updateI18n('contact.marquee', value),
        })
      );
      CARDS.forEach((card) => {
        const esValue = esContact.cards?.[card] ?? '';
        texts.append(
          textField({
            label: `Tarjeta · ${card}`,
            value: contact.cards?.[card] ?? '',
            path: `contact.cards.${card}`,
            onLive: ctx.previewText,
            reference: ref(esValue),
            onCopy: copy(esValue),
            onChange: (value) => updateI18n(`contact.cards.${card}`, value),
          })
        );
      });
      box.append(texts);

      const actions = document.createElement('div');
      actions.className = 'toolbar';
      const instagram = document.createElement('a');
      instagram.className = 'btn';
      instagram.href = state().site.instagram;
      instagram.target = '_blank';
      instagram.rel = 'noopener';
      instagram.textContent = 'Abrir Instagram';
      const whatsapp = document.createElement('a');
      whatsapp.className = 'btn';
      whatsapp.href = state().site.whatsapp;
      whatsapp.target = '_blank';
      whatsapp.rel = 'noopener';
      whatsapp.textContent = 'Abrir WhatsApp';
      const qr = document.createElement('button');
      qr.type = 'button';
      qr.textContent = 'Regenerar QR de Instagram';
      qr.addEventListener('click', async () => {
        qr.disabled = true;
        try {
          await ctx.api.regenerateQr(state().site.instagram);
          ctx.toast('QR regenerado.');
          ctx.refreshPreview({ section: 'contacto' });
          ctx.refreshNetlifyStatus();
        } catch (error) {
          ctx.toast(error.message);
        } finally {
          qr.disabled = false;
        }
      });
      actions.append(instagram, whatsapp, qr);
      box.append(actions);
    }

    render();
  },
};
