/**
 * WHAT THE TWO GUIDES TAKE FROM THE APP (2026-12-27; `templates/cogita/tablice-AI.md`, `templates/sermons/kazanie-AI.md`): the forms with their
 * places, the kinds of a connection, what a passage may do. Filled in by `scripts/import-formats.mjs`, for MCP and for the button in the app.
 */

import { SPOKEN_KINDS } from '../../library/libraryKinds';
import { BUILT_IN_TEMPLATES, RELATION } from '../../pages/motion/scene/scheme/templates';

const places = (f: (typeof BUILT_IN_TEMPLATES)[number]): string => (f.axes === true ? '`<row>/<column>`' : f.places.map((p) => `\`${p.of === undefined ? p.name : `${p.name}/<${p.of}>`}\`${p.max === undefined ? '' : ` (at most ${p.max})`}`).join(', '));

export const templateTable = (): string => ['| `form` | Says | Places | Small, in a parent | On a phone |', '|---|---|---|---|---|', ...BUILT_IN_TEMPLATES.map((f) => `| \`${f.template}\` | ${f.says} | ${places(f)} | ${f.small} | ${f.narrow} |`)].join('\n'); // i18n-ignore
export const relationTable = (): string => {
  const families = new Map<string, string[]>();
  for (const r of RELATION.values()) families.set(r.family, [...(families.get(r.family) ?? []), `\`${r.kind}\` (${r.sign})`]);
  return ['| Family | `kind` (sign) |', '|---|---|', ...[...families].map(([f, all]) => `| ${f} | ${all.join(' · ')} |`)].join('\n'); // i18n-ignore
};
export const filledGuide = (text: string): string => text
  .replace('<!--board-templates-->', templateTable()).replace('<!--board-relations-->', relationTable()).replace('<!--spoken-kinds-->', `${SPOKEN_KINDS.map((k) => `\`${k.value}\``).join(', ')}; several at once are normal`);
