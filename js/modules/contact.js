import { site } from '../data/site.js';
import { bindAll, getLanguage, onLanguageChange, t } from '../i18n/index.js';
import { asset } from '../asset.js';

export function initContact() {
  const mail = document.getElementById('contact-mail');
  const whatsapp = document.getElementById('contact-whatsapp');
  const cv = document.getElementById('cv-button');
  const cards = document.getElementById('contact-cards');
  const year = document.getElementById('year');

  if (mail) {
    mail.href = `mailto:${site.email}`;
    mail.textContent = site.email;
  }

  if (whatsapp) {
    whatsapp.href = site.whatsapp;
    whatsapp.target = '_blank';
    whatsapp.rel = 'noopener';
  }

  const updateCv = () => {
    if (!cv) return;
    const lang = getLanguage();
    cv.href = asset(site.cv[lang]);
    cv.setAttribute('download', site.cvName[lang]);
  };

  updateCv();
  onLanguageChange(updateCv);

  if (year) year.textContent = String(new Date().getFullYear());

  const qrLink = document.getElementById('contact-qr-link');
  if (qrLink) qrLink.href = site.instagram;

  const qrHandle = document.getElementById('contact-qr-handle');
  if (qrHandle) qrHandle.textContent = site.instagramLabel;

  if (cards) {
    const links = [
      {
        labelKey: 'instagram',
        value: site.instagramLabel,
        href: site.instagram,
        external: true,
      },
      {
        labelKey: 'whatsapp',
        value: site.whatsappLabel,
        href: site.whatsapp,
        external: true,
      },
      {
        labelKey: 'phone',
        value: site.phoneLabel,
        href: site.phoneHref,
        external: false,
      },
      {
        labelKey: 'gmail',
        value: site.email,
        href: `mailto:${site.email}`,
        external: false,
      },
    ];

    cards.innerHTML = links
      .map(
        (link) => `
          <li>
            <a
              class="contact-card"
              href="${link.href}"
              ${link.external ? 'target="_blank" rel="noopener"' : ''}
            >
              <span class="contact-card__label" data-i18n="contact.cards.${link.labelKey}">${t(`contact.cards.${link.labelKey}`)}</span>
              <span class="contact-card__arrow" aria-hidden="true">↗</span>
              <span class="contact-card__value">${link.value}</span>
            </a>
          </li>
        `
      )
      .join('');

    bindAll(cards);
  }
}
