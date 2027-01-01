/** VERSIONS — how an AI writes texts and their versions: the format of the Library with these two kinds, told beside the import on the page of a text. */
import { t } from '../../core/i18n';
import { kindsDoc, LIBRARY_FORMAT, LIBRARY_VERSION } from '../libraryJson';
import { VERSION_KINDS } from './kinds';

/** A whole document: a text, two versions of it, one divided for two choirs, and an own translation. All of it is made up. */
export const VERSIONS_EXAMPLE = {
  format: LIBRARY_FORMAT, version: LIBRARY_VERSION,
  entries: [
    { kind: 'textwork', key: 'piesn-o-rzece', data: { title: 'Pieśń o rzece', names: ['Rzeko cicha'] } }, // i18n-ignore
    { kind: 'wording', key: 'rzeka-la', data: { of: ['@piesn-o-rzece'], lang: 'la', text: 'Flumen quietum, flumen clarum, porta nos domum.' } }, // i18n-ignore
    {
      kind: 'wording', key: 'rzeka-pl',
      data: {
        of: ['@piesn-o-rzece'], lang: 'pl', text: 'Rzeko cicha, rzeko jasna, nieś nas do domu.', translates: '@rzeka-la', own: 'yes', ai: 'yes', // i18n-ignore
        divisions: [{ id: 'chory', title: 'Na dwa chóry', units: [{ text: 'Rzeko cicha, rzeko jasna,', end: 'mediant', role: 'choir1' }, { text: 'nieś nas do domu.', end: 'verse', role: 'choir2' }] }] // i18n-ignore
      }
    }
  ]
};
export const versionsDescription = (): string => `${t('versions.guide.head', { format: LIBRARY_FORMAT, version: LIBRARY_VERSION })}

${kindsDoc(VERSION_KINDS)}

${t('versions.guide.rules')}

${t('versions.guide.example')}
${JSON.stringify(VERSIONS_EXAMPLE, null, 2)}
`;
