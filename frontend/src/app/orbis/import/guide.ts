/**
 * ORBIS IMPORT — WHAT THE GUIDE FOR AUTHORS TAKES FROM THE APP (`templates/cogita/orbis-AI.md`): the small world of `example.ts` and every
 * error and warning with the words the import says. Filled in by `scripts/import-formats.mjs`. The guide is English like the others.
 */

import { tFor } from '../../core/i18n';
import { pretty } from '../../core/jsonTree';
import { exampleAddition, exampleFilters, exampleRegion, exampleStory, exampleTower, exampleWorld } from './example';
import { ERRORS, INFOS, WARNINGS } from './findings';

const block = (doc: unknown): string => `\`\`\`json\n${pretty(doc)}\n\`\`\``;
const told = (): string => { const t = tFor('en'); return INFOS.map((code) => `- ${t(`orbisImport.info.${code}`)}`).join('\n'); };
const listed = (codes: readonly string[]): string => {
  const t = tFor('en');
  return codes.map((code) => `- \`${code}\`: ${t(`orbisImport.finding.${code}.says`)} ${t(`orbisImport.finding.${code}.do`)}`).join('\n');
};

export const orbisGuide = (text: string): string => text
  .replace('<!--orbis-world-->', () => block(exampleWorld())).replace('<!--orbis-region-->', () => block(exampleRegion())).replace('<!--orbis-tower-->', () => block(exampleTower()))
  .replace('<!--orbis-filters-->', () => block(exampleFilters())).replace('<!--orbis-story-->', () => block(exampleStory())).replace('<!--orbis-infos-->', told)
  .replace('<!--orbis-addition-->', () => block(exampleAddition())).replace('<!--orbis-errors-->', () => listed(ERRORS)).replace('<!--orbis-warnings-->', () => listed(WARNINGS));
