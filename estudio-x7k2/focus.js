let pending = null;

export function requestFocus(panel, target) {
  pending = { panel, target };
}

export function consumeFocus(panel) {
  if (!pending || pending.panel !== panel) return null;
  const target = pending.target;
  pending = null;
  return target;
}

export function clearFocus() {
  pending = null;
}

export function highlight(element) {
  if (!element) return;
  element.classList.add('is-focused');
  element.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => element.classList.remove('is-focused'), 2500);
}
