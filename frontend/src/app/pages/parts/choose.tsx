/**
 * BAUSTEIN „WYBÓR NAUKI" (2026-12-13, `cogita-choose`). Erste Fassung: drei Kacheln (Welt / Opowieści / Karty pracy). Zweite Fassung
 * (Eigentümer, gleicher Tag): „ein Baustein, in den ich eine Karte, eine Episode und ein Arbeitsblatt setze, oder mehrere davon, in
 * einer Reihenfolge — und es ist klar: hier der eine Weg zu lernen, hier der zweite, hier der dritte; mit einem Info-Knopf, was es
 * ist und wie es mit den anderen zusammenhängt; so eintauchend wie möglich, in Richtung Spiel".
 *
 * <b>Der Besitzer wählt</b> konkrete Wege in seiner Reihenfolge (`items`, `cogita/choose/chooseModel.ts`): Weltkarten, Odcinki,
 * Arkusze und (2026-12-21) vorbereitete Live-Sitzungen — je mit eigenem Titel, Satz und Rolle. Was die erste Fassung gespeichert hat (`tiles`, `view`, `worldTitle` …), gilt beim
 * Lesen als diese Liste; der Editor schreibt `items`, sobald man etwas ändert, und leert die alten Schlüssel.
 *
 * <b>Je Grösse</b> (`chooseViews.tsx`): Streifen — eine Zeile Wege mit Ring; Block — die Wege als grosse Karten (Art, Ring, Sterne,
 * „Zacznij/Kontynuuj", ⓘ) und der nächste Weg; hoch — dazu die Übersicht (Kenntnis der Themen, Sterne, Punkte) und je Weg seine
 * Beziehung zu den anderen. Ein Weg öffnet im ganzen Fenster (`cogita/choose/ChooseStage.tsx`).
 */

import { t } from '../../core/i18n';
import { text, type RawConfig } from '../part';
import { later } from '../../ui/later';
import { readWays, waysFromOld, type WaySetting } from '../../cogita/choose/chooseModel';
import { defineTextPart, field, texts, withTexts } from './partTexts';
import { cogitaPlayPart } from './play';

export interface ChooseConfig {
  readonly title: string;
  readonly library: string;
  /** Die Wege in der Reihenfolge des Besitzers (leer gespeichert: alles der Baza — die Welt, alle Odcinki, alle Arkusze). */
  readonly ways: readonly WaySetting[];
  /** Die Wege kommen aus den Kacheln der ersten Fassung (oder aus der Vorgabe) — `items` ist leer. */
  readonly fromOld: boolean;
  /** Wohin die Antworten gehen (wie in „Powtórka"; leer: wie die Baza). */
  readonly answers: string;
  /** Punkte und Abzeichen: die genannte Regel (leer: die eines Bausteins „Punkty i seria" der Seite, sonst die der Baza, falls sie eine hat). */
  readonly rewards: string;
}

export const chooseRead = (raw: RawConfig): ChooseConfig => {
  const items = text(raw, 'items');
  /* Leer: die erste Fassung (oder, ohne sie, alles der Baza); "[]": der Besitzer hat jeden Weg entfernt. */
  const old = items === '';
  const ways = old ? [] : readWays(items);
  return {
    title: text(raw, 'title'),
    library: text(raw, 'library'),
    ways: old ? waysFromOld({
      tiles: text(raw, 'tiles'),
      view: text(raw, 'view'),
      own: {
        world: { title: text(raw, 'worldTitle'), text: text(raw, 'worldText') },
        stories: { title: text(raw, 'storiesTitle'), text: text(raw, 'storiesText') },
        worksheets: { title: text(raw, 'worksheetsTitle'), text: text(raw, 'worksheetsText') }
      }
    }) : ways,
    fromOld: old,
    answers: text(raw, 'answers'),
    rewards: text(raw, 'rewards')
  };
};

/** Das Beispiel der Liste — die Rolle und der Satz in der Sprache von jetzt. */
const exampleItems = (): string => JSON.stringify([ // i18n-ignore
  { item: 'world:@kurs/mapa', role: t('cogitaChoose.part.exRoleWorld') }, // i18n-ignore
  { item: 'episode:@kurs/sowa', role: t('cogitaChoose.part.exRoleStory'), text: t('cogitaChoose.part.exStoryText') }, // i18n-ignore
  'worksheet:@kurs/iss', // i18n-ignore
  { item: 'session', title: t('pagePlay.part.exTitle'), settings: { towers: t('pagePlay.part.exTowers').split(','), count: 10, seconds: 30, modes: 'both', change: ['count'] } } // i18n-ignore
]);

/** Was in `settings` einer Sitzung stehen kann: die Schlüssel des Bausteins `cogita-play`, ohne Titel und Baza. */
const sessionKeys = (): Record<string, string> => Object.fromEntries(Object.entries(cogitaPlayPart.json.keys)
  .filter(([k]) => k !== 'title' && k !== 'library').map(([k, says]) => [`[].settings.${k}`, says]));

export const cogitaChoosePart = defineTextPart<ChooseConfig>({
  kind: 'cogita-choose',
  example: withTexts(Object.defineProperty({}, 'items', { enumerable: true, get: exampleItems }) as Record<string, string>, texts({
    title: 'cogitaChoose.part.exTitle', library: 'moduleDataCogita.ex.base', answers: 'moduleDataCogita.ex.area', rewards: 'cogitaChoose.part.exRewards'
  })),
  box: { colSpan: 6, rowSpan: 3 },
  fields: [
    field({ key: 'title', kind: 'line' }, texts({ label: 'moduleDataCogita.f.heading', hint: 'cogitaChoose.part.titleHint' })),
    field({ key: 'library', kind: 'knowledge' }, texts({ label: 'moduleDataCogita.f.fromBase' })),
    field({ key: 'rewards', kind: 'libraryEntry', of: 'library', entryKinds: ['reward'], optional: true }, texts({ label: 'cogitaChoose.part.rewards', none: 'cogitaChoose.part.rewardsNone' })),
    field({ key: 'answers', kind: 'area' }, texts({ label: 'moduleDataCogita.f.answers', hint: 'moduleDataCogita.f.answersHint' }))
  ],
  extra: [
    {
      key: 'items', shape: 'json',
      get says() { return t('cogitaChoose.part.key.items'); },
      get inside() {
        return { '[].item': t('cogitaChoose.part.key.item'), '[].title': t('cogitaChoose.part.key.title'), '[].text': t('cogitaChoose.part.key.text'), '[].role': t('cogitaChoose.part.key.role'), '[].settings': t('cogitaChoose.part.key.settings'), ...sessionKeys() };
      }
    }
  ],
  read: chooseRead,
  hasContent: (c) => c.library !== '',
  missing: (c) => (c.library === '' ? t('moduleDataCogita.m.pickBase') : null),
  /* Das ganze Fenster öffnet der Baustein selbst — je Weg. */
  fullscreen: false,
  shows: (c, size) => size.height === 'strip' ? t('cogitaChoose.part.showsStrip', { count: c.ways.length })
    : size.height === 'tall' ? t('cogitaChoose.part.showsTall', { count: c.ways.length })
    : t('cogitaChoose.part.showsBlock', { count: c.ways.length }),
  Editor: later(() => import('./chooseEditor').then((m) => m.ChooseEditor)),
  View: later(() => import('./chooseViews').then((m) => m.ChooseView))
}, texts({ label: 'cogitaChoose.part.label', use: 'cogitaChoose.part.use' }));
