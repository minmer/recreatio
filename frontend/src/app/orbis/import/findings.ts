/**
 * ORBIS IMPORT — WHAT CAN BE WRONG, as codes with values; the words are in `locales/<lang>/orbisImport.json`: for each code what is wrong
 * (`says`) and what to do (`do`). The guide for authors lists them from there.
 */

import { t as say, type T } from '../../core/i18n';
import { isObject } from '../../core/jsonKit';

export const ERRORS = [
  /* the document as a whole */
  'empty', 'notJson', 'notObject', 'noFormat', 'earlierFormat', 'unknownFormat', 'newerVersion', 'otherPart', 'otherWorld', 'belongsToBase', 'baseMissing', 'notReadable',
  /* its shape */
  'wrongType', 'missing', 'badName', 'computed', 'askElsewhere', 'twice', 'bothWays', 'renameTaken', 'handleTaken',
  /* what it names */
  'missingRegion', 'missingTower', 'missingGroup', 'unknownHandle', 'noShelf', 'groupTwice',
  /* the base */
  'baseFixed', 'baseItem', 'baseRemove', 'baseRegion',
  /* read by everybody, and leading to something that is not (D70) */
  'hiddenShelf', 'hiddenBase', 'hiddenReference',
  /* the rules of a tower */
  'noEntrance', 'entranceEmpty', 'noGroup', 'noGroups', 'share', 'loss', 'coverOwn', 'question', 'mistake', 'mistakeStale', 'mistakeTwice', 'lossNotDirect',
  /* a slide that is told */
  'saysAndText', 'saysThing', 'saysNoPicture', 'twoPictures', 'pictureGone', 'pictureBoard',
  /* the whole stack */
  'needCircle', 'coverCircle', 'regionCircle', 'noOwnQuestion', 'strayQuestion', 'stillUsed', 'removeElsewhere', 'stackProblem',
  /* filters */
  'missingQuestion', 'filterBothWays', 'filterStepTwice', 'filterNothing', 'ownTooMany',
  /* stories and what belongs to them */
  'storyStep', 'storyResult', 'storyEndless', 'storyAsks', 'storyNoTower', 'mediaMissing', 'mediaKind', 'mediaTooBig', 'syncFile'
] as const;
export const WARNINGS = [
  'unknownField', 'noCollection', 'repaired', 'wasMissing', 'nothingToRemove', 'regionWithAll', 'usedAbove', 'usedAboveUnknown', 'nameBelow', 'lossDropped', 'goneKept', 'shelfUnknown', 'shelfOpen',
  'pictureMissing', 'soundWaits', 'onlyByEar', 'baseChanged', 'oldProblems', 'stateAhead', 'changedSince', 'changedSincePartly', 'changedHere',
  'optionLengths', 'rightLongest', 'noMistake', 'easyGuess', 'manyTowers', 'minutes',
  /* a slide that is told */
  'saysNeverShown', 'saysHidesEarly', 'saysMany', 'saysLong', 'saysHidesMost', 'pictureHint',
  /* filters */
  'filterPartNeeded', 'filterBrings', 'filterWaits', 'filterMute', 'filterQuestionWaits', 'filterAskedAlone', 'filterTwoTowers', 'filterNoSlide', 'filterEmptied', 'ownWithoutClass',
  /* stories */
  'storyIdle', 'storyValue', 'storyNoAlt', 'storyUnreachable', 'storyTwice', 'storyLoose', 'storyBoth', 'storyLeft', 'syncSilent', 'syncMatch', 'syncOrder', 'mediaWaits', 'mediaIdle', 'mediaUnused'
] as const;
/** Nothing to put right, but good to know. */
export const INFOS = ['filterHolds', 'filterSlides', 'filterJoined', 'filterNone'] as const;
export type ErrorCode = (typeof ERRORS)[number];
export type WarningCode = (typeof WARNINGS)[number];
export type InfoCode = (typeof INFOS)[number];

export interface Finding<C extends string = ErrorCode | WarningCode | InfoCode> {
  readonly code: C;
  /** Which of the documents, counted from 0. */
  readonly document: number;
  /** The place in it: `tower.questions[2].covers["inertia/law"]`; empty: the document as a whole. */
  readonly path: string;
  /** The names on the way there: `inertia / why-bus`. */
  readonly thing: string;
  readonly values: Readonly<Record<string, string | number>>;
}
export type ImportError = Finding<ErrorCode>;
export type ImportWarning = Finding<WarningCode>;
export type ImportInfo = Finding<InfoCode>;

/** The names of the things a path leads through. */
export function thingAt(doc: unknown, path: string): string {
  const names: string[] = [];
  let at = doc;
  for (const [, key, index, quoted] of path.matchAll(/([A-Za-z]+)|\[(\d+)\]|\["((?:[^"\\]|\\.)*)"\]/g)) {
    if (Array.isArray(at)) at = at[Number(index)]; else if (isObject(at)) at = at[key ?? quoted ?? '']; else break;
    if (isObject(at) && typeof at.name === 'string' && at.name !== '') names.push(at.name);
  }
  return names.join(' / ');
}

export const keyed = (path: string, key: string): string => `${path}[${JSON.stringify(key)}]`;

/** Collects; the same finding at the same place counts once. */
export class Report {
  readonly errors: ImportError[] = [];
  readonly warnings: ImportWarning[] = [];
  readonly infos: ImportInfo[] = [];
  private readonly seen = new Set<string>();

  constructor(private readonly docs: readonly unknown[]) {}

  error(document: number, path: string, code: ErrorCode, values: Finding['values'] = {}): void { this.put(this.errors, { code, document, path, values, thing: thingAt(this.docs[document], path) }); }
  warn(document: number, path: string, code: WarningCode, values: Finding['values'] = {}): void { this.put(this.warnings, { code, document, path, values, thing: thingAt(this.docs[document], path) }); }
  info(document: number, path: string, code: InfoCode, values: Finding['values'] = {}): void { this.put(this.infos, { code, document, path, values, thing: thingAt(this.docs[document], path) }); }
  /** Is there an error at this place or inside it? */
  has(document: number, path: string): boolean { return this.errors.some((e) => e.document === document && e.path.startsWith(path)); }

  private put<F extends Finding>(list: F[], one: F): void {
    const key = JSON.stringify([one.code, one.document, one.path, one.values]);
    if (this.seen.has(key)) return;
    this.seen.add(key);
    list.push(one);
  }
}

export interface FindingWords { readonly place: string; readonly says: string; readonly todo: string }

/** What to say about a finding. `documents`: how many there are, so that one alone is not numbered. */
export function findingWords(f: Finding, documents = 1, t: T | typeof say = say): FindingWords {
  /* Two findings say more with a word of their own: what is wanted, where it belongs. */
  const { want, field } = f.values;
  const values = {
    ...f.values, thing: f.thing, ...(f.code === 'wrongType' ? { want: t(`orbisImport.want.${want}`) } : {}), ...(f.code === 'askElsewhere' ? { help: t(`orbisImport.elsewhere.${field}`) } : {})
  };
  const place = f.path === '' ? t('orbisImport.place.whole') : f.thing === '' ? f.path : t('orbisImport.place.named', { path: f.path, thing: f.thing });
  return {
    /* A missing "collection" is said once for the whole import, so it names no document. */
    place: f.code === 'noCollection' ? t('orbisImport.place.whole') : documents > 1 ? t('orbisImport.place.of', { n: f.document + 1, place }) : place,
    says: t(`orbisImport.finding.${f.code}.says`, values), todo: t(`orbisImport.finding.${f.code}.do`, values)
  };
}

/** An information says all in one sentence. */
export const infoLine = (f: ImportInfo, t: T | typeof say = say): string => t(`orbisImport.info.${f.code}`, f.values);

export function findingLine(f: Finding, documents = 1, t: T | typeof say = say): string {
  const { place, says, todo } = findingWords(f, documents, t);
  return t('orbisImport.place.line', { place, says, todo });
}
