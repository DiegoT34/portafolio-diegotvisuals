/**
 * Transición de runas para textos ya traducidos.
 *
 * No crea spans por carácter: guarda los nodos de texto, pinta runas en ellos
 * y los resuelve de izquierda a derecha con un único requestAnimationFrame.
 */

export const RUNES = 'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃᛇᛈᛉᛊᛏᛒᛖᛗᛚᛜᛞᛟ';

const RUNE_CHARS = Array.from(RUNES);
const ALNUM = /[\p{L}\p{N}]/u;
const FRAME_MS = 33;
const HOLD_MS = 100;
const RESOLVE_MS = 520;
const JITTER_MS = 80;
const STAGGER_MS = 18;
const MAX_STAGGER_MS = 280;

let active = null;

export function runeFor(char) {
  const code = char.codePointAt(0);
  return RUNE_CHARS[code % RUNE_CHARS.length];
}

export function scrambleText(text) {
  return Array.from(text, (char) =>
    ALNUM.test(char) ? runeFor(char) : char
  ).join('');
}

const isVisible = (el) => {
  if (!el.isConnected) return false;
  if (el.closest('[data-i18n-skip-rune]')) return false;
  if (
    document.documentElement.classList.contains('is-hero-intro') &&
    el.closest('.hero')
  ) {
    return false;
  }

  const rect = el.getBoundingClientRect();
  const vh = window.innerHeight || document.documentElement.clientHeight;
  const margin = vh * 0.08;

  return (
    rect.width > 0 &&
    rect.height > 0 &&
    rect.bottom > -margin &&
    rect.top < vh + margin
  );
};

const textNodesOf = (el) => {
  const nodes = [];
  const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, {
    acceptNode(node) {
      const parent = node.parentElement;
      if (!parent) return NodeFilter.FILTER_REJECT;
      if (parent.closest('[data-i18n-skip-rune]')) return NodeFilter.FILTER_REJECT;
      if (parent.closest('script, style')) return NodeFilter.FILTER_REJECT;
      return node.nodeValue ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
    },
  });

  while (walker.nextNode()) nodes.push(walker.currentNode);
  return nodes;
};

const finishRecord = (record) => {
  record.nodes.forEach(({ node, final }) => {
    if (node.nodeValue !== final) node.nodeValue = final;
  });
  record.el.classList.remove('is-runing');
  record.el.style.minHeight = record.minHeight;
  record.done = true;
};

const finishActive = () => {
  if (!active) return;

  const session = active;
  active = null;
  if (session.raf) cancelAnimationFrame(session.raf);
  session.records.forEach(finishRecord);
  session.resolve();
};

export function cancelRuneTransition() {
  finishActive();
}

function collect(elements) {
  const unique = [...new Set(elements)].filter(
    (el) => el && el.nodeType === Node.ELEMENT_NODE
  );

  // Si un elemento contiene a otro enlazado, se anima solo el contenedor:
  // así ningún nodo de texto se procesa dos veces.
  const roots = unique.filter(
    (el) => !unique.some((other) => other !== el && other.contains(el))
  );

  const records = [];
  let order = 0;

  roots.forEach((el) => {
    if (!isVisible(el)) return;

    const nodes = textNodesOf(el)
      .map((node) => {
        const final = node.nodeValue;
        return { node, final, chars: Array.from(final) };
      })
      .filter((record) => record.chars.length > 0);

    if (!nodes.length) return;

    const height = el.getBoundingClientRect().height;
    const delay = Math.min(MAX_STAGGER_MS, order * STAGGER_MS);
    const minHeight = el.style.minHeight;

    if (height) el.style.minHeight = `${height}px`;
    el.classList.add('is-runing');

    records.push({ el, nodes, delay, minHeight, done: false });
    order += 1;
  });

  return records;
}

export function runRuneTransition(elements) {
  finishActive();

  const records = collect(elements);
  if (!records.length) return Promise.resolve();

  return new Promise((resolve) => {
    const started = performance.now();

    records.forEach((record) => {
      const total = record.nodes.reduce(
        (sum, node) => sum + node.chars.length,
        0
      );
      let cursor = 0;
      let end = 0;

      record.nodes.forEach((node) => {
        node.settles = node.chars.map(() => {
          const position = total <= 1 ? 1 : cursor / (total - 1);
          cursor += 1;
          const settle =
            record.delay +
            HOLD_MS +
            position * RESOLVE_MS +
            Math.random() * JITTER_MS;
          end = Math.max(end, settle);
          return settle;
        });
      });

      record.end = end;
    });

    const session = { records, raf: 0, resolve };
    active = session;

    let lastPaint = 0;

    const paint = (now) => {
      if (active !== session) return;

      const elapsed = now - started;
      let pending = false;

      session.records.forEach((record) => {
        if (record.done) return;

        if (
          !record.el.isConnected ||
          elapsed >= record.end ||
          !isVisible(record.el)
        ) {
          finishRecord(record);
          return;
        }

        record.nodes.forEach((node) => {
          let value = '';

          node.chars.forEach((char, index) => {
            value +=
              elapsed >= node.settles[index] || !ALNUM.test(char)
                ? char
                : runeFor(char);
          });

          if (node.node.nodeValue !== value) node.node.nodeValue = value;
        });

        pending = true;
      });

      if (pending) return;

      active = null;
      if (session.raf) cancelAnimationFrame(session.raf);
      session.resolve();
    };

    const frame = (now) => {
      if (active !== session) return;

      if (now - lastPaint >= FRAME_MS - 1) {
        lastPaint = now;
        paint(now);
      }

      if (active === session) session.raf = requestAnimationFrame(frame);
    };

    session.raf = requestAnimationFrame(frame);
  });
}
