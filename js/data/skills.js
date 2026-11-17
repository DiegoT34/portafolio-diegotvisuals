/**
 * Herramientas y habilidades. La fuente de verdad es `content/skills.json`.
 * Edita el contenido con `npm run studio`.
 */
import skillsData from '../../content/skills.json' with { type: 'json' };

export const tools = skillsData.tools;
export const aiTools = skillsData.aiTools;
export const softSkills = skillsData.softSkills;
