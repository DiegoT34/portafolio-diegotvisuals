import {
  addTool,
  removeTool,
  addAiTool,
  removeAiTool,
  addSoftSkill,
  removeSoftSkill,
  addArea,
  removeArea,
  slugifyClient,
  uniqueSlugClient,
} from '../ops.js';
import { textField } from '../fields.js';

const LANGS = ['es', 'en', 'pt'];
const LEVELS = ['basic', 'intermediate', 'advanced'];

export default {
  label: 'Skills',
  keys: ['skills', 'i18n'],
  mount(root, ctx) {
    const state = () => ctx.store.get();
    let lang = ctx.ui.lang('skills', 'es');

    root.innerHTML = `
      <h2>Skills</h2>
      <div class="tabs" id="lang"></div>
      <h3>Herramientas</h3>
      <div id="tools"></div>
      <div class="toolbar"><button id="add-tool" type="button">Añadir herramienta</button></div>
      <h3>Herramientas de IA</h3>
      <div id="ai"></div>
      <div class="toolbar"><button id="add-ai" type="button">Añadir herramienta de IA</button></div>
      <h3>Soft skills</h3>
      <div id="soft"></div>
      <div class="toolbar"><button id="add-soft" type="button">Añadir soft skill</button></div>
      <h3>Áreas</h3>
      <div id="areas"></div>
      <div class="toolbar"><button id="add-area" type="button">Añadir área</button></div>
      <h3>Niveles</h3>
      <div id="levels"></div>
    `;

    const langBox = root.querySelector('#lang');
    const toolsBox = root.querySelector('#tools');
    const aiBox = root.querySelector('#ai');
    const softBox = root.querySelector('#soft');
    const areasBox = root.querySelector('#areas');
    const levelsBox = root.querySelector('#levels');

    function drawLang() {
      langBox.innerHTML = '';
      LANGS.forEach((code) => {
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = code.toUpperCase();
        button.className = code === lang ? 'is-active' : '';
        button.addEventListener('click', () => {
          lang = code;
          ctx.ui.setLang('skills', code);
          render();
        });
        langBox.append(button);
      });
    }

    function renderTools() {
      toolsBox.innerHTML = '';
      const areas = Object.keys(state().i18n.es.skills.tools ?? {});
      state().skills.tools.forEach((tool, index) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const name = document.createElement('input');
        name.value = tool.name;
        name.addEventListener('change', () => {
          ctx.store.update('skills', (skills) => {
            skills.tools[index].name = name.value;
          });
        });
        const rank = document.createElement('select');
        rank.innerHTML = `<option value="1">Básico</option><option value="2">Intermedio</option><option value="3">Avanzado</option>`;
        rank.value = String(tool.rank);
        rank.addEventListener('change', () => {
          ctx.store.update('skills', (skills) => {
            skills.tools[index].rank = Number(rank.value);
          });
        });
        const area = document.createElement('select');
        area.innerHTML = areas
          .map(
            (key) =>
              `<option value="${key}" ${key === tool.areaKey ? 'selected' : ''}>${key}</option>`
          )
          .join('');
        area.addEventListener('change', () => {
          ctx.store.update('skills', (skills) => {
            skills.tools[index].areaKey = area.value;
          });
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', () => {
          ctx.store.updateMany(['skills'], (next) => removeTool(next, tool.id));
          render();
        });
        row.append(name, rank, area, remove);
        toolsBox.append(row);
      });
    }

    function renderAi() {
      aiBox.innerHTML = '';
      state().skills.aiTools.forEach((tool, index) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const name = document.createElement('input');
        name.value = tool.name;
        name.addEventListener('change', () => {
          ctx.store.update('skills', (skills) => {
            skills.aiTools[index].name = name.value;
          });
        });
        const rank = document.createElement('select');
        rank.innerHTML = `<option value="1">Básico</option><option value="2">Intermedio</option><option value="3">Avanzado</option>`;
        rank.value = String(tool.rank);
        rank.addEventListener('change', () => {
          ctx.store.update('skills', (skills) => {
            skills.aiTools[index].rank = Number(rank.value);
          });
        });
        row.append(name, rank);
        if (tool.nameKey) {
          const label = textField({
            label: `Nombre traducido (${lang.toUpperCase()})`,
            value: state().i18n[lang].skills.ai[tool.nameKey] ?? '',
            path: `skills.ai.${tool.nameKey}.name`,
            onLive: ctx.previewText,
            onChange: (value) =>
              ctx.store.update('i18n', (i18n) => {
                i18n[lang].skills.ai[tool.nameKey] = value;
              }),
          });
          row.append(label);
        } else {
          const translate = document.createElement('button');
          translate.type = 'button';
          translate.textContent = 'Añadir traducción';
          translate.addEventListener('click', () => {
            const value = prompt('Nombre traducido en español:');
            if (!value) return;
            const nameKey = uniqueSlugClient(
              slugifyClient(value) || tool.id,
              new Set(Object.keys(state().i18n.es.skills.ai ?? {}))
            );
            ctx.store.updateMany(['skills', 'i18n'], (next) => {
              const target = next.skills.aiTools.find((entry) => entry.id === tool.id);
              target.nameKey = nameKey;
              LANGS.forEach((code) => {
                next.i18n[code].skills.ai[nameKey] = value;
              });
            });
            render();
          });
          row.append(translate);
        }
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', () => {
          ctx.store.updateMany(['skills', 'i18n'], (next) => removeAiTool(next, tool.id));
          render();
        });
        row.append(remove);
        aiBox.append(row);
      });
    }

    function renderSoft() {
      softBox.innerHTML = '';
      state().skills.softSkills.forEach((key) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const title = document.createElement('strong');
        title.textContent = key;
        row.append(title);
        LANGS.forEach((code) => {
          row.append(
            textField({
              label: code.toUpperCase(),
              value: state().i18n[code].skills.soft[key] ?? '',
              path: `skills.soft.${key}`,
              onLive: ctx.previewText,
              onChange: (value) =>
                ctx.store.update('i18n', (i18n) => {
                  i18n[code].skills.soft[key] = value;
                }),
            })
          );
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', () => {
          ctx.store.updateMany(['skills', 'i18n'], (next) => removeSoftSkill(next, key));
          render();
        });
        row.append(remove);
        softBox.append(row);
      });
    }

    function renderAreas() {
      areasBox.innerHTML = '';
      const areas = state().i18n.es.skills.tools ?? {};
      Object.keys(areas).forEach((key) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const title = document.createElement('strong');
        title.textContent = key;
        row.append(title);
        LANGS.forEach((code) => {
          row.append(
            textField({
              label: code.toUpperCase(),
              value: state().i18n[code].skills.tools[key]?.area ?? '',
              path: `skills.tools.${key}.area`,
              onLive: ctx.previewText,
              onChange: (value) =>
                ctx.store.update('i18n', (i18n) => {
                  i18n[code].skills.tools[key].area = value;
                }),
            })
          );
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.textContent = 'Eliminar';
        remove.addEventListener('click', () => {
          try {
            ctx.store.updateMany(['i18n'], (next) => removeArea(next, key));
            render();
          } catch (error) {
            ctx.toast(error.message);
          }
        });
        row.append(remove);
        areasBox.append(row);
      });
    }

    function renderLevels() {
      levelsBox.innerHTML = '';
      LANGS.forEach((code) => {
        const row = document.createElement('div');
        row.className = 'skill-row';
        const title = document.createElement('strong');
        title.textContent = code.toUpperCase();
        row.append(title);
        LEVELS.forEach((level) => {
          row.append(
            textField({
              label: level,
              value: state().i18n[code].skills.levels?.[level] ?? '',
              path: `skills.levels.${level}`,
              onLive: ctx.previewText,
              onChange: (value) =>
                ctx.store.update('i18n', (i18n) => {
                  i18n[code].skills.levels[level] = value;
                }),
            })
          );
        });
        levelsBox.append(row);
      });
    }

    function render() {
      drawLang();
      renderTools();
      renderAi();
      renderSoft();
      renderAreas();
      renderLevels();
    }

    root.querySelector('#add-tool').addEventListener('click', () => {
      const name = prompt('Nombre de la herramienta:');
      if (!name) return;
      const areaKey = prompt(
        'Área (clave existente):',
        Object.keys(state().i18n.es.skills.tools ?? {})[0] ?? ''
      );
      if (!areaKey || !state().i18n.es.skills.tools[areaKey]) {
        return ctx.toast('Área no válida.');
      }
      const rank = Number(prompt('Nivel 1-3:', '2') || '2');
      const id = uniqueSlugClient(
        slugifyClient(name) || 'tool',
        new Set(state().skills.tools.map((tool) => tool.id))
      );
      ctx.store.updateMany(['skills'], (next) =>
        addTool(next, { id, name, rank: [1, 2, 3].includes(rank) ? rank : 2, areaKey })
      );
      render();
    });

    root.querySelector('#add-ai').addEventListener('click', () => {
      const name = prompt('Nombre de la herramienta de IA:');
      if (!name) return;
      const rank = Number(prompt('Nivel 1-3:', '2') || '2');
      const id = uniqueSlugClient(
        slugifyClient(name) || 'ia',
        new Set(state().skills.aiTools.map((tool) => tool.id))
      );
      ctx.store.updateMany(['skills'], (next) =>
        addAiTool(next, { id, name, rank: [1, 2, 3].includes(rank) ? rank : 2 })
      );
      render();
    });

    root.querySelector('#add-soft').addEventListener('click', () => {
      const label = prompt('Soft skill en español:');
      if (!label) return;
      const key = uniqueSlugClient(
        slugifyClient(label) || 'soft',
        new Set(state().skills.softSkills)
      );
      ctx.store.updateMany(['skills', 'i18n'], (next) =>
        addSoftSkill(next, { key, labels: { es: label, en: label, pt: label } })
      );
      render();
    });

    root.querySelector('#add-area').addEventListener('click', () => {
      const label = prompt('Área en español:');
      if (!label) return;
      const key = uniqueSlugClient(
        slugifyClient(label) || 'area',
        new Set(Object.keys(state().i18n.es.skills.tools ?? {}))
      );
      ctx.store.updateMany(['i18n'], (next) =>
        addArea(next, { key, labels: { es: label, en: label, pt: label } })
      );
      render();
    });

    render();
  },
};
