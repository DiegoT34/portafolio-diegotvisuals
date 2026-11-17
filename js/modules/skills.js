import { tools, aiTools, softSkills } from '../data/skills.js';
import { bindAll, bindAttr, t } from '../i18n/index.js';
import { prefersReducedMotion } from './scroll.js';

const LEVEL_KEY = { 1: 'basic', 2: 'intermediate', 3: 'advanced' };
const levelKey = (rank) => LEVEL_KEY[rank] ?? 'basic';

const segments = () =>
  [1, 2, 3].map(() => '<span></span>').join('');

export function initSkills() {
  const grid = document.getElementById('tools-grid');
  const aiList = document.getElementById('ai-tools-list');
  const soft = document.getElementById('soft-skills');

  if (grid) {
    grid.innerHTML = tools
      .map((tool) => {
        const level = levelKey(tool.rank);
        const levelLabel = t(`skills.levels.${level}`);

        return `
          <article class="tool" data-tool-id="${tool.id}">
            <div class="tool__head">
              <h3 class="tool__name">${tool.name}</h3>
              <span class="tool__state" data-i18n="skills.levels.${level}">${levelLabel}</span>
            </div>
            <p class="tool__area" data-i18n="skills.tools.${tool.areaKey}.area">${t(`skills.tools.${tool.areaKey}.area`)}</p>
            <div class="tool__meter" data-rank="${tool.rank}" data-level="${level}" role="img" aria-label="${t('skills.meterAria', { level: levelLabel })}">
              ${segments()}
            </div>
          </article>
        `;
      })
      .join('');

    bindAll(grid);
  }

  if (aiList) {
    aiList.innerHTML = aiTools
      .map((tool) => {
        const level = levelKey(tool.rank);
        const levelLabel = t(`skills.levels.${level}`);
        const name = tool.nameKey
          ? `<span class="ai-tool__name" data-i18n="skills.ai.${tool.nameKey}.name">${t(`skills.ai.${tool.nameKey}.name`)}</span>`
          : `<span class="ai-tool__name">${tool.name}</span>`;

        return `
          <li class="ai-tool" data-tool-id="${tool.id}">
            ${name}
            <span class="ai-tool__state" data-i18n="skills.levels.${level}">${levelLabel}</span>
            <span class="ai-tool__meter" data-rank="${tool.rank}" data-level="${level}" role="img" aria-label="${t('skills.meterAria', { level: levelLabel })}">
              ${segments()}
            </span>
          </li>
        `;
      })
      .join('');

    bindAll(aiList);
  }

  if (soft) {
    soft.innerHTML = softSkills
      .map(
        (skillKey, index) => `
          <li class="soft__item" data-skill-id="${skillKey}">
            <span class="soft__num">${String(index + 1).padStart(2, '0')}</span>
            <span class="soft__name" data-i18n="skills.soft.${skillKey}">${t(`skills.soft.${skillKey}`)}</span>
          </li>
        `
      )
      .join('');

    bindAll(soft);
  }

  document
    .querySelectorAll('.tool__meter, .ai-tool__meter')
    .forEach((meter) => {
      const level = meter.dataset.level;
      bindAttr(meter, 'aria-label', 'skills.meterAria', () => ({
        level: t(`skills.levels.${level}`),
      }));
    });

  const meters = [...document.querySelectorAll('.tool__meter, .ai-tool__meter')];

  const fill = (meter) => {
    const rank = Number(meter.dataset.rank);
    [...meter.children].forEach((segment, index) => {
      if (index < rank) segment.classList.add('is-on');
    });
  };

  if (prefersReducedMotion) {
    meters.forEach(fill);
    return;
  }

  const observer = new IntersectionObserver(
    (entries, obs) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const meter = entry.target;
        const rank = Number(meter.dataset.rank);

        [...meter.children].forEach((segment, index) => {
          if (index < rank) {
            setTimeout(() => segment.classList.add('is-on'), 120 + index * 180);
          }
        });

        obs.unobserve(meter);
      });
    },
    { threshold: 0.35 }
  );

  meters.forEach((meter) => observer.observe(meter));
}
