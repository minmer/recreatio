/**
 * TRANSFER INTO ORBIS — THE REPORT: what goes where, what stays and why, what a person has to decide, what stops the import, and which knowledge
 * belongs into a Lexicon. Codes with counts and details; the words are in `locales/<lang>/orbisTransfer.json`.
 */

import { t as say, type T } from '../../core/i18n';
import { pretty } from '../../core/jsonTree';
import type { Draft } from './map';

export const GOES = ['regions', 'towers', 'entrances', 'groups', 'questions', 'slides', 'drawings', 'pictures', 'bridges'] as const;
export const STAYS = [
  'towers', 'towerQuestions', 'questions', 'boundQuestions', 'questionsWithoutTower', 'questionFields', 'templates', 'slides', 'help', 'media', 'towerTexts', 'pathsWithoutTower', 'lessonPaths', 'presentations',
  'tests', 'stories', 'laboratories', 'lessons', 'boards', 'rewards', 'views'
] as const;
export const DECIDE = [
  'circles', 'coverCircles', 'severalRegions', 'severalTowers', 'covers', 'mistakes', 'shownAll', 'explanations', 'slidesFromExplanations', 'slidesFromText', 'outerNeeds', 'noRegion', 'roads', 'conditions',
  'unresolved', 'worded', 'groupTitles', 'regionQuestions', 'audience', 'viewpoint'
] as const;
export const BLOCKS = ['noSlides', 'noQuestions'] as const;

export interface Detail { readonly id: string; readonly what: string; readonly why?: string }
export interface Line<C extends string> { readonly code: C; readonly count: number; readonly details: readonly Detail[] }
export type StaysCode = (typeof STAYS)[number];
export type DecideCode = (typeof DECIDE)[number];
export interface Report {
  readonly goes: readonly { readonly code: (typeof GOES)[number]; readonly count: number }[];
  readonly stays: readonly Line<StaysCode>[];
  readonly decide: readonly Line<DecideCode>[];
  /** What an import would refuse. */
  readonly blocks: readonly Line<(typeof BLOCKS)[number]>[];
  /** Definitions and terms: a suggestion for a Lexicon, never moved. */
  readonly lexicon: readonly Detail[];
}

/** Collects while the draft is made; the same thing counts once. */
export class ReportBook {
  private readonly counts = new Map<string, number>();
  private readonly lists = { stays: new Map<string, Detail[]>(), decide: new Map<string, Detail[]>(), blocks: new Map<string, Detail[]>(), lexicon: new Map<string, Detail[]>() };
  private readonly said = new Set<string>();
  private put(list: keyof ReportBook['lists'], code: string, detail: Detail): void {
    const once = `${list} ${code} ${detail.id}`;
    if (this.said.has(once)) return;
    this.said.add(once);
    const had = this.lists[list].get(code);
    if (had === undefined) this.lists[list].set(code, [detail]); else had.push(detail);
  }
  goes(code: (typeof GOES)[number], count = 1): void { this.counts.set(code, (this.counts.get(code) ?? 0) + count); }
  stays(code: StaysCode, detail: Detail): void { this.put('stays', code, detail); }
  decide(code: DecideCode, detail: Detail): void { this.put('decide', code, detail); }
  blocks(code: (typeof BLOCKS)[number], detail: Detail): void { this.put('blocks', code, detail); }
  lexicon(detail: Detail): void { this.put('lexicon', 'terms', detail); }
  done(): Report {
    const lines = <C extends string>(codes: readonly C[], from: ReadonlyMap<string, readonly Detail[]>): Line<C>[] => codes.flatMap((code) => { const details = from.get(code) ?? []; return details.length === 0 ? [] : [{ code, count: details.length, details }]; });
    return {
      goes: GOES.flatMap((code) => { const count = this.counts.get(code) ?? 0; return count === 0 ? [] : [{ code, count }]; }),
      stays: lines(STAYS, this.lists.stays), decide: lines(DECIDE, this.lists.decide), blocks: lines(BLOCKS, this.lists.blocks), lexicon: this.lists.lexicon.get('terms') ?? []
    };
  }
}

export const detailLine = (d: Detail): string => (d.why === undefined || d.why === '' ? d.what : `${d.what} — ${d.why}`);

/** The whole report as text, to take along. */
export function reportText(draft: Draft, t: T | typeof say = say): string {
  const { report } = draft;
  const part = (title: string, lines: readonly string[]): string[] => (lines.length === 0 ? [] : [`# ${title}`, ...lines, '']);
  const listed = (where: 'stays' | 'decide' | 'blocks', list: readonly Line<string>[]): string[] => list.flatMap((l) => [`${t(`orbisTransfer.${where}.${l.code}`, { count: l.count })}`, ...l.details.map((d) => `  - ${detailLine(d)}`)]);
  return [
    t('orbisTransfer.reportOf', { name: draft.title }), '',
    ...part(t('orbisTransfer.part.goes'), report.goes.map((g) => `- ${t(`orbisTransfer.goes.${g.code}`, { count: g.count })}`)),
    ...part(t('orbisTransfer.part.blocks'), listed('blocks', report.blocks)),
    ...part(t('orbisTransfer.part.decide'), listed('decide', report.decide)),
    ...part(t('orbisTransfer.part.stays'), listed('stays', report.stays)),
    ...part(t('orbisTransfer.part.lexicon'), report.lexicon.map((d) => `- ${detailLine(d)}`))
  ].join('\n');
}

/** For the author's own chat with an AI: the task, the names that must stay, and the documents. This app never calls one. */
export function promptFor(draft: Draft, t: T | typeof say = say): string {
  return [
    t('orbisTransfer.prompt.task', { name: draft.title, handle: draft.handle }), '',
    ...(['covers', 'mistakes', 'keep', 'invent', 'back'] as const).map((x) => `- ${t(`orbisTransfer.prompt.${x}`)}`), '',
    '```json', pretty(draft.documents), '```'
  ].join('\n');
}
