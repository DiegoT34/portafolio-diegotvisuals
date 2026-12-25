import { SECTION_BY_PANEL } from './overview.js';

export { SECTION_BY_PANEL };

export function sectionForPanel(panel) {
  return SECTION_BY_PANEL[panel] ?? null;
}

export function createPreviewController({ getFrame }) {
  let pendingSection = null;
  let pendingHighlight = null;
  const pendingTexts = new Map();
  const escapePath = (value) =>
    typeof CSS !== 'undefined' && CSS.escape
      ? CSS.escape(value)
      : String(value).replace(/[^\w.-]/g, '\\$&');

  function tryScroll(section) {
    const frame = getFrame();
    const document = frame?.contentDocument;
    if (!section || !document || document.readyState === 'loading') return false;
    const target = document.getElementById(section);
    if (!target) return false;
    target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return true;
  }

  function request(section) {
    if (!section) return;
    pendingSection = tryScroll(section) ? null : section;
  }

  function reload({ section = null } = {}) {
    const frame = getFrame();
    pendingSection = section;
    frame?.contentWindow?.location.reload();
  }

  function tryHighlight(path) {
    const doc = getFrame()?.contentDocument;
    if (!path || !doc || doc.readyState === 'loading') return false;
    const selector = `[data-i18n="${escapePath(path)}"], [data-i18n-html="${escapePath(path)}"]`;
    const element = doc.querySelector(selector);
    if (!element) return false;
    const previous = element.getAttribute?.('style') ?? '';
    element.style.outline = '2px solid #c7d7d9';
    element.style.outlineOffset = '2px';
    element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => element.setAttribute?.('style', previous), 2500);
    return true;
  }

  function tryApply(path, value) {
    const doc = getFrame()?.contentDocument;
    if (!doc || doc.readyState === 'loading') return false;
    const escaped = escapePath(path);
    const selectors = [
      `[data-i18n="${escaped}"]`,
      `[data-i18n-html="${escaped}"]`,
      `[data-i18n-attr*="${escaped}"]`,
    ];
    let applied = false;
    selectors.forEach((selector) => {
      doc.querySelectorAll(selector).forEach((element) => {
        if (element.dataset.i18nHtml !== undefined) {
          element.innerHTML = value;
        } else if (element.dataset.i18nAttr) {
          const attr = element.dataset.i18nAttr
            .split(';')
            .map((part) => part.trim().split(':'))
            .find(([, key]) => key === path)?.[0];
          if (attr) element.setAttribute(attr, value);
        } else {
          element.textContent = value;
        }
        applied = true;
      });
    });
    const siteNodes = {
      'site.email': ['contact-mail', 'text'],
      'site.whatsapp': ['contact-whatsapp', 'href'],
      'site.instagram': ['contact-qr-link', 'href'],
    };
    const siteTarget = siteNodes[path];
    if (siteTarget) {
      const node = doc.getElementById(siteTarget[0]);
      if (node) {
        if (siteTarget[1] === 'href') node.href = value;
        else node.textContent = value;
        applied = true;
      }
    }

    const target = doc.querySelector(`[data-i18n="${escaped}"]`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
      target.style.outline = '2px solid #c7d7d9';
      target.style.outlineOffset = '2px';
      setTimeout(() => {
        target.style.outline = '';
        target.style.outlineOffset = '';
      }, 2500);
    }
    return applied;
  }

  function applyText(path, value) {
    pendingTexts.set(path, value);
    if (tryApply(path, value)) pendingTexts.delete(path);
  }

  function highlight(path) {
    pendingHighlight = tryHighlight(path) ? null : path;
  }

  function onLoad() {
    const section = pendingSection;
    const path = pendingHighlight;
    pendingSection = null;
    pendingHighlight = null;
    if (section) tryScroll(section);
    if (path) {
      const done = tryHighlight(path);
      if (done) pendingHighlight = null;
    }
    pendingTexts.forEach((value, path) => {
      if (tryApply(path, value)) pendingTexts.delete(path);
    });
  }

  return { request, reload, onLoad, highlight, applyText };
}
