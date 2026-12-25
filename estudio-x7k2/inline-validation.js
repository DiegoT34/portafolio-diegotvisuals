const RULES = {
  required: {
    test: (value) => Boolean(String(value ?? '').trim()),
    message: 'Falta este texto.',
  },
  email: {
    test: (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value ?? '')),
    message: 'Email no válido.',
  },
  url: {
    test: (value) => /^https?:\/\/\S+$/i.test(String(value ?? '')),
    message: 'URL no válida.',
  },
  tel: {
    test: (value) => /^tel:\+?[0-9().\-\s]{6,}$/.test(String(value ?? '')),
    message: 'Enlace tel: no válido.',
  },
  tagCount: {
    test: (value, reference) =>
      Array.isArray(value) && Array.isArray(reference) && value.length === reference.length,
    message: 'El número de tags no coincide con el español.',
  },
};

export function validateField({ value, rule = '', reference = null }) {
  const definition = RULES[rule];
  if (!definition) return { level: 'ok', message: '' };
  return definition.test(value, reference)
    ? { level: 'ok', message: '' }
    : { level: 'warning', message: definition.message };
}
