/** What a board is in a file: the section of the course format beside every import (guide for an AI: `templates/cogita/tablice-AI.md`). */

import { t } from '../../core/i18n';
import { BUILT_IN_TEMPLATES, RELATION } from '../../pages/motion/scene/scheme/templates';

/** "poles (left, middle, right …)" — every form with its places, from the app's own data. */
export const formLines = (): string[] => BUILT_IN_TEMPLATES.map((f) => `${f.template} (${f.axes === true ? '<row>/<column>' : f.places.map((p) => (p.of === undefined ? p.name : `${p.name}/<${p.of}>`)).join(', ')})`);

export const boardsDescription = (): string => [
  t('cogitaBoards.format.s01'), t('cogitaBoards.format.s02'), t('cogitaBoards.format.s03'), t('cogitaBoards.format.s04', { kinds: [...RELATION.keys()].join(', ') }),
  t('cogitaBoards.format.s05', { forms: formLines().join('; ') }), t('cogitaBoards.format.s06'), t('cogitaBoards.format.s07')
].join('\n');
