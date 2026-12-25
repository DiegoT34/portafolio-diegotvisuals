import { sectionCoverage } from '../state.js';
import { PANEL_BY_SECTION } from '../overview.js';
import { openPicker } from '../pickers.js';
import { floatConfig } from '../../js/data/float-carousel.js';

const DEFAULT_NETLIFY_SITE = 'diegotvisuals-portafolio.netlify.app';

export default {
  label: 'Ajustes',
  keys: [],
  async mount(root, ctx) {
    root.innerHTML = `<h2>Ajustes</h2><div id="settings"></div>`;
    const box = root.querySelector('#settings');

    function block(title) {
      const section = document.createElement('section');
      section.className = 'service-editor';
      const heading = document.createElement('h3');
      heading.textContent = title;
      section.append(heading);
      return section;
    }

    async function render() {
      const [diagnostics, backups, trash, netlify, ai] = await Promise.all([
        ctx.api.diagnostics(),
        ctx.api.backups(),
        ctx.api.trash(),
        ctx.api.netlifyStatus().catch((error) => ({
          configured: false,
          site: null,
          siteInput: DEFAULT_NETLIFY_SITE,
          limit: 20,
          used: 0,
          remaining: 20,
          month: '',
          source: 'none',
          error: error.message,
          lastDeploy: null,
        })),
        ctx.api.aiStatus().catch(() => ({ configured: false, provider: null })),
      ]);
      const unsaved = ctx.store.dirty();
      box.innerHTML = '';

      const netlifyBox = block('Publicación automática (Netlify)');
      const netlifyStatus = document.createElement('p');
      netlifyStatus.className = netlify.error ? 'warn' : 'hint';
      if (netlify.configured) {
        netlifyStatus.textContent = `Vinculado a ${netlify.site?.name ?? netlify.site?.url}. Subidas este mes: ${
          netlify.used
        }/${netlify.limit} · quedan ${netlify.remaining}.`;
        if (netlify.error) netlifyStatus.textContent += ` Aviso: ${netlify.error}`;
      } else {
        netlifyStatus.textContent = netlify.error
          ? `Sin token. ${netlify.error}`
          : `Sin token. Pega el token para vincular ${DEFAULT_NETLIFY_SITE}.`;
      }
      netlifyBox.append(netlifyStatus);

      const tokenField = document.createElement('label');
      tokenField.className = 'field';
      const tokenLabel = document.createElement('span');
      tokenLabel.textContent = netlify.configured ? 'Cambiar token de Netlify' : 'Token de Netlify';
      const tokenInput = document.createElement('input');
      tokenInput.type = 'password';
      tokenInput.autocomplete = 'off';
      tokenInput.placeholder = netlify.configured
        ? 'Pega un token nuevo para reemplazarlo'
        : 'Pega tu personal access token';
      tokenField.append(tokenLabel, tokenInput);
      netlifyBox.append(tokenField);

      const siteField = document.createElement('label');
      siteField.className = 'field';
      const siteLabel = document.createElement('span');
      siteLabel.textContent = 'Sitio de Netlify (dominio o nombre)';
      const siteInput = document.createElement('input');
      siteInput.value = netlify.siteInput || DEFAULT_NETLIFY_SITE;
      siteInput.placeholder = DEFAULT_NETLIFY_SITE;
      siteField.append(siteLabel, siteInput);
      netlifyBox.append(siteField);

      const netlifyActions = document.createElement('div');
      netlifyActions.className = 'toolbar';
      const connect = document.createElement('button');
      connect.type = 'button';
      connect.textContent = 'Guardar token y vincular';
      connect.addEventListener('click', async () => {
        if (!confirm('¿Guardar y vincular este token de Netlify?')) return;
        connect.disabled = true;
        try {
          await ctx.api.netlifyConnect(tokenInput.value, siteInput.value);
          tokenInput.value = '';
          ctx.toast('Token guardado y sitio vinculado.');
          await ctx.refreshNetlifyStatus();
          await render();
        } catch (error) {
          ctx.toast(error.message);
        } finally {
          connect.disabled = false;
        }
      });
      netlifyActions.append(connect);

      if (netlify.configured) {
        const disconnect = document.createElement('button');
        disconnect.type = 'button';
        disconnect.textContent = 'Quitar token';
        disconnect.addEventListener('click', async () => {
          if (!confirm('¿Quitar el token de Netlify de este PC?')) return;
          try {
            await ctx.api.netlifyDisconnect();
            ctx.toast('Token eliminado.');
            await ctx.refreshNetlifyStatus();
            await render();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        netlifyActions.append(disconnect);
      }

      const tokenLink = document.createElement('a');
      tokenLink.href = 'https://app.netlify.com/user/applications#personal-access-tokens';
      tokenLink.target = '_blank';
      tokenLink.rel = 'noopener';
      tokenLink.textContent = 'Crear token en Netlify';
      netlifyActions.append(tokenLink);
      netlifyBox.append(netlifyActions);

      const netlifyHint = document.createElement('p');
      netlifyHint.className = 'hint';
      netlifyHint.textContent =
        'El token se guarda en tu PC, fuera del proyecto, y no se publica. El contador es una estimación del plan Free (≈20 deploys/mes); el ancho de banda también consume créditos.';
      netlifyBox.append(netlifyHint);

      if (netlify.configured) {
        const history = document.createElement('fieldset');
        history.className = 'field';
        const legend = document.createElement('legend');
        legend.textContent = 'Historial de subidas';
        const load = document.createElement('button');
        load.type = 'button';
        load.textContent = 'Cargar historial';
        const table = document.createElement('div');
        table.className = 'coverage';
        history.append(legend, load, table);

        load.addEventListener('click', async () => {
          load.disabled = true;
          try {
            const { deploys } = await ctx.api.netlifyDeploys();
            table.innerHTML = '';
            deploys.forEach((deploy) => {
              const row = document.createElement('div');
              row.className = 'coverage__row';
              const detail = document.createElement('span');
              detail.textContent = `${new Date(deploy.createdAt ?? Date.now()).toLocaleString()} · ${
                deploy.state
              } · ${deploy.context}`;
              row.append(detail);
              if (deploy.url) {
                const link = document.createElement('a');
                link.href = deploy.url;
                link.target = '_blank';
                link.rel = 'noopener';
                link.textContent = 'Ver';
                row.append(link);
              }
              if (deploy.state === 'ready') {
                const restore = document.createElement('button');
                restore.type = 'button';
                restore.textContent = 'Restaurar';
                restore.addEventListener('click', async () => {
                  if (
                    !confirm(
                      'Esto publicará una versión anterior y puede consumir crédito. ¿Continuar?'
                    )
                  ) {
                    return;
                  }
                  try {
                    await ctx.api.netlifyRestore(deploy.id);
                    ctx.toast('Deploy anterior publicado.');
                    await ctx.refreshNetlifyStatus();
                    await render();
                  } catch (error) {
                    ctx.toast(error.message);
                  }
                });
                row.append(restore);
              }
              table.append(row);
            });
            if (!deploys.length) table.textContent = 'No hay subidas recientes.';
          } catch (error) {
            ctx.toast(error.message);
          } finally {
            load.disabled = false;
          }
        });
        netlifyBox.append(history);
      }

      box.append(netlifyBox);

      const aiBox = block('Traducción automática (IA)');
      const aiState = document.createElement('p');
      aiState.className = 'hint';
      aiState.textContent = ai.configured
        ? 'Conectado a DeepL. La clave se guarda solo en tu PC.'
        : 'Sin clave. Pega una clave de DeepL para traducir desde los paneles.';
      aiBox.append(aiState);
      const aiField = document.createElement('label');
      aiField.className = 'field';
      const aiLabel = document.createElement('span');
      aiLabel.textContent = 'Clave de DeepL';
      const aiInput = document.createElement('input');
      aiInput.type = 'password';
      aiInput.autocomplete = 'off';
      aiInput.placeholder = ai.configured ? 'Pega otra clave para reemplazarla' : 'DeepL-Auth-Key';
      aiField.append(aiLabel, aiInput);
      aiBox.append(aiField);
      const aiActions = document.createElement('div');
      aiActions.className = 'toolbar';
      const aiConnect = document.createElement('button');
      aiConnect.type = 'button';
      aiConnect.textContent = 'Guardar clave';
      aiConnect.addEventListener('click', async () => {
        if (!confirm('¿Guardar esta clave de DeepL en tu PC?')) return;
        try {
          await ctx.api.aiConnect(aiInput.value);
          aiInput.value = '';
          ctx.toast('Clave de DeepL guardada.');
          await render();
        } catch (error) {
          ctx.toast(error.message);
        }
      });
      aiActions.append(aiConnect);
      if (ai.configured) {
        const aiDisconnect = document.createElement('button');
        aiDisconnect.type = 'button';
        aiDisconnect.textContent = 'Quitar clave';
        aiDisconnect.addEventListener('click', async () => {
          try {
            await ctx.api.aiDisconnect();
            ctx.toast('Clave de DeepL eliminada.');
            await render();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        aiActions.append(aiDisconnect);
      }
      const aiLink = document.createElement('a');
      aiLink.href = 'https://www.deepl.com/pro-api';
      aiLink.target = '_blank';
      aiLink.rel = 'noopener';
      aiLink.textContent = 'Crear clave en DeepL';
      aiActions.append(aiLink);
      aiBox.append(aiActions);
      const aiHint = document.createElement('p');
      aiHint.className = 'warn';
      aiHint.textContent =
        'Cada traducción llama a DeepL y puede tener coste. El estudio siempre pide confirmación antes de traducir.';
      aiBox.append(aiHint);
      box.append(aiBox);

      const floatBox = block('Carrusel flotante de fotos');
      const floatHint = document.createElement('p');
      floatHint.className = 'hint';
      floatHint.textContent =
        'Una muestra aleatoria de la biblioteca desfila hacia la derecha bajo la galería de Trabajo.';
      floatBox.append(floatHint);

      const storedFloat = ctx.store.get().site.floatCarousel ?? {};
      const floatCfg = floatConfig({ floatCarousel: storedFloat });
      const setFloat = (patch) => {
        ctx.store.update('site', (site) => {
          site.floatCarousel = { ...(site.floatCarousel ?? {}), ...patch };
        });
      };

      const enabledLabel = document.createElement('label');
      enabledLabel.className = 'field';
      const enabledCheck = document.createElement('input');
      enabledCheck.type = 'checkbox';
      enabledCheck.checked = floatCfg.enabled;
      enabledCheck.addEventListener('change', () =>
        setFloat({ enabled: enabledCheck.checked })
      );
      enabledLabel.append(enabledCheck, document.createTextNode(' Activado'));
      floatBox.append(enabledLabel);

      const numberField = (labelText, key, min, max) => {
        const label = document.createElement('label');
        label.className = 'field';
        const span = document.createElement('span');
        span.textContent = labelText;
        const input = document.createElement('input');
        input.type = 'number';
        input.min = String(min);
        input.max = String(max);
        input.value = String(floatCfg[key]);
        input.addEventListener('change', () => {
          const parsed = Number(input.value);
          if (!Number.isFinite(parsed)) return;
          const value = Math.min(max, Math.max(min, Math.round(parsed)));
          input.value = String(value);
          setFloat({ [key]: value });
        });
        label.append(span, input);
        floatBox.append(label);
      };
      numberField('Velocidad (s por vuelta)', 'speed', 10, 180);
      numberField('Fotos visibles', 'count', 4, 30);
      numberField('Tamaño de los cuadros (px)', 'size', 64, 160);

      const sourceLabel = document.createElement('label');
      sourceLabel.className = 'field';
      const sourceSpan = document.createElement('span');
      sourceSpan.textContent = 'Origen de las fotos';
      const sourceSelect = document.createElement('select');
      [
        ['library', 'Toda la biblioteca'],
        ['works', 'Solo la galería'],
      ].forEach(([value, text]) => {
        const option = document.createElement('option');
        option.value = value;
        option.textContent = text;
        sourceSelect.append(option);
      });
      sourceSelect.value = floatCfg.source;
      sourceSelect.addEventListener('change', () =>
        setFloat({ source: sourceSelect.value })
      );
      sourceLabel.append(sourceSpan, sourceSelect);
      floatBox.append(sourceLabel);

      const pickRow = document.createElement('div');
      pickRow.className = 'toolbar';
      const pickBtn = document.createElement('button');
      pickBtn.type = 'button';
      pickBtn.textContent = 'Elegir fotos concretas';
      pickBtn.addEventListener('click', () => {
        openPicker({
          ctx,
          mode: 'images',
          multiple: true,
          title: 'Fotos del carrusel flotante',
          onSelect: (images) => {
            setFloat({ slugs: images.map((image) => image.slug) });
            render();
            ctx.toast(`${images.length} foto(s) elegida(s) para el carrusel.`);
          },
        });
      });
      const clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.textContent = 'Usar todas';
      clearBtn.addEventListener('click', () => {
        setFloat({ slugs: [] });
        render();
        ctx.toast('El carrusel vuelve a usar todas las fotos del origen elegido.');
      });
      pickRow.append(pickBtn, clearBtn);
      floatBox.append(pickRow);

      if (floatCfg.slugs.length) {
        const chosen = document.createElement('p');
        chosen.className = 'hint';
        chosen.textContent = `${floatCfg.slugs.length} foto(s) concreta(s): ${floatCfg.slugs.join(', ')}`;
        floatBox.append(chosen);
      }
      box.append(floatBox);

      const diag = block('Diagnóstico');
      const diagText = document.createElement('p');
      diagText.className = diagnostics.ffmpeg && diagnostics.ffprobe ? 'hint' : 'warn';
      diagText.textContent = `Node ${diagnostics.node} · ${diagnostics.platform}/${diagnostics.arch} · ffmpeg ${
        diagnostics.ffmpeg ? 'OK' : 'falta'
      } · ffprobe ${diagnostics.ffprobe ? 'OK' : 'falta'}`;
      diag.append(diagText);
      if (!diagnostics.ffmpeg || !diagnostics.ffprobe) {
        const missing = document.createElement('p');
        missing.className = 'warn';
        missing.textContent =
          'Faltan los binarios en tools/ y tampoco están en el PATH. Sin ffmpeg/ffprobe no se pueden subir imágenes, reels ni retrato; los textos, el contacto, los CV y el ZIP siguen funcionando.';
        diag.append(missing);
      }
      box.append(diag);

      const coverage = block('Cobertura de traducciones');
      const bar = (translated, total) => {
        const percent = Math.round((100 * translated) / (total || 1));
        return `<span class="coverage__bar"><span style="width:${percent}%"></span></span>`;
      };
      const table = document.createElement('table');
      table.className = 'coverage';
      table.innerHTML = `<thead><tr><th>Sección</th><th>ES</th><th>EN</th><th>PT</th></tr></thead><tbody>${sectionCoverage(
        ctx.store.get().i18n
      )
        .map(
          (row) =>
            `<tr data-section="${row.section}"><td>${row.section}</td><td>${row.es.total}</td><td>${row.en.translated}/${row.en.total}${row.en.pending ? ` · ${row.en.pending} pend.` : ''}${bar(row.en.translated, row.en.total)}</td><td>${row.pt.translated}/${row.pt.total}${row.pt.pending ? ` · ${row.pt.pending} pend.` : ''}${bar(row.pt.translated, row.pt.total)}</td></tr>`
        )
        .join('')}</tbody>`;
      table.querySelectorAll('tr[data-section]').forEach((row) => {
        row.addEventListener('click', () => {
          const panel = PANEL_BY_SECTION[row.dataset.section];
          if (panel) ctx.openPanel(panel);
        });
      });
      coverage.append(table);
      box.append(coverage);

      const backupBox = block('Copias');
      if (unsaved) {
        const warn = document.createElement('p');
        warn.className = 'warn';
        warn.textContent = 'Guarda o descarta los cambios antes de restaurar una copia.';
        backupBox.append(warn);
      }
      (backups.items ?? []).forEach((backup) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const label = document.createElement('span');
        label.textContent = `${backup.createdAt} · ${backup.files.length} archivo(s)`;
        const compare = document.createElement('button');
        compare.type = 'button';
        compare.textContent = 'Comparar';
        compare.addEventListener('click', async () => {
          try {
            const result = await ctx.api.compareBackup(backup.id);
            const dialog = document.createElement('dialog');
            dialog.innerHTML = `<h3>Copia ${backup.id}</h3><div id="compare-body"></div><menu><button value="cancel">Cerrar</button></menu>`;
            document.body.append(dialog);
            const body = dialog.querySelector('#compare-body');
            result.files.forEach((file) => {
              const row = document.createElement('p');
              row.className = `compare-file is-${file.status}`;
              row.textContent = `${file.path} · ${file.status} · copia ${file.backupSize} B / actual ${file.currentSize} B`;
              body.append(row);
            });
            if (!result.files.length) body.textContent = 'Sin archivos.';
            dialog.querySelector('button[value=cancel]').addEventListener('click', () => dialog.close());
            dialog.addEventListener('close', () => dialog.remove());
            dialog.showModal();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        const restore = document.createElement('button');
        restore.type = 'button';
        restore.textContent = 'Restaurar';
        restore.disabled = unsaved;
        restore.addEventListener('click', async () => {
          if (!confirm('¿Restaurar esta copia? Se recargará el estudio.')) return;
          try {
            await ctx.api.restoreBackup(backup.id);
            location.reload();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        row.append(label, compare, restore);
        backupBox.append(row);
      });
      if (!(backups.items ?? []).length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.textContent = 'Todavía no hay copias. Se crean al guardar.';
        backupBox.append(empty);
      }
      box.append(backupBox);

      const trashBox = block('Papelera');
      (trash.items ?? []).forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const label = document.createElement('span');
        label.textContent = `${entry.createdAt} · ${entry.items.length} archivo(s)`;
        const restore = document.createElement('button');
        restore.type = 'button';
        restore.textContent = 'Restaurar';
        restore.disabled = unsaved;
        restore.addEventListener('click', async () => {
          if (!confirm('¿Restaurar este elemento de la papelera?')) return;
          try {
            await ctx.api.restoreTrash(entry.id);
            location.reload();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        row.append(label, restore);
        trashBox.append(row);
      });
      if (!(trash.items ?? []).length) {
        const empty = document.createElement('p');
        empty.className = 'hint';
        empty.textContent = 'La papelera está vacía.';
        trashBox.append(empty);
      }
      const emptyButton = document.createElement('button');
      emptyButton.type = 'button';
      emptyButton.textContent = 'Vaciar papelera';
      emptyButton.disabled = unsaved || !(trash.items ?? []).length;
      emptyButton.addEventListener('click', async () => {
        const answer = prompt('Escribe VACIAR para confirmar:');
        if (answer !== 'VACIAR') return;
        try {
          await ctx.api.emptyTrash();
          await render();
          ctx.toast('Papelera vaciada.');
        } catch (error) {
          ctx.toast(error.message);
        }
      });
      trashBox.append(emptyButton);
      box.append(trashBox);

      const maintenance = block('Mantenimiento');
      const actions = document.createElement('div');
      actions.className = 'toolbar';
      const refresh = document.createElement('button');
      refresh.type = 'button';
      refresh.textContent = 'Regenerar biblioteca';
      refresh.addEventListener('click', async () => {
        refresh.disabled = true;
        try {
          const result = await ctx.api.refreshLibrary();
          ctx.toast(`Biblioteca: ${result.images} imágenes, ${result.encoded} variantes nuevas.`);
        } catch (error) {
          ctx.toast(error.message);
        } finally {
          refresh.disabled = false;
        }
      });
      const clean = document.createElement('button');
      clean.type = 'button';
      clean.textContent = 'Limpiar medios huérfanos';
      clean.disabled = unsaved || !diagnostics.ffmpeg;
      clean.addEventListener('click', async () => {
        if (!confirm('¿Mover a la papelera los medios que ya no usa ningún JSON?')) return;
        try {
          const result = await ctx.api.cleanMedia();
          ctx.toast(result.moved.length ? `${result.moved.length} medio(s) a la papelera.` : 'No hay medios huérfanos.');
          await render();
        } catch (error) {
          ctx.toast(error.message);
        }
      });
      const folder = document.createElement('button');
      folder.type = 'button';
      folder.textContent = 'Abrir carpeta del proyecto';
      folder.addEventListener('click', () => ctx.api.revealProject());
      const drop = document.createElement('a');
      drop.href = 'https://app.netlify.com/drop';
      drop.target = '_blank';
      drop.rel = 'noopener';
      drop.textContent = 'Abrir Netlify Drop';
      actions.append(refresh, clean, folder, drop);
      maintenance.append(actions);
      if (unsaved) {
        const warn = document.createElement('p');
        warn.className = 'warn';
        warn.textContent = 'Guarda antes de limpiar medios para que las referencias en disco estén al día.';
        maintenance.append(warn);
      }
      box.append(maintenance);
    }

    await render();
  },
};
