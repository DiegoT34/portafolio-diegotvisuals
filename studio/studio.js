import { createStore, undoCountForIndex } from './state.js';
import { panelForPath, badgeCountsFor } from './overview.js';
import { pendingCounts } from './translations-data.js';
import { api } from './api.js';
import { panels } from './panels/index.js';
import { createPreviewController, sectionForPanel } from './preview.js';
import { createUiState } from './ui-state.js';
import { requestFocus } from './focus.js';
import { openCommandPalette } from './command-palette.js';
import { mountUploadPanel } from './upload-panel.js';
import { createDraft } from './draft.js';
import { showDeployProgress } from './upload-progress.js';

const loaded = await api.load().catch((error) => {
  document.body.textContent = `No se pudo abrir el estudio: ${error.message}`;
  throw error;
});
const store = createStore(loaded.content);
const draft = createDraft({ storage: localStorage });
const draftBanner = document.querySelector('#draft-banner');
const savedDraft = draft.load();
let savedAt = 0;
try {
  savedAt = Number(localStorage.getItem('dgv-studio-saved-at') ?? 0);
} catch {}
const ui = createUiState({ panels: Object.keys(panels) });
let hashes = loaded.hashes;
const panelRoot = document.querySelector('#panel');
const nav = document.querySelector('#nav');
const status = document.querySelector('#status');
const undoButton = document.querySelector('#undo');
const redoButton = document.querySelector('#redo');
const saveButton = document.querySelector('#save');
const checkButton = document.querySelector('#check');
const buildButton = document.querySelector('#build');
const deployButton = document.querySelector('#deploy');
const deployCount = document.querySelector('#deploy-count');
const deployState = document.querySelector('#deploy-state');
const studioRoot = document.querySelector('.studio');
const preview = document.querySelector('#preview');
const togglePreview = document.querySelector('#toggle-preview');
const frame = document.querySelector('#preview-frame');
const previewController = createPreviewController({ getFrame: () => frame });
frame.addEventListener('load', () => previewController.onLoad());
let netlifyStatus = {
  configured: false,
  limit: 20,
  remaining: 20,
  site: null,
  error: null,
};
let preflightReport = null;
let lastReport = null;

const preflightNode = document.querySelector('#preflight-state');

function toast(message, { actionLabel = '', onAction = null, timeout = 2600 } = {}) {
  const node = document.querySelector('#toast');
  node.innerHTML = '';
  const text = document.createElement('span');
  text.textContent = message;
  node.append(text);
  if (actionLabel && onAction) {
    const action = document.createElement('button');
    action.type = 'button';
    action.className = 'toast__action';
    action.textContent = actionLabel;
    action.addEventListener('click', () => {
      onAction();
      node.classList.remove('is-visible');
    });
    node.append(action);
  }
  node.classList.add('is-visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => node.classList.remove('is-visible'), timeout);
}

function refreshPreview({ section = sectionForPanel(currentPanel) } = {}) {
  if (preview.hidden) return;
  previewController.reload({ section });
}

const PREVIEW_MODES = ['normal', 'floating', 'hidden'];
let previewMode = 'normal';

function loadPreviewMode() {
  let value = 'normal';
  try {
    value = localStorage.getItem('dgv-studio-preview') ?? 'normal';
  } catch {}
  if (value === '1') return 'normal';
  if (value === '0') return 'hidden';
  return PREVIEW_MODES.includes(value) ? value : 'normal';
}

function setPreviewMode(mode, { reload = false } = {}) {
  previewMode = mode;
  preview.hidden = mode === 'hidden';
  studioRoot.classList.toggle('preview-off', mode === 'hidden');
  studioRoot.classList.toggle('preview-floating', mode === 'floating');
  const next = PREVIEW_MODES[(PREVIEW_MODES.indexOf(mode) + 1) % PREVIEW_MODES.length];
  togglePreview.setAttribute('aria-expanded', String(mode !== 'hidden'));
  const modeName = { normal: 'normal', floating: 'flotante', hidden: 'oculta' };
  togglePreview.title = `Vista: ${modeName[mode]}. Siguiente: ${modeName[next]}`;
  togglePreview.querySelector('.long').textContent =
    mode === 'normal' ? 'Vista flotante' : mode === 'floating' ? 'Ocultar vista' : 'Mostrar vista';
  togglePreview.querySelector('.short').textContent =
    mode === 'normal' ? 'Flotar' : mode === 'floating' ? 'Ocultar' : 'Vista';
  try {
    localStorage.setItem('dgv-studio-preview', mode);
  } catch {}
  if (mode !== 'hidden' && reload) refreshPreview();
}

function cyclePreviewMode() {
  setPreviewMode(PREVIEW_MODES[(PREVIEW_MODES.indexOf(previewMode) + 1) % PREVIEW_MODES.length], {
    reload: true,
  });
}

function renderStatus() {
  status.textContent = store.dirty() ? 'Cambios sin guardar' : 'Limpio';
  undoButton.disabled = !store.canUndo();
  redoButton.disabled = !store.canRedo();
  const dirtyKeys = new Set(store.dirtyKeys());
  [...nav.children].forEach((button) => {
    const id = button.dataset.panel;
    const keys = (button.dataset.keys ?? '').split(',').filter(Boolean);
    button.classList.toggle('is-dirty', keys.some((key) => dirtyKeys.has(key)));

    let counts = badgeCountsFor(lastReport ?? preflightReport, id);
    if (!lastReport && id === 'traducciones') {
      const pending = pendingCounts(store.get().i18n);
      counts = { errors: 0, warnings: pending.en + pending.pt };
    }
    const badge = button.querySelector('.nav-badge');
    badge.textContent = counts.errors || counts.warnings
      ? `${counts.errors}/${counts.warnings}`
      : '';
    badge.hidden = !badge.textContent;
    if (badge.textContent) {
      badge.title = `Errores: ${counts.errors} · Avisos: ${counts.warnings}. Pulse para ver el informe filtrado.`;
    }
  });
}

function registerImage(entry) {
  if (!entry) return;
  if (!loaded.library.images.some((image) => image.slug === entry.slug)) {
    loaded.library.images.push(entry);
  }
}

function unregisterImage(slug) {
  loaded.library.images = loaded.library.images.filter((image) => image.slug !== slug);
}

function setDeployStateLabel(long, short) {
  const longNode = deployState.querySelector('.long');
  const shortNode = deployState.querySelector('.short');
  if (longNode) longNode.textContent = long;
  if (shortNode) shortNode.textContent = short;
  deployState.setAttribute('aria-label', long);
}

function renderDeployState() {
  if (!netlifyStatus.configured) {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.disabled = true;
    deployState.title = 'Configura el token de Netlify en Ajustes.';
    return;
  }
  deployState.disabled = false;
  if (netlifyStatus.outdated === true) {
    setDeployStateLabel('Cambios sin publicar', '●');
    deployState.dataset.state = 'dirty';
    deployState.title = 'Hay cambios locales después de la última subida.';
  } else if (netlifyStatus.outdated === false) {
    setDeployStateLabel('Publicado', '✓');
    deployState.dataset.state = 'clean';
    deployState.title = 'El sitio live coincide con el contenido local.';
  } else {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.title = 'No hay una subida registrada desde el estudio para comparar.';
  }
}

async function refreshPreflight() {
  try {
    preflightReport = await api.preflight([], netlifyStatus);
    const blocking = preflightReport.blocking?.length ?? 0;
    const warnings = preflightReport.warnings?.length ?? 0;
    preflightNode.hidden = false;
    preflightNode.textContent = blocking
      ? `${blocking} ${blocking === 1 ? 'bloqueante' : 'bloqueantes'}`
      : warnings
        ? `${warnings} ${warnings === 1 ? 'aviso' : 'avisos'}`
        : 'Listo para publicar';
    preflightNode.dataset.state = blocking ? 'blocking' : warnings ? 'warning' : 'ok';
    renderStatus();
  } catch {
    preflightNode.hidden = true;
    preflightReport = null;
  }
}

async function refreshNetlifyStatus() {
  try {
    netlifyStatus = await api.netlifyStatus();
  } catch (error) {
    netlifyStatus = {
      configured: false,
      limit: 20,
      remaining: 20,
      site: null,
      error: error.message,
      outdated: null,
      publishedAt: null,
      lastDeploy: null,
    };
  }

  renderDeployState();
  refreshPreflight();

  if (!netlifyStatus.configured) {
    deployCount.textContent = 'sin token';
    deployButton.disabled = true;
    deployButton.title = 'Configura el token de Netlify en Ajustes para publicar automáticamente.';
    return;
  }

  deployCount.textContent = `${netlifyStatus.remaining}/${netlifyStatus.limit}`;
  deployButton.disabled = netlifyStatus.remaining <= 0;
  deployButton.title = `Subida automática a ${netlifyStatus.site?.url ?? 'Netlify'} · quedan ${
    netlifyStatus.remaining
  } de ${netlifyStatus.limit} subidas estimadas este mes`;
}

function undoLast() {
  const label = store.undo();
  openPanel(currentPanel);
  renderStatus();
  if (label) toast(`Deshacer: ${label}`);
}

function undoUntil(index) {
  const steps = undoCountForIndex(store.history(), index);
  let label = null;
  for (let step = 0; step < steps && store.canUndo(); step += 1) {
    label = store.undo();
  }
  openPanel(currentPanel);
  renderStatus();
  if (label) toast(`Deshacer: ${label}`);
}

const ctx = {
  store,
  ui,
  library: loaded.library,
  api,
  save,
  refreshPreview,
  toast,
  registerImage,
  unregisterImage,
  openPanel,
  undoLast,
  currentPanel: () => currentPanel,
  refreshNetlifyStatus,
  netlifyStatus: () => netlifyStatus,
  previewText: (path, value) => previewController.applyText(path, value),
  highlightPreview: (path) => previewController.highlight(path),
  actions: {
    panels: Object.fromEntries(Object.entries(panels).map(([id, panel]) => [id, panel.label])),
    save: () => save(),
    check: () => runCheck(),
    build: () => runBuild(),
    deploy: () => runDeploy(),
    openPage: () => document.querySelector('#open-page').click(),
    togglePreview: () => cyclePreviewMode(),
    settings: () => openPanel('ajustes'),
    focus: (panel, target) => {
      requestFocus(panel, target);
      openPanel(panel);
    },
  },
};

if (savedDraft && Object.keys(savedDraft.changes ?? {}).length && draft.isNewer(savedDraft.savedAt, savedAt)) {
  draftBanner.hidden = false;
  draftBanner.querySelector('[data-action="restore"]').addEventListener('click', () => {
    store.updateMany(Object.keys(savedDraft.changes), (state) =>
      Object.assign(state, savedDraft.changes)
    );
    draft.clear();
    draftBanner.hidden = true;
    openPanel(currentPanel);
    toast('Borrador recuperado.');
  });
  draftBanner.querySelector('[data-action="discard"]').addEventListener('click', () => {
    draft.clear();
    draftBanner.hidden = true;
  });
}
store.subscribe(() => {
  if (store.dirty()) draft.save(store.changes());
  else draft.clear();
});

async function save({ force = false, skipConfirm = false } = {}) {
  // Vuelca el campo activo antes de guardar (el input tiene debounce).
  document.activeElement?.dispatchEvent?.(new Event('change', { bubbles: true }));
  if (!store.dirty()) return toast('No hay cambios.');
  if (!skipConfirm && !force && !confirm('¿Guardar los cambios en el proyecto?')) return;
  saveButton.disabled = true;
  try {
    const result = await api.save(store.changes(), hashes);
    hashes = { ...hashes, ...result.hashes };
    store.markSaved();
    draft.clear();
    try {
      localStorage.setItem('dgv-studio-saved-at', String(Date.now()));
    } catch {}
    refreshPreview();
    await refreshNetlifyStatus();
    toast('Guardado.');
  } catch (error) {
    if (error.code === 'CONFLICT') {
      if (!force && confirm(`El archivo ${error.file ?? ''} cambió por fuera. ¿Sobrescribir con tus cambios?`)) {
        const fresh = await api.load();
        hashes = fresh.hashes;
        saveButton.disabled = false;
        return save({ force: true, skipConfirm: true });
      }
      toast('Guardado cancelado. Recarga el estudio para ver los cambios externos.');
    } else if (error.code === 'VALIDATION') {
      toast(`Revisa ${error.errors?.[0]?.path ?? 'el contenido'}: ${error.errors?.[0]?.message ?? ''}`);
    } else {
      toast(error.message);
    }
  } finally {
    saveButton.disabled = false;
    renderStatus();
  }
}

function showReport(result, { panel = null } = {}) {
  const dialog = document.createElement('dialog');
  const filtered = (items) =>
    panel ? items.filter((item) => panelForPath(item.path) === panel) : items;
  dialog.innerHTML = `<h3>Revisión${panel ? ` · ${panel}` : ''}</h3><div id="report"></div><menu><button value="cancel">Cerrar</button></menu>`;
  const box = dialog.querySelector('#report');
  const errors = filtered(result.errors ?? []);
  const warnings = filtered(result.warnings ?? []);
  const list = (title, items, kind) => {
    const heading = document.createElement('h4');
    heading.textContent = `${title} (${items.length})`;
    box.append(heading);
    if (!items.length) {
      const empty = document.createElement('p');
      empty.className = 'hint';
      empty.textContent = 'Ninguno.';
      box.append(empty);
      return;
    }
    items.forEach((item) => {
      const row = document.createElement('div');
      row.className = kind === 'error' ? 'warn' : 'hint';
      row.textContent = `${item.path}: ${item.message}`;
      const panel = panelForPath(item.path);
      if (panel) {
        const go = document.createElement('button');
        go.type = 'button';
        go.textContent = 'Ir';
        go.addEventListener('click', () => {
          dialog.close();
          openPanel(panel);
        });
        row.append(' ', go);
      }
      box.append(row);
    });
  };
  list('Errores', errors, 'error');
  list('Avisos', warnings, 'warning');
  if (result.tests) {
    const tests = document.createElement('h4');
    tests.textContent = result.tests.ok ? 'Tests: todos pasan' : 'Tests: fallaron';
    box.append(tests);
    if (!result.tests.ok && result.tests.stdout) {
      const pre = document.createElement('pre');
      pre.textContent = result.tests.stdout.slice(-4000);
      box.append(pre);
    }
  }
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

function showBuild(result) {
  const dialog = document.createElement('dialog');
  const megabytes = (result.bytes / 1024 / 1024).toFixed(1);
  const name = String(result.zipPath).split(/[\\/]/).pop();
  dialog.innerHTML = `<h3>ZIP listo</h3><p>${megabytes} MB · ${result.entries} entradas · ${Math.round(
    result.durationMs / 1000
  )} s</p><p class="hint">${result.zipPath}</p><div class="toolbar" id="build-actions"></div><menu><button value="cancel">Cerrar</button></menu>`;
  const actions = dialog.querySelector('#build-actions');
  const reveal = document.createElement('button');
  reveal.type = 'button';
  reveal.textContent = 'Abrir carpeta';
  reveal.addEventListener('click', () => api.reveal(name));
  const drop = document.createElement('a');
  drop.href = 'https://app.netlify.com/drop';
  drop.target = '_blank';
  drop.rel = 'noopener';
  drop.textContent = 'Abrir Netlify Drop';
  const preview = document.createElement('button');
  preview.type = 'button';
  preview.textContent = 'Ver compilado';
  preview.addEventListener('click', async () => {
    try {
      const { url } = await api.startPreview();
      window.open(url, '_blank', 'noopener');
      const stop = document.createElement('button');
      stop.type = 'button';
      stop.textContent = 'Detener vista previa';
      stop.addEventListener('click', () => api.stopPreview());
      actions.append(stop);
    } catch (error) {
      toast(error.message);
    }
  });
  actions.append(reveal, drop, preview);
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

function showPreflight(report, onPublish) {
  const dialog = document.createElement('dialog');
  dialog.className = 'preflight-dialog';
  dialog.innerHTML = '<h3>Antes de publicar</h3><div id="preflight-body"></div><menu></menu>';
  document.body.append(dialog);
  const body = dialog.querySelector('#preflight-body');
  const menu = dialog.querySelector('menu');

  const groups = [
    ['Bloqueantes', report.blocking, 'blocking'],
    ['Avisos', report.warnings, 'warnings'],
    ['Información', report.info, 'info'],
  ];
  groups.forEach(([title, checks, kind]) => {
    if (!checks?.length) return;
    const h4 = document.createElement('h4');
    h4.textContent = `${title} (${checks.length})`;
    body.append(h4);
    checks.forEach((item) => {
      const p = document.createElement('p');
      p.className = kind === 'blocking' ? 'warn' : 'hint';
      p.textContent = `${item.label}${item.count ? ` · ${item.count}` : ''}${
        item.detail ? ` · ${item.detail}` : ''
      }`;
      body.append(p);
    });
  });

  if (!report.blocking?.length) {
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.className = 'primary';
    ok.textContent = report.warnings?.length ? 'Publicar con avisos' : 'Publicar ahora';
    ok.addEventListener('click', () => {
      dialog.close();
      onPublish();
    });
    menu.append(ok);
  }
  const cancel = document.createElement('button');
  cancel.type = 'button';
  cancel.value = 'cancel';
  cancel.textContent = 'Cancelar';
  cancel.addEventListener('click', () => dialog.close());
  menu.append(cancel);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

function showDeploy(result) {
  const dialog = document.createElement('dialog');
  const site = result.deploy?.url ?? netlifyStatus.site?.url ?? 'Netlify';
  const status = result.status ?? netlifyStatus;
  const zip = result.zip
    ? `<p class="hint">ZIP de respaldo: ${(result.zip.bytes / 1024 / 1024).toFixed(1)} MB · ${
        result.zip.entries
      } entradas</p>`
    : '';
  dialog.innerHTML = `<h3>Publicado en Netlify</h3><p><a href="${site}" target="_blank" rel="noopener">${site}</a></p><p>Deploy <code>${result.deploy?.id ?? ''}</code> · quedan ${status.remaining} de ${status.limit} subidas estimadas este mes.</p>${zip}<menu><button value="cancel">Cerrar</button></menu>`;
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

function showPublishState() {
  const dialog = document.createElement('dialog');
  const last = netlifyStatus.publishedAt
    ? new Date(netlifyStatus.publishedAt).toLocaleString()
    : 'Sin registro';
  const deploy = netlifyStatus.lastDeploy?.at
    ? new Date(netlifyStatus.lastDeploy.at).toLocaleString()
    : 'Sin registro';
  dialog.innerHTML = `<h3>Estado de publicación</h3>
    <p><strong>Sitio:</strong> ${netlifyStatus.site?.url ?? 'Sin configurar'}</p>
    <p><strong>Última subida:</strong> ${deploy}</p>
    <p><strong>Contenido publicado:</strong> ${last}</p>
    <p><strong>Estado:</strong> ${
      netlifyStatus.outdated === true
        ? 'Hay cambios sin publicar'
        : netlifyStatus.outdated === false
          ? 'Publicado'
          : 'Sin registro de comparación'
    }</p>
    <p><strong>Subidas restantes:</strong> ${netlifyStatus.remaining} de ${netlifyStatus.limit}</p>
    <menu><button value="cancel">Cerrar</button></menu>`;
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

deployState.addEventListener('click', showPublishState);

let scrollTimer;
panelRoot.addEventListener('scroll', () => {
  if (!currentPanel) return;
  clearTimeout(scrollTimer);
  scrollTimer = setTimeout(() => ui.setScroll(currentPanel, panelRoot.scrollTop), 150);
});

function openPanel(id) {
  if (currentPanel && currentPanel !== id) ui.setScroll(currentPanel, panelRoot.scrollTop);
  currentPanel = id;
  ui.setPanel(id);
  [...nav.children].forEach((button) => button.classList.toggle('is-active', button.dataset.panel === id));
  panelRoot.innerHTML = '';
  panels[id].mount(panelRoot, ctx);
  previewController.request(sectionForPanel(id));
  requestAnimationFrame(() => {
    panelRoot.scrollTop = ui.scroll(id);
  });
}

Object.entries(panels).forEach(([id, panel]) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.panel = id;
  button.dataset.keys = (panel.keys ?? []).join(',');
  button.textContent = panel.label;
  const badge = document.createElement('span');
  badge.className = 'nav-badge';
  badge.hidden = true;
  button.append(badge);
  badge.addEventListener('click', (event) => {
    event.stopPropagation();
    if (!lastReport) runCheck({ panel: id });
    else showReport(lastReport, { panel: id });
  });
  button.addEventListener('click', () => openPanel(id));
  nav.append(button);
});

undoButton.addEventListener('click', () => undoLast());
document.querySelector('#undo-history').addEventListener('click', () => {
  const dialog = document.createElement('dialog');
  dialog.innerHTML = '<h3>Historial de cambios</h3><div id="undo-list"></div><menu><button value="cancel">Cerrar</button></menu>';
  document.body.append(dialog);
  const list = dialog.querySelector('#undo-list');
  const entries = store.history().reverse();
  entries.forEach((entry) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.index = String(entry.index);
    button.textContent = entry.label;
    button.addEventListener('click', () => {
      dialog.close();
      undoUntil(Number(button.dataset.index));
    });
    list.append(button);
  });
  if (!entries.length) {
    const empty = document.createElement('p');
    empty.className = 'hint';
    empty.textContent = 'No hay cambios recientes.';
    list.append(empty);
  }
  dialog.querySelector('button[value=cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
});
redoButton.addEventListener('click', () => {
  store.redo();
  openPanel(currentPanel);
  renderStatus();
});
saveButton.addEventListener('click', () => save());
checkButton.disabled = false;
buildButton.disabled = false;
async function runCheck({ panel = null } = {}) {
  checkButton.disabled = true;
  toast('Revisando…');
  try {
    lastReport = await api.check();
    showReport(lastReport, { panel });
    renderStatus();
  } catch (error) {
    toast(error.message);
  } finally {
    checkButton.disabled = false;
  }
}

async function runBuild() {
  if (!confirm('¿Generar el ZIP para Netlify Drop?')) return;
  buildButton.disabled = true;
  toast('Generando ZIP…');
  try {
    showBuild(await api.build());
  } catch (error) {
    toast(`Build falló: ${error.message}`);
  } finally {
    buildButton.disabled = false;
  }
}

async function publishNow() {
  deployButton.disabled = true;
  showDeployProgress(api, {
    onDone: async (job) => {
      if (job.error) {
        toast(`No se pudo publicar: ${job.error}`);
      } else {
        netlifyStatus = job.result?.status ?? netlifyStatus;
        deployCount.textContent = `${netlifyStatus.remaining}/${netlifyStatus.limit}`;
        showDeploy(job.result);
        if (job.result?.gitSync?.error) {
          toast(`Publicado, pero el repo no se actualizó: ${job.result.gitSync.error}`);
        } else {
          toast('Publicado en Netlify y repositorio actualizado.');
        }
      }
      await refreshNetlifyStatus();
      deployButton.disabled = false;
    },
  });
}

async function runDeploy() {
  if (store.dirty()) {
    toast('Guarda los cambios antes de publicar.');
    return;
  }
  if (!netlifyStatus.configured) {
    toast('Configura el token de Netlify en Ajustes.');
    openPanel('ajustes');
    return;
  }
  if (netlifyStatus.remaining <= 0) {
    toast('No quedan subidas estimadas este mes. Usa ZIP + Netlify Drop.');
    return;
  }

  let report;
  try {
    report = preflightReport ?? (await api.preflight(store.dirtyKeys()));
  } catch (error) {
    toast(`No se pudo revisar antes de publicar: ${error.message}`);
    return;
  }
  showPreflight(report, () => publishNow());
}

checkButton.addEventListener('click', () => runCheck());
buildButton.addEventListener('click', () => runBuild());
deployButton.addEventListener('click', () => runDeploy());
document.querySelector('#reload-preview').addEventListener('click', () => refreshPreview());
togglePreview.addEventListener('click', () => {
  cyclePreviewMode();
});
document.addEventListener('keydown', (event) => {
  if (!(event.ctrlKey || event.metaKey)) return;
  if (event.key.toLowerCase() === 'k') {
    event.preventDefault();
    openCommandPalette(ctx);
    return;
  }
  if (event.key.toLowerCase() === 's') {
    event.preventDefault();
    save();
  }
  if (event.key.toLowerCase() === 'z') {
    const typing = ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName) || event.target.isContentEditable;
    if (typing) return; // deja el deshacer nativo del campo
    event.preventDefault();
    event.shiftKey ? store.redo() : store.undo();
    openPanel(currentPanel);
    renderStatus();
  }
});
window.addEventListener('pagehide', () => draft.flush());
window.addEventListener('beforeunload', (event) => {
  if (store.dirty()) event.preventDefault();
});
store.subscribe(renderStatus);

setPreviewMode(loadPreviewMode());

let currentPanel = null;
mountUploadPanel();
openPanel(ui.panel());
renderStatus();
refreshNetlifyStatus();
