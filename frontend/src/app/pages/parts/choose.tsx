/**
 * BAUSTEIN „WYBÓR NAUKI" (2026-12-13, `cogita-choose`; Eigentümer: „auf einer Seite wählen: die Welt erkunden, zu den
 * Geschichten oder zu den vorbereiteten Karten mit Übungen — und nach dem Klick im ganzen Fenster"). Eine Baza wiedzy, drei
 * grosse Kacheln: Odkrywaj świat (die Weltkarte, gleich als Spiel im ganzen Fenster), Opowieści (die Odcinki), Karty pracy
 * (die Arkusze). Opowieści und Karty pracy öffnen ihre Liste im ganzen Fenster, ein Eintrag spielt dort — Kachel → Liste →
 * Eintrag (`cogita/choose/chooseModel.ts`).
 *
 * <b>Der Besitzer wählt</b>, welche Kacheln in welcher Reihenfolge stehen (`tiles`), welche Weltkarte (`view`), und je Kachel
 * einen eigenen Titel und Satz. Eine Kachel, deren Inhalt in der Baza fehlt, sieht der Leser nicht.
 *
 * <b>Je Grösse:</b> im Streifen die Kacheln als Knöpfe in einer Zeile; als Block die Kacheln mit dem, was darin ist (und
 * breit die ersten Einträge); hoch die Kacheln mit den ersten Einträgen und dem eigenen Stand.
 */

import { t } from '../../core/i18n';
import { text, type RawConfig } from '../part';
import { later } from '../../ui/later';
import { readTiles, type Tile } from '../../cogita/choose/chooseModel';
import { defineTextPart, field, texts, withTexts } from './partTexts';

export interface ChooseConfig {
  readonly title: string;
  readonly library: string;
  /** Die Kacheln in der Reihenfolge des Besitzers (leer: alle drei). */
  readonly tiles: readonly Tile[];
  /** Welche Weltkarte (ein Widok) — leer: die Weltkarte der Baza. */
  readonly view: string;
  /** Eigene Titel und Sätze der Kacheln (leer: die der App). */
  readonly own: Readonly<Record<Tile, { readonly title: string; readonly text: string }>>;
  /** Wohin die Antworten gehen (wie in „Powtórka"; leer: wie die Baza). */
  readonly answers: string;
}

export const chooseRead = (raw: RawConfig): ChooseConfig => ({
  title: text(raw, 'title'),
  library: text(raw, 'library'),
  tiles: readTiles(text(raw, 'tiles')),
  view: text(raw, 'view'),
  own: {
    world: { title: text(raw, 'worldTitle'), text: text(raw, 'worldText') },
    stories: { title: text(raw, 'storiesTitle'), text: text(raw, 'storiesText') },
    worksheets: { title: text(raw, 'worksheetsTitle'), text: text(raw, 'worksheetsText') }
  },
  answers: text(raw, 'answers')
});

export const cogitaChoosePart = defineTextPart<ChooseConfig>({
  kind: 'cogita-choose',
  example: withTexts({ tiles: 'stories, world, worksheets' }, texts({ // i18n-ignore
    title: 'cogitaChoose.part.exTitle', library: 'moduleDataCogita.ex.base', view: 'moduleDataLearn.path.exView',
    worldTitle: 'cogitaChoose.part.exWorldTitle', worldText: 'cogitaChoose.part.exWorldText',
    storiesTitle: 'cogitaChoose.part.exStoriesTitle', storiesText: 'cogitaChoose.part.exStoriesText',
    worksheetsTitle: 'cogitaChoose.part.exWorksheetsTitle', worksheetsText: 'cogitaChoose.part.exWorksheetsText', answers: 'moduleDataCogita.ex.area'
  })),
  box: { colSpan: 6, rowSpan: 3 },
  fields: [
    field({ key: 'title', kind: 'line' }, texts({ label: 'moduleDataCogita.f.heading', hint: 'cogitaChoose.part.titleHint' })),
    field({ key: 'library', kind: 'knowledge' }, texts({ label: 'moduleDataCogita.f.fromBase' })),
    field({ key: 'tiles', kind: 'line' }, texts({ label: 'cogitaChoose.part.tiles', hint: 'cogitaChoose.part.tilesHint' })),
    field({ key: 'view', kind: 'libraryEntry', of: 'library', entryKinds: ['view'], optional: true }, texts({ label: 'cogitaChoose.part.view', none: 'cogitaChoose.part.viewNone' })),
    field({ key: 'worldTitle', kind: 'line' }, texts({ label: 'cogitaChoose.part.worldTitle', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'worldText', kind: 'line' }, texts({ label: 'cogitaChoose.part.worldText', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'storiesTitle', kind: 'line' }, texts({ label: 'cogitaChoose.part.storiesTitle', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'storiesText', kind: 'line' }, texts({ label: 'cogitaChoose.part.storiesText', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'worksheetsTitle', kind: 'line' }, texts({ label: 'cogitaChoose.part.worksheetsTitle', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'worksheetsText', kind: 'line' }, texts({ label: 'cogitaChoose.part.worksheetsText', hint: 'cogitaChoose.part.ownHint' })),
    field({ key: 'answers', kind: 'area' }, texts({ label: 'moduleDataCogita.f.answers', hint: 'moduleDataCogita.f.answersHint' }))
  ],
  read: chooseRead,
  hasContent: (c) => c.library !== '',
  missing: (c) => (c.library === '' ? t('moduleDataCogita.m.pickBase') : null),
  /* Das ganze Fenster öffnet der Baustein selbst — je Kachel und je Eintrag. */
  fullscreen: false,
  shows: (_c, size) => size.height === 'strip' ? t('cogitaChoose.part.showsStrip')
    : size.height === 'tall' ? t('cogitaChoose.part.showsTall')
    : t('cogitaChoose.part.showsBlock'),
  View: later(() => import('./chooseViews').then((m) => m.ChooseView))
}, texts({ label: 'cogitaChoose.part.label', use: 'cogitaChoose.part.use' }));
