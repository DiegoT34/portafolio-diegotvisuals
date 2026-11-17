import { bindAll, t } from '../i18n/index.js';

/** Construye las cintas infinitas (hero y contacto). */
export function initMarquees() {
  const track = document.getElementById('marquee-track');
  const contactTrack = document.getElementById('contact-marquee-track');

  if (track) {
    const roles = t('marquee.roles');
    const set = [...roles, ...roles, ...roles, ...roles];
    const html = set
      .map(
        (role, index) =>
          `<span class="marquee__item" data-i18n="marquee.roles.${index % roles.length}">${role}</span>`
      )
      .join('');
    // Dos mitades idénticas => el desplazamiento al -50% es perfecto
    track.innerHTML = html + html;
    bindAll(track);
  }

  if (contactTrack) {
    const html = Array.from({ length: 6 })
      .map(
        () =>
          `<span class="marquee__item" data-i18n="contact.marquee">${t('contact.marquee')}</span>`
      )
      .join('');
    contactTrack.innerHTML = html + html;
    bindAll(contactTrack);
  }
}
