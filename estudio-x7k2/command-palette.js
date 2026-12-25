const normalize = (value) =>
  String(value)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

export function buildCommands(content, actions) {
  const commands = [];

  Object.entries(actions.panels ?? {}).forEach(([id, label]) => {
    commands.push({
      id: `panel:${id}`,
      label,
      group: 'Secciones',
      run: () => actions.openPanel(id),
    });
  });

  (content.works?.items ?? []).forEach((item) => {
    const alt = content.i18n?.es?.worksAlts?.[item.slug] ?? '';
    commands.push({
      id: `photo:${item.slug}`,
      label: `${item.slug} · ${alt}`,
      group: 'Fotos',
      run: () => actions.focus('trabajo', { type: 'photo', id: item.slug }),
    });
  });

  (content.services ?? []).forEach((service) => {
    commands.push({
      id: `service:${service.id}`,
      label: content.i18n?.es?.services?.items?.[service.id]?.title ?? service.id,
      group: 'Servicios',
      run: () => actions.focus('servicios', { type: 'service', id: service.id }),
    });
  });

  (content.bestWorks ?? []).forEach((item) => {
    commands.push({
      id: `case:${item.id}`,
      label: content.i18n?.es?.best?.items?.[item.id]?.title ?? item.id,
      group: 'Casos',
      run: () => actions.focus('mejores', { type: 'case', id: item.id }),
    });
  });

  [
    ['guardar', 'Guardar', actions.save],
    ['revisar', 'Revisar', actions.check],
    ['zip', 'Generar ZIP', actions.build],
    ['subir', 'Subir', actions.deploy],
    ['pagina', 'Abrir página', actions.openPage],
    ['vista', 'Ocultar/Mostrar vista', actions.togglePreview],
    ['ajustes', 'Ir a Ajustes', actions.settings],
  ].forEach(([id, label, run]) => {
    commands.push({ id: `action:${id}`, label, group: 'Acciones', run });
  });

  return commands;
}

export function searchCommands(commands, query) {
  const needle = normalize(query.trim());
  if (!needle) return commands;
  const matches = commands.filter((item) =>
    normalize(`${item.label} ${item.group}`).includes(needle)
  );
  return matches.sort((a, b) => {
    const aStarts = normalize(a.label).startsWith(needle) ? 0 : 1;
    const bStarts = normalize(b.label).startsWith(needle) ? 0 : 1;
    return aStarts - bStarts || a.label.localeCompare(b.label);
  });
}

export function openCommandPalette(ctx) {
  const dialog = document.createElement('dialog');
  dialog.className = 'palette-dialog';
  dialog.innerHTML = `
    <form method="dialog">
      <input id="palette-search" type="text" placeholder="Buscar sección, foto, servicio o acción…" aria-label="Buscar en el estudio" autocomplete="off" />
      <div id="palette-list" class="palette-list"></div>
      <menu><button value="cancel">Cerrar</button></menu>
    </form>
  `;
  document.body.append(dialog);

  const input = dialog.querySelector('#palette-search');
  const list = dialog.querySelector('#palette-list');
  let items = [];
  let index = 0;

  function activate() {
    [...list.children].forEach((button, position) => {
      button.classList.toggle('is-active', position === index);
    });
    list.children[index]?.scrollIntoView({ block: 'nearest' });
  }

  function draw() {
    items = searchCommands(buildCommands(ctx.store.get(), ctx.actions), input.value);
    index = 0;
    list.innerHTML = '';
    items.forEach((item, position) => {
      const button = document.createElement('button');
      button.type = 'button';
      const label = document.createElement('span');
      label.textContent = item.label;
      const group = document.createElement('small');
      group.textContent = item.group;
      button.append(label, group);
      button.addEventListener('mousemove', () => {
        index = position;
        activate();
      });
      button.addEventListener('click', () => {
        item.run();
        dialog.close();
      });
      list.append(button);
    });
    activate();
  }

  input.addEventListener('input', draw);
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      index = Math.min(index + 1, items.length - 1);
      activate();
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      index = Math.max(index - 1, 0);
      activate();
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const item = items[index];
      if (item) {
        item.run();
        dialog.close();
      }
    }
  });

  dialog.addEventListener('close', () => dialog.remove());
  draw();
  dialog.showModal();
  input.focus();
}
