import { subscribe, getSnapshot, clear, retryFailed } from './upload-queue.js';

const TYPE_LABEL = {
  foto: 'Foto',
  video: 'Vídeo',
  retrato: 'Retrato',
  cv: 'CV',
  hero: 'Hero',
};

export function mountUploadPanel() {
  let host = document.querySelector('#upload-panel');
  if (!host) {
    host = document.createElement('div');
    host.id = 'upload-panel';
    document.body.append(host);
  }
  let hideTimer = 0;

  function render(snapshot) {
    clearTimeout(hideTimer);
    if (!snapshot.total) {
      host.hidden = true;
      host.innerHTML = '';
      return;
    }
    host.hidden = false;
    const finished = snapshot.pending === 0;
    if (finished && !snapshot.failed) {
      hideTimer = setTimeout(() => {
        const current = getSnapshot();
        if (current.pending === 0 && !current.failed) clear();
      }, 2500);
    }

    host.innerHTML = '';
    const head = document.createElement('div');
    head.className = 'upload-panel__head';
    const title = document.createElement('strong');
    title.textContent = snapshot.failed ? 'Subidas con errores' : 'Subiendo archivos';
    const counts = document.createElement('span');
    counts.textContent = `Total ${snapshot.total} · Hechas ${snapshot.completed} · Pendientes ${snapshot.pending}`;
    head.append(title, counts);

    const bar = document.createElement('div');
    bar.className = 'upload-panel__bar';
    const fill = document.createElement('span');
    fill.style.width = `${Math.round((snapshot.completed / snapshot.total) * 100)}%`;
    bar.append(fill);

    const list = document.createElement('div');
    list.className = 'upload-panel__list';
    snapshot.items.slice(-5).forEach((item) => {
      const row = document.createElement('div');
      row.className = `upload-panel__item is-${item.status}`;
      const label = document.createElement('span');
      label.textContent = `${TYPE_LABEL[item.type] ?? item.type} · ${item.label}`;
      const state = document.createElement('small');
      state.textContent =
        item.status === 'done'
          ? 'hecho'
          : item.status === 'error'
            ? item.error ?? 'error'
            : item.status === 'uploading'
              ? 'subiendo…'
              : 'en cola';
      row.append(label, state);
      list.append(row);
    });

    host.append(head, bar, list);

    if (snapshot.failed) {
      const actions = document.createElement('div');
      actions.className = 'upload-panel__actions';
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Reintentar';
      retry.addEventListener('click', () => {
        retryFailed().forEach((job) => job.catch(() => {}));
      });
      const clean = document.createElement('button');
      clean.type = 'button';
      clean.textContent = 'Limpiar';
      clean.addEventListener('click', () => clear());
      actions.append(retry, clean);
      host.append(actions);
    }
  }

  subscribe(render);
  render(getSnapshot());
}
