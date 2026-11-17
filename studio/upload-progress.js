const STEPS = [
  ['build', 'Construyendo'],
  ['preparando', 'Preparando archivos'],
  ['creando', 'Creando deploy'],
  ['subiendo', 'Subiendo cambios'],
  ['esperando', 'Esperando a Netlify'],
  ['listo', 'Publicado'],
];

const MESSAGES = [
  'Reuniendo las fotos y los textos del portafolio…',
  'Optimizando lo que se va a enviar…',
  'Subiendo solo lo que cambió…',
  'Netlify está revisando el deploy…',
  'Ya casi está listo…',
];

export function showDeployProgress(api, { onDone } = {}) {
  let host = document.querySelector('#deploy-progress');
  if (!host) {
    host = document.createElement('div');
    host.id = 'deploy-progress';
    document.body.append(host);
  }
  host.hidden = false;
  host.innerHTML = '';

  const head = document.createElement('div');
  head.className = 'deploy-progress__head';
  const title = document.createElement('strong');
  title.textContent = 'Subiendo a Netlify';
  const state = document.createElement('span');
  state.textContent = 'Preparando…';
  head.append(title, state);

  const bar = document.createElement('div');
  bar.className = 'deploy-progress__bar';
  const fill = document.createElement('span');
  bar.append(fill);

  const list = document.createElement('div');
  list.className = 'deploy-progress__steps';
  STEPS.forEach(([key, label]) => {
    const row = document.createElement('div');
    row.className = 'deploy-progress__step';
    row.dataset.step = key;
    const dot = document.createElement('span');
    dot.className = 'deploy-progress__dot';
    row.append(dot, document.createTextNode(label));
    list.append(row);
  });

  const message = document.createElement('p');
  message.className = 'deploy-progress__message';

  host.append(head, bar, list, message);

  let messageIndex = 0;
  const timer = setInterval(() => {
    messageIndex = (messageIndex + 1) % MESSAGES.length;
    message.textContent = MESSAGES[messageIndex];
  }, 2600);
  message.textContent = MESSAGES[0];

  let finished = false;
  async function poll(id) {
    if (finished) return;
    try {
      const job = await api.netlifyDeployStatus(id);
      fill.style.width = `${job.progress ?? 0}%`;
      state.textContent = job.done ? 'Completado' : job.error ? 'Error' : 'En curso…';
      host.dataset.state = job.error ? 'error' : job.done ? 'done' : 'loading';

      const currentIndex = STEPS.findIndex(([key]) => key === job.phase);
      [...list.children].forEach((row, index) => {
        row.classList.toggle('is-active', index === currentIndex && !job.done && !job.error);
        row.classList.toggle('is-done', job.done || (currentIndex >= 0 && index < currentIndex));
        row.classList.toggle('is-error', Boolean(job.error) && index === currentIndex);
      });
      if (job.log?.length) message.textContent = job.log.at(-1);

      if (job.done || job.error) {
        finished = true;
        clearInterval(timer);
        onDone?.(job);
        setTimeout(() => {
          host.hidden = true;
        }, 4000);
        return;
      }
    } catch (error) {
      clearInterval(timer);
      host.dataset.state = 'error';
      state.textContent = 'Error';
      message.textContent = error.message;
      finished = true;
      onDone?.({ error: error.message });
      return;
    }
    setTimeout(() => poll(id), 700);
  }

  (async () => {
    try {
      const { id } = await api.netlifyDeployStart();
      poll(id);
    } catch (error) {
      clearInterval(timer);
      host.dataset.state = 'error';
      state.textContent = 'Error';
      message.textContent = error.message;
      onDone?.({ error: error.message });
    }
  })();
}
