/**
 * BAUSTEIN „VORBEREITETE SITZUNG" (`cogita-play`, 2026-12-21): der Besitzer bereitet eine Fragenrunde vor — welche Fragen, nach welchen
 * Regeln, was der Besucher selbst ändern darf (`playEditor.tsx`). Wer die Seite besucht, spielt allein oder lädt eine Gruppe ein:
 * eine vorübergehende Sitzung mit QR-Code, zwei Stunden lang, auch ohne Konto (`playViews.tsx`, `cogita/play/`, COGITA.md).
 */

import { t } from '../../core/i18n';
import { text, type RawConfig } from '../part';
import { later } from '../../ui/later';
import { defineTextPart, field, texts, withTexts } from './partTexts';

export interface PlayConfig {
  readonly title: string;
  readonly library: string;
  readonly revision: string;
  /** Einzeln gewählte Fragen (Kennung oder `@name`) — sie gehen der Powtórka vor. */
  readonly questions: readonly string[];
  readonly count: number;
  readonly order: 'shuffled' | 'fixed';
  /** Kurzform: Sekunden je Frage (0: ohne Uhr) — `null`: was die Regeln sagen. */
  readonly seconds: number | null;
  /** Kurzform: der Abzug für eine ganz falsche Antwort — `null`: was die Regeln sagen. */
  readonly penalty: number | null;
  /** Die Regeln als JSON (`cogita/rules.ts`), leer: die Vorgabe. */
  readonly rules: string;
  readonly modes: 'both' | 'alone' | 'group';
  /** `live`: alle dieselbe Frage zugleich; `race`: jede und jeder im eigenen Tempo. */
  readonly mode: 'live' | 'race';
  readonly minutes: number;
  readonly theme: string;
  /** Was der Besucher vor dem Spiel ändern darf. */
  readonly change: readonly ('count' | 'seconds' | 'order' | 'mode')[];
}

const num = <N extends number | null>(raw: RawConfig, key: string, dflt: N, lo: number, hi: number): number | N => {
  const v = Number(text(raw, key));
  return text(raw, key).trim() === '' || !Number.isFinite(v) ? dflt : Math.max(lo, Math.min(hi, Math.round(v)));
};
const list = (raw: RawConfig, key: string): string[] => text(raw, key).split(/[,\n]/).map((x) => x.trim()).filter((x) => x !== '');

export const playRead = (raw: RawConfig): PlayConfig => {
  const modes = text(raw, 'modes');
  const change = new Set(list(raw, 'change'));
  return {
    title: text(raw, 'title'),
    library: text(raw, 'library'),
    revision: text(raw, 'revision'),
    questions: list(raw, 'questions'),
    count: num(raw, 'count', 10, 1, 200),
    order: text(raw, 'order') === 'fixed' ? 'fixed' : 'shuffled',
    seconds: num(raw, 'seconds', null, 0, 600),
    penalty: num(raw, 'penalty', null, 0, 100_000),
    rules: text(raw, 'rules'),
    modes: modes === 'alone' || modes === 'group' ? modes : 'both',
    mode: text(raw, 'mode') === 'race' ? 'race' : 'live',
    minutes: num(raw, 'minutes', 10, 1, 120),
    theme: text(raw, 'theme'),
    change: (['count', 'seconds', 'order', 'mode'] as const).filter((k) => change.has(k))
  };
};

const exampleRules = JSON.stringify({ roundTimer: { enabled: true, seconds: 30 }, nextQuestion: { mode: 'timer', seconds: 10 }, scoring: { baseCorrect: 1000, wrongAnswerPenalty: 500 } });
/** Die Regeln im JSON, Schlüssel für Schlüssel beschrieben. */
const RULE_KEYS = ['firstAnswerAction', 'allAnsweredAction', 'roundTimer', 'roundTimer.enabled', 'roundTimer.seconds', 'roundTimer.onExpire', 'actionTimer', 'actionTimer.seconds', 'nextQuestion', 'nextQuestion.mode', 'nextQuestion.seconds',
  'speedBonus', 'speedBonus.maxPoints', 'bonusTimer', 'bonusTimer.seconds', 'scoring', 'scoring.baseCorrect', 'scoring.wrongAnswerPenalty', 'scoring.firstCorrectBonus', 'scoring.streakBaseBonus', 'scoring.byDifficulty', 'scoring.byWork'] as const;
const ruleKeys = (): Record<string, string> => Object.fromEntries(RULE_KEYS.map((k) => [`.${k}`, t(`pagePlay.part.rule.${k.replace('.', '_')}`)]));
const extra = (key: string, shape: 'line' | 'json' | 'ids') => ({ key, shape, get says() { return t(`pagePlay.part.key.${key}`); } });

export const cogitaPlayPart = defineTextPart<PlayConfig>({
  kind: 'cogita-play',
  example: withTexts({ count: '10', order: 'shuffled', modes: 'both', mode: 'live', theme: 'studio', minutes: '10', seconds: '30', penalty: '500', change: 'count,seconds', rules: exampleRules } as Record<string, string>, texts({
    title: 'pagePlay.part.exTitle', library: 'moduleDataCogita.ex.base', revision: 'moduleDataCogita.ex.revisionOrEmpty', questions: 'pagePlay.part.exQuestions'
  })),
  box: { colSpan: 6, rowSpan: 3 },
  fields: [
    field({ key: 'title', kind: 'line' }, texts({ label: 'moduleDataCogita.f.heading' })),
    field({ key: 'library', kind: 'knowledge' }, texts({ label: 'moduleDataCogita.f.fromBase' })),
    field({ key: 'revision', kind: 'libraryEntry', of: 'library', entryKinds: ['revision'], optional: true }, texts({ label: 'pagePlay.part.revision', none: 'pagePlay.part.revisionNone' })),
    field({ key: 'questions', kind: 'libraryEntry', of: 'library', entryKinds: ['question'], optional: true, multi: true }, texts({ label: 'pagePlay.part.questions', none: 'pagePlay.part.questionsNone', hint: 'pagePlay.part.questionsHint' }))
  ],
  extra: [
    extra('count', 'line'), extra('order', 'line'), extra('modes', 'line'), extra('mode', 'line'), extra('minutes', 'line'), extra('theme', 'line'),
    extra('change', 'ids'), extra('seconds', 'line'), extra('penalty', 'line'),
    { key: 'rules', shape: 'json', get says() { return t('pagePlay.part.key.rules'); }, get inside() { return ruleKeys(); } }
  ],
  read: playRead,
  hasContent: (c) => c.library !== '',
  missing: (c) => (c.library === '' ? t('moduleDataCogita.m.pickBase') : null),
  /* Das Spiel öffnet sein ganzes Fenster selbst. */
  fullscreen: false,
  shows: (c) => t('pagePlay.part.shows', { count: c.count }),
  Editor: later(() => import('./playEditor').then((m) => m.PlayEditor)),
  View: later(() => import('./playViews').then((m) => m.PlayView))
}, texts({ label: 'pagePlay.part.label', use: 'pagePlay.part.use' }));
