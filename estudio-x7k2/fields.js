import { splitTitle, composeTitle, getAtPath, setAtPath } from './state.js';
import { validateField } from './inline-validation.js';

export function languageTabs(active, onChange) {
  const wrapper = document.createElement('div');
  wrapper.className = 'tabs';
  ['es', 'en', 'pt'].forEach((lang) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = lang.toUpperCase();
    button.className = lang === active ? 'is-active' : '';
    button.addEventListener('click', () => onChange(lang));
    wrapper.append(button);
  });
  return wrapper;
}

function referenceBlock(value) {
  const reference = document.createElement('span');
  reference.className = 'reference';
  const tag = document.createElement('b');
  tag.textContent = 'ES';
  const text = document.createElement('span');
  text.textContent = value || '(vacío)';
  reference.append(tag, text);
  return reference;
}

function copyButton(onCopy, apply) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'copy';
  button.textContent = 'Copiar de ES';
  button.addEventListener('click', () => {
    apply(onCopy());
    button.textContent = 'Copiado';
    clearTimeout(button.timer);
    button.timer = setTimeout(() => {
      button.textContent = 'Copiar de ES';
    }, 1400);
  });
  return button;
}

export function textField({
  label,
  value,
  onChange,
  multiline = false,
  hint = '',
  status = '',
  reference = '',
  onCopy = null,
  rule = '',
  onFocus = null,
  path = '',
  onLive = null,
}) {
  const wrapper = document.createElement('label');
  wrapper.className = 'field';
  const text = document.createElement('span');
  text.textContent = label;
  const input = document.createElement(multiline ? 'textarea' : 'input');
  input.value = value ?? '';
  if (multiline) input.rows = 4;
  let timer;
  let warning = null;
  if (onFocus) input.addEventListener('focus', () => onFocus());
  const validate = () => {
    if (!rule) return;
    const result = validateField({ value: input.value, rule });
    if (!warning) {
      warning = document.createElement('small');
      wrapper.append(warning);
    }
    warning.className = result.level === 'ok' ? 'field-warning' : 'field-warning is-visible';
    warning.textContent = result.message;
  };
  input.addEventListener('input', () => {
    clearTimeout(timer);
    validate();
    if (path && onLive) onLive(path, input.value);
    timer = setTimeout(() => onChange(input.value), 250);
  });
  input.addEventListener('change', () => {
    clearTimeout(timer);
    validate();
    onChange(input.value);
  });
  wrapper.append(text, input);
  validate();
  if (reference) wrapper.append(referenceBlock(reference));
  if (hint) {
    const note = document.createElement('small');
    note.textContent = hint;
    wrapper.append(note);
  }
  if (status) {
    const badge = document.createElement('small');
    badge.className = `badge badge--${status === 'traducido' ? 'ok' : 'pending'}`;
    badge.textContent = status;
    wrapper.append(badge);
  }
  if (onCopy) {
    wrapper.append(
      copyButton(onCopy, (next) => {
        input.value = next;
        onChange(next);
      })
    );
  }
  wrapper.input = input;
  return wrapper;
}

export function chipsField({
  label,
  values,
  onChange,
  reference = null,
  onCopy = null,
  path = '',
  onLive = null,
}) {
  const wrapper = document.createElement('div');
  wrapper.className = 'field';
  const title = document.createElement('span');
  title.textContent = label;
  const list = document.createElement('div');
  list.className = 'chips';
  let current = [...values];
  let warning = null;
  const commit = () => {
    onChange([...current]);
    if (path && onLive) onLive(path, [...current]);
  };
  const validateTags = () => {
    if (!reference) return;
    const result = validateField({ value: current, rule: 'tagCount', reference });
    if (!warning) {
      warning = document.createElement('small');
      wrapper.append(warning);
    }
    warning.className = result.level === 'ok' ? 'field-warning' : 'field-warning is-visible';
    warning.textContent = result.message;
  };

  const render = () => {
    list.innerHTML = '';
    current.forEach((value, index) => {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = value;
      const move = (delta) => {
        const to = index + delta;
        if (to < 0 || to >= current.length) return;
        const next = [...current];
        const [item] = next.splice(index, 1);
        next.splice(to, 0, item);
        current = next;
        commit();
        render();
      };
      const up = document.createElement('button');
      up.type = 'button';
      up.textContent = '↑';
      up.addEventListener('click', () => move(-1));
      const down = document.createElement('button');
      down.type = 'button';
      down.textContent = '↓';
      down.addEventListener('click', () => move(1));
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.textContent = '×';
      remove.addEventListener('click', () => {
        current = current.filter((_, position) => position !== index);
        commit();
        render();
      });
      chip.append(up, down, remove);
      list.append(chip);
    });
    const add = document.createElement('button');
    add.type = 'button';
    add.textContent = '+ Añadir';
    add.addEventListener('click', () => {
      const value = prompt(`${label}: nuevo valor`);
      if (!value) return;
      current = [...current, value];
      commit();
      render();
    });
    list.append(add);
    validateTags();
  };

  wrapper.append(title, list);
  render();
  if (reference) wrapper.append(referenceBlock(reference.join(', ')));
  if (onCopy) {
    wrapper.append(
      copyButton(onCopy, (next) => {
        current = Array.isArray(next) ? [...next] : [];
        commit();
        render();
      })
    );
  }
  return wrapper;
}

export function titleField({
  value,
  onChange,
  label = 'Título',
  reference = '',
  onCopy = null,
  path = '',
  onLive = null,
}) {
  const parts = splitTitle(value);
  const wrapper = document.createElement('fieldset');
  wrapper.className = 'field';
  wrapper.innerHTML = `<legend>${label}</legend>`;
  const line1 = textField({
    label: 'Línea 1',
    value: parts.line1,
    path,
    onLive: path ? (path, next) => onLive?.(path, composeTitle(next, line2.input.value)) : null,
    onChange: (next) => onChange(composeTitle(next, line2.input.value)),
  });
  const line2 = textField({
    label: 'Línea 2 (énfasis)',
    value: parts.line2,
    path,
    onLive: path ? (path, next) => onLive?.(path, composeTitle(line1.input.value, next)) : null,
    onChange: (next) => onChange(composeTitle(line1.input.value, next)),
  });
  wrapper.append(line1, line2);
  if (reference) wrapper.append(referenceBlock(reference));
  if (onCopy) {
    wrapper.append(
      copyButton(onCopy, (next) => {
        const copy = splitTitle(next);
        line1.input.value = copy.line1;
        line2.input.value = copy.line2;
        onChange(composeTitle(copy.line1, copy.line2));
      })
    );
  }
  return wrapper;
}

export function copySectionFromEs(ctx, i18n, lang, sections, label = 'Copiar ES') {
  const paths = new Set();
  sections.forEach((section) => {
    const walk = (node, prefix) => {
      Object.entries(node ?? {}).forEach(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') paths.add(path);
        else if (value && typeof value === 'object' && key !== 'a11y') walk(value, path);
      });
    };
    walk(i18n.es?.[section], section);
  });
  ctx.store.update(
    'i18n',
    (next) => {
      paths.forEach((path) => setAtPath(next[lang], path, getAtPath(i18n.es, path)));
    },
    { label }
  );
}

export async function translateSectionFromEs(ctx, lang, sections) {
  const i18n = ctx.store.get().i18n;
  const paths = [];
  sections.forEach((section) => {
    const walk = (node, prefix) => {
      Object.entries(node ?? {}).forEach(([key, value]) => {
        const path = prefix ? `${prefix}.${key}` : key;
        if (typeof value === 'string') paths.push(path);
        else if (value && typeof value === 'object' && key !== 'a11y') walk(value, path);
      });
    };
    walk(i18n.es?.[section], section);
  });
  if (!paths.length) return false;
  const texts = paths.map((path) => getAtPath(i18n.es, path));
  const { translateWithConfirm } = await import('./translations-data.js');
  return translateWithConfirm({
    texts,
    target: lang.toUpperCase(),
    api: ctx.api,
    store: ctx.store,
    apply: (next, translations) => {
      paths.forEach((path, index) => {
        if (translations[index]) setAtPath(next[lang], path, translations[index]);
      });
    },
    onDone: (error) => {
      ctx.toast(error ? `No se pudo traducir: ${error.message}` : 'Sección traducida.');
    },
    label: 'Traducir con IA',
  });
}

