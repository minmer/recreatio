/**
 * BAUSTEIN „VORBEREITETE SITZUNG" (`cogita-play`): der Besitzer bereitet eine Fragenrunde vor; wer die Seite besucht, spielt
 * allein (ohne Konto, nur lokal) oder lädt eine Gruppe ein (Zawody mit QR-Code, für Angemeldete).
 */

import { t } from '../../core/i18n';
import { text, type RawConfig } from '../part';
import { later } from '../../ui/later';
import { defineTextPart, field, texts, withTexts } from './partTexts';

export interface PlayConfig {
  readonly title: string;
  readonly library: string;
  readonly revision: string;
  readonly count: number;
  readonly order: 'shuffled' | 'fixed';
  readonly seconds: number;
  readonly penalty: number;
  readonly modes: 'both' | 'alone' | 'group';
}

const num = (raw: RawConfig, key: string, dflt: number, lo: number, hi: number): number => {
  const v = Number(text(raw, key));
  return text(raw, key).trim() === '' || !Number.isFinite(v) ? dflt : Math.max(lo, Math.min(hi, Math.round(v)));
};

export const playRead = (raw: RawConfig): PlayConfig => {
  const order = text(raw, 'order');
  const modes = text(raw, 'modes');
  return {
    title: text(raw, 'title'),
    library: text(raw, 'library'),
    revision: text(raw, 'revision'),
    count: num(raw, 'count', 10, 1, 200),
    order: order === 'fixed' ? 'fixed' : 'shuffled',
    seconds: num(raw, 'seconds', 30, 0, 3600),
    penalty: num(raw, 'penalty', 0, 0, 1000),
    modes: modes === 'alone' || modes === 'group' ? modes : 'both'
  };
};

export const cogitaPlayPart = defineTextPart<PlayConfig>({
  kind: 'cogita-play',
  example: withTexts({ count: '10', order: 'shuffled', seconds: '30', penalty: '0', modes: 'both' } as Record<string, string>, texts({
    title: 'pagePlay.part.exTitle', library: 'moduleDataCogita.ex.base'
  })),
  box: { colSpan: 6, rowSpan: 3 },
  fields: [
    field({ key: 'title', kind: 'line' }, texts({ label: 'moduleDataCogita.f.heading' })),
    field({ key: 'library', kind: 'knowledge' }, texts({ label: 'moduleDataCogita.f.fromBase' })),
    field({ key: 'revision', kind: 'libraryEntry', of: 'library', entryKinds: ['revision'], optional: true }, texts({ label: 'pagePlay.part.revision', none: 'pagePlay.part.revisionNone' })),
    field({ key: 'count', kind: 'line' }, texts({ label: 'pagePlay.part.count' })),
    field({ key: 'order', kind: 'line' }, texts({ label: 'pagePlay.part.order', hint: 'pagePlay.part.orderHint' })),
    field({ key: 'seconds', kind: 'line' }, texts({ label: 'pagePlay.part.seconds', hint: 'pagePlay.part.secondsHint' })),
    field({ key: 'penalty', kind: 'line' }, texts({ label: 'pagePlay.part.penalty' })),
    field({ key: 'modes', kind: 'line' }, texts({ label: 'pagePlay.part.modes', hint: 'pagePlay.part.modesHint' }))
  ],
  read: playRead,
  hasContent: (c) => c.library !== '',
  missing: (c) => (c.library === '' ? t('moduleDataCogita.m.pickBase') : null),
  fullscreen: false,
  shows: (c) => t('pagePlay.part.shows', { count: c.count }),
  View: later(() => import('./playViews').then((m) => m.PlayView))
}, texts({ label: 'pagePlay.part.label', use: 'pagePlay.part.use' }));
