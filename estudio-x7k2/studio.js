import { createStore, undoCountForIndex } from './state.js';
import { panelForPath, badgeCountsFor } from './overview.js';
import { pendingCounts } from './translations-data.js';
import { api, initBackend } from './api.js';
import { getToken, setToken } from './github.js';
import { panels } from './panels/index.js';
import { createPreviewController, sectionForPanel } from './preview.js';
import { createUiState } from './ui-state.js';
import { requestFocus } from './focus.js';
import { openCommandPalette } from './command-palette.js';
import { mountUploadPanel } from './upload-panel.js';
import { createDraft } from './draft.js';
import { showDeployProgress } from './upload-progress.js';

await initBackend();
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
const deployState = document.querySelector('#deploy-state');
const studioRoot = document.querySelector('.studio');
const preview = document.querySelector('#preview');
const togglePreview = document.querySelector('#toggle-preview');
const frame = document.querySelector('#preview-frame');
const previewController = createPreviewController({ getFrame: () => frame });
frame.addEventListener('load', () => previewController.onLoad());
let githubStatus = {
  configured: false,
  repo: null,
  site: null,
  actionsUrl: null,
  lastCommit: null,
  dirty: false,
  ahead: 0,
  outdated: null,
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

function promptGithubToken() {
  const dialog = document.createElement('dialog');
  dialog.innerHTML =
    '<h3>Token de GitHub</h3><p class="hint">El estudio serverless escribe en el repositorio con un Personal Access Token (scope <code>repo</code>). Se guarda solo en este navegador.</p><label class="field"><span>Token</span><input type="password" id="gh-token-input" autocomplete="off" placeholder="ghp_… o github_pat_…"></label><menu><button value="ok" class="primary">Guardar</button><button value="cancel">Cancelar</button></menu>';
  document.body.append(dialog);
  const input = dialog.querySelector('#gh-token-input');
  dialog.querySelector('button[value=ok]').addEventListener('click', () => {
    const value = input.value.trim();
    if (value) {
      setToken(value);
      toast('Token guardado. Ya puedes guardar y publicar.');
      refreshGithubStatus();
    }
    dialog.close();
  });
  dialog.querySelector('button[value=cancel]').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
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
  if (api.mode === 'github') {
    // Modo serverless: cada Guardar commitea; el estado depende del store.
    if (!githubStatus.configured) {
      setDeployStateLabel('Sin registro', '—');
      deployState.dataset.state = 'unknown';
      deployState.disabled = true;
      deployState.title = githubStatus.error ?? 'El estudio serverless vive en /<owner>/<repo>/studio/.';
      return;
    }
    deployState.disabled = false;
    if (store.dirty()) {
      setDeployStateLabel('Cambios sin publicar', '●');
      deployState.dataset.state = 'dirty';
      deployState.title = 'Hay cambios en el estudio que aún no se guardan (y commitean) en GitHub.';
    } else if (githubStatus.lastCommit) {
      setDeployStateLabel('Publicado', '✓');
      deployState.dataset.state = 'clean';
      deployState.title = 'Cada Guardar commitea en GitHub; Actions publica el sitio en ~2 minutos.';
    } else {
      setDeployStateLabel('Sin registro', '—');
      deployState.dataset.state = 'unknown';
      deployState.title = 'El repositorio no tiene commits que comparar.';
    }
    return;
  }
  if (!githubStatus.configured) {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.disabled = true;
    deployState.title = githubStatus.error ?? 'El proyecto no tiene remoto de GitHub.';
    return;
  }
  deployState.disabled = false;
  if (githubStatus.outdated === true) {
    setDeployStateLabel('Cambios sin publicar', '●');
    deployState.dataset.state = 'dirty';
    deployState.title =
      githubStatus.ahead > 0
        ? `Hay ${githubStatus.ahead} commit(s) sin enviar o cambios sin guardar en git.`
        : 'Hay cambios locales sin guardar en git.';
  } else if (githubStatus.outdated === false) {
    setDeployStateLabel('Publicado', '✓');
    deployState.dataset.state = 'clean';
    deployState.title = 'El repositorio coincide con el contenido local.';
  } else {
    setDeployStateLabel('Sin registro', '—');
    deployState.dataset.state = 'unknown';
    deployState.title = 'El repositorio todavía no tiene commits que comparar.';
  }
}

async function refreshPreflight() {
  try {
    preflightReport = await api.preflight([], githubStatus);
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

async function refreshGithubStatus() {
  try {
    githubStatus = await api.githubStatus();
  } catch (error) {
    githubStatus = {
      ...githubStatus,
      configured: false,
      site: null,
      error: error.message,
      outdated: null,
    };
  }

  renderDeployState();
  refreshPreflight();

  if (!githubStatus.configured) {
    deployButton.disabled = true;
    deployButton.title = githubStatus.error ?? 'El proyecto no tiene remoto de GitHub.';
    return;
  }

  deployButton.disabled = false;
  deployButton.title = `Publica en GitHub (${githubStatus.site?.url ?? ''}) · GitHub Actions compila y publica el sitio en ~2 minutos`;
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
  refreshGithubStatus,
  githubStatus: () => githubStatus,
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
    await refreshGithubStatus();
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
  const repoLink = document.createElement('a');
  repoLink.href = githubStatus.repo
    ? `https://github.com/${githubStatus.repo}`
    : 'https://github.com';
  repoLink.target = '_blank';
  repoLink.rel = 'noopener';
  repoLink.textContent = 'Ver en GitHub';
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
  actions.append(reveal, repoLink, preview);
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
  const deploy = result.deploy ?? {};
  const site = deploy.url ?? githubStatus.site?.url ?? 'GitHub';
  const zip = result.zip
    ? `<p class="hint">ZIP de respaldo: ${(result.zip.bytes / 1024 / 1024).toFixed(1)} MB · ${
        result.zip.entries
      } entradas</p>`
    : '';
  const state =
    deploy.state === 'up-to-date'
      ? 'El repositorio ya estaba al día; no hubo cambios nuevos que enviar.'
      : deploy.pushError
        ? `Commit listo, pero el push falló: ${deploy.pushError}`
        : 'Enviado a GitHub. Actions compila y publica el sitio en ~2 minutos.';
  const actions = deploy.actionsUrl
    ? ` · <a href="${deploy.actionsUrl}" target="_blank" rel="noopener">ver Actions</a>`
    : '';
  dialog.innerHTML = `<h3>Publicado en GitHub</h3><p><a href="${site}" target="_blank" rel="noopener">${site}</a></p><p>${state}${actions}</p>${zip}<menu><button value="cancel">Cerrar</button></menu>`;
  document.body.append(dialog);
  dialog.querySelector('button[value=cancel]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => dialog.remove());
  dialog.showModal();
}

function showPublishState() {
  const dialog = document.createElement('dialog');
  const commit = githubStatus.lastCommit
    ? `${githubStatus.lastCommit.subject} · ${new Date(githubStatus.lastCommit.at).toLocaleString()}`
    : 'Sin registro';
  dialog.innerHTML = `<h3>Estado de publicación</h3>
    <p><strong>Sitio:</strong> ${githubStatus.site?.url ?? 'Sin configurar'}</p>
    <p><strong>Repositorio:</strong> ${githubStatus.repo ?? 'Sin remoto'}</p>
    <p><strong>Último commit:</strong> ${commit}</p>
    <p><strong>Estado:</strong> ${
      githubStatus.outdated === true
        ? githubStatus.ahead > 0
          ? `${githubStatus.ahead} commit(s) sin enviar`
          : 'Hay cambios sin guardar en git'
        : githubStatus.outdated === false
          ? 'Publicado'
          : 'Sin registro de comparación'
    }</p>
    ${
      githubStatus.actionsUrl
        ? `<p><a href="${githubStatus.actionsUrl}" target="_blank" rel="noopener">Ver GitHub Actions</a></p>`
        : ''
    }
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
  if (!confirm('¿Generar el ZIP de respaldo del sitio?')) return;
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
        githubStatus = job.result?.status ?? githubStatus;
        showDeploy(job.result);
        if (job.result?.deploy?.pushError) {
          toast(`Commit listo, pero el push falló: ${job.result.deploy.pushError}`);
        } else {
          toast('Enviado a GitHub. Actions publicará el sitio en ~2 minutos.');
        }
      }
      await refreshGithubStatus();
      deployButton.disabled = false;
    },
  });
}

async function runDeploy() {
  if (store.dirty()) {
    toast('Guarda los cambios antes de publicar.');
    return;
  }
  if (!githubStatus.configured) {
    toast(githubStatus.error ?? 'El proyecto no tiene remoto de GitHub.');
    openPanel('ajustes');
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
if (api.mode === 'github') {
  // La vista previa del modo serverless es el sitio publicado en Pages.
  frame.src = new URL('../', location.href).href;
  if (!getToken()) {
    toast('Estudio serverless: pega tu token de GitHub para guardar y publicar.', {
      actionLabel: 'Token',
      onAction: promptGithubToken,
      timeout: 9000,
    });
  }
}
refreshGithubStatus();
