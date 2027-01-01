/** FORMS — how an AI writes an arrangement: the format of the Scriptorium with only the fields of an arrangement, told beside its import. */
import { t } from '../../core/i18n';
import { kindOf, type LibKind } from '../libraryKinds';
import { kindsDoc, SCRIPTORIUM_FORMAT } from '../libraryJson';

const VERSION = 1;
/** All of it is made up. `@rzeka-pl` stands for a text that is already in a library. */
export const FORM_EXAMPLE = {
  format: SCRIPTORIUM_FORMAT, version: VERSION,
  entries: [
    { kind: 'project', key: 'wieczor-nad-rzeka', data: { projectType: 'form', formOrder: 'fixed', title: 'Wieczór nad rzeką', status: 'writing' } }, // i18n-ignore
    { kind: 'node', key: 'wieczor-1', data: { project: '@wieczor-nad-rzeka', order: 1, block: 'heading', title: 'Na początek' } }, // i18n-ignore
    { kind: 'node', key: 'wieczor-2', data: { project: '@wieczor-nad-rzeka', order: 2, block: 'rubric', line: 'Wszyscy wstają.' } }, // i18n-ignore
    { kind: 'node', key: 'wieczor-3', data: { project: '@wieczor-nad-rzeka', order: 3, block: 'passage', number: '1', from: { in: 'wording', entry: '@rzeka-pl' } } },
    { kind: 'node', key: 'wieczor-4', data: { project: '@wieczor-nad-rzeka', order: 4, block: 'words', line: 'Teraz chwila ciszy.' } } // i18n-ignore
  ]
};
const only = (kind: string, keys: readonly string[], example: number): LibKind => {
  const def = kindOf(kind)!, { key, data } = FORM_EXAMPLE.entries[example]! as { key: string; data: Record<string, unknown> };
  return { ...def, more: [], example: { key, data }, fields: keys.map((k) => { const f = def.fields.find((x) => x.key === k)!; return { key: f.key, label: f.label, type: f.type, says: f.says }; }) };
};
export const formsDescription = (): string => `${t('arrangements.guide.head', { format: SCRIPTORIUM_FORMAT, version: VERSION })}

${kindsDoc([only('project', ['projectType', 'formOrder', 'title', 'description'], 0), only('node', ['project', 'order', 'number', 'title', 'block', 'from', 'division', 'line', 'day'], 3)])}

${t('arrangements.guide.rules')}

${t('arrangements.guide.example')}
${JSON.stringify(FORM_EXAMPLE, null, 2)}
`;
