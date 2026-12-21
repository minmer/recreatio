/**
 * 2026-12-07 — DIE REGELN EINER SITZUNG ALS FORMULAR, einmal für das Fenster der Zawody (`ContestSetup.tsx`) und für die Vorlagen in den
 * Ustawienia (`CogitaSettings.tsx`, Zasady sesji). Aus `ContestSetup.tsx` hierher gezogen und erweitert:
 * <code>
 *   Kurven        Schnelligkeit, Serie und Serie falscher Antworten wachsen linear, logarithmisch oder exponentiell (`rules.ts` `grow`)
 *   erste falsche Abzug, wenn die allererste Antwort der Runde falsch ist (oder: die erste falsche) — gegen schnelles Raten, das die
 *                 Uhr der anderen startet
 *   Zeit je Frage ein Satz: Fragen mit "time" bekommen ihre Uhren und das Bonusfenster mal diesem Faktor
 * </code>
 */

import { useState } from 'react';

import type { T } from '../../core/i18n';
import { GROWTHS, readRules, type Growth, type LiveRules } from '../rules';
import './contest.css';

/** Eine Zahl: getippt wird frei, in die Grenzen gesetzt erst beim Verlassen des Feldes (sonst würde aus „12" mit Minimum 3 eine „32"). */
export function NumberField({ label, value, min, max, onChange, unit, data }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; unit?: string; data?: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
    setText(null);
  };
  return (
    <label className="wk-field cg-ct-num" {...(data === undefined ? {} : { 'data-rules-field': data })}>
      <span>{label}</span>
      <span className="cg-ct-numrow">
        <input type="number" min={min} max={max} value={text ?? String(value)} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
        {unit !== undefined && <span className="cg-muted">{unit}</span>}
      </span>
    </label>
  );
}

export function Choice<V extends string>({ label, value, options, onChange, data }: { label: string; value: V; options: readonly { value: V; label: string }[]; onChange: (v: V) => void; data?: string }) {
  return (
    <label className="wk-field" {...(data === undefined ? {} : { 'data-rules-field': data })}>
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as V)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </label>
  );
}

/** Die Wahl der Kurve — die Worte sagen, was sie HIER heisst (Bonus fällt über das Fenster, Serie wächst mit der Länge). */
function GrowthChoice({ label, value, onChange, what, data, t }: { label: string; value: Growth; onChange: (g: Growth) => void; what: 'speed' | 'streak'; data: string; t: T }) {
  return <Choice label={label} value={value} onChange={onChange} data={data} options={GROWTHS.map((g) => ({ value: g, label: t(`contestRules.growth.${what}.${g}`) }))} />;
}

/** WIE DIE RUNDE REAGIERT UND WAS ZÄHLT — die Regeln einer Sitzung (`rules.ts`) in Worten der Zawody. */
export function RulesForm({ rules, mode, onChange, t }: { rules: LiveRules; mode: 'live' | 'race'; onChange: (r: LiveRules) => void; t: T }) {
  const S = 'contest.setup';
  const R = 'contestRules.setup';
  const set = (patch: Partial<LiveRules>) => onChange(readRules({ ...rules, ...patch }));
  const score = (patch: Partial<LiveRules['scoring']>) => onChange(readRules({ ...rules, scoring: { ...rules.scoring, ...patch } }));
  const moveOptions = [
    { value: 'none' as const, label: t(`${S}.move.none`) },
    { value: 'reveal' as const, label: t(`${S}.move.reveal`) },
    { value: 'next' as const, label: t(`${S}.move.next`) }
  ];
  /* 2026-12-04 — drei Zeiten, jede für sich und jede wirkt wirklich: die ganze Frage (`roundTimer`), was nach der ersten Antwort bleibt
     (`actionTimer`, nur wenn „nach der ersten Antwort" auf der Uhr steht) und die Wartezeit bis zur nächsten Frage (`nextQuestion`). */
  const afterFirst = rules.firstAnswerAction === 'start_timer' && rules.actionTimer.enabled ? 'start_timer' : rules.firstAnswerAction === 'start_timer' ? 'none' : rules.firstAnswerAction;
  const expireOf = (m: 'none' | 'reveal' | 'next'): 'reveal' | 'next' => (m === 'next' ? 'next' : 'reveal');
  const expire = expireOf(rules.roundTimer.enabled ? rules.roundTimer.onExpire : rules.actionTimer.onExpire);
  const setExpire = (m: 'reveal' | 'next') => set({ roundTimer: { ...rules.roundTimer, onExpire: m }, actionTimer: { ...rules.actionTimer, onExpire: m } });
  const setAfterFirst = (v: 'none' | 'start_timer' | 'reveal' | 'next') => set(v === 'start_timer'
    ? { firstAnswerAction: 'start_timer', actionTimer: { ...rules.actionTimer, enabled: true, onExpire: expire } }
    : { firstAnswerAction: v, actionTimer: { ...rules.actionTimer, enabled: false } });
  const noClock = !rules.roundTimer.enabled && afterFirst !== 'start_timer';
  const speedOn = rules.speedBonus.enabled && rules.bonusTimer.enabled;
  return (
    <>
      {mode === 'live' && (
        <fieldset className="cg-ct-group" data-contest-react="">
          <legend>{t(`${S}.reactTitle`)}</legend>
          <div className="cg-ct-grid">
            <label className="pe-check cg-ct-check">
              <input type="checkbox" checked={rules.roundTimer.enabled} onChange={(e) => set({ roundTimer: { ...rules.roundTimer, enabled: e.target.checked, onExpire: expire } })} />
              <span>{t(`${S}.roundLimit`)}</span>
            </label>
            {rules.roundTimer.enabled && <NumberField label={t(`${S}.roundSeconds`)} value={rules.roundTimer.seconds} min={3} max={600} onChange={(n) => set({ roundTimer: { ...rules.roundTimer, seconds: n } })} unit={t(`${S}.sec`)} />}
            <Choice label={t(`${S}.onFirst`)} value={afterFirst} onChange={setAfterFirst} options={[
              ...moveOptions.slice(0, 1),
              { value: 'start_timer' as const, label: t(`${S}.firstClock`) },
              ...moveOptions.slice(1)
            ]} />
            {afterFirst === 'start_timer' && <NumberField label={t(`${S}.firstSeconds`)} value={rules.actionTimer.seconds} min={3} max={600} onChange={(n) => set({ actionTimer: { ...rules.actionTimer, seconds: n } })} unit={t(`${S}.sec`)} />}
            {!noClock && <Choice label={t(`${S}.onExpire`)} value={expire} onChange={setExpire} options={[moveOptions[1]!, moveOptions[2]!] as readonly { value: 'reveal' | 'next'; label: string }[]} />}
            <Choice label={t(`${S}.onAll`)} value={rules.allAnsweredAction} onChange={(v) => set({ allAnsweredAction: v })} options={moveOptions} />
            <Choice label={t(`${S}.next`)} value={rules.nextQuestion.mode} onChange={(v) => set({ nextQuestion: { ...rules.nextQuestion, mode: v } })} options={[
              { value: 'manual', label: t(`${S}.nextManual`) },
              { value: 'timer', label: t(`${S}.nextTimer`) }
            ]} />
            {rules.nextQuestion.mode === 'timer' && <NumberField label={t(`${S}.nextSeconds`)} value={rules.nextQuestion.seconds} min={1} max={120} onChange={(n) => set({ nextQuestion: { ...rules.nextQuestion, seconds: n } })} unit={t(`${S}.sec`)} />}
            <label className="pe-check cg-ct-check">
              <input type="checkbox" checked={rules.sessionTimer.enabled} onChange={(e) => set({ sessionTimer: { ...rules.sessionTimer, enabled: e.target.checked } })} />
              <span>{t(`${S}.sessionLimit`)}</span>
            </label>
            {rules.sessionTimer.enabled && <NumberField label={t(`${S}.sessionMinutes`)} value={Math.round(rules.sessionTimer.seconds / 60)} min={1} max={600} onChange={(n) => set({ sessionTimer: { enabled: true, seconds: n * 60 } })} unit={t(`${S}.min`)} />}
          </div>
          {noClock && rules.allAnsweredAction === 'none' && afterFirst === 'none' && <p className="wk-note">{t(`${S}.manualOnly`)}</p>}
          <p className="cg-muted" data-rules-time-note="">{t(`${R}.timeNote`)}</p>
        </fieldset>
      )}
      <fieldset className="cg-ct-group" data-contest-points="">
        <legend>{t(`${S}.pointsTitle`)}</legend>
        <div className="cg-ct-grid">
          <NumberField label={t(`${S}.base`)} value={rules.scoring.baseCorrect} min={0} max={100_000} onChange={(n) => score({ baseCorrect: n })} />
          <NumberField label={t(`${S}.firstBonus`)} value={rules.scoring.firstCorrectBonus} min={0} max={100_000} onChange={(n) => score({ firstCorrectBonus: n })} />
          {rules.scoring.firstCorrectBonus > 0 && <Choice label={t(`${S}.firstBonusFor`)} value={rules.scoring.firstBonusMode} onChange={(v) => score({ firstBonusMode: v })} options={[
            { value: 'first_answer', label: t(`${S}.firstBonusAnswer`) },
            { value: 'first_correct', label: t(`${S}.firstBonusCorrect`) }
          ]} />}
        </div>
        <div className="cg-ct-grid" data-rules-weight="">
          <label className="pe-check cg-ct-check">
            <input type="checkbox" checked={rules.scoring.byDifficulty} onChange={(e) => score({ byDifficulty: e.target.checked })} data-rules-difficulty="" />
            <span>{t(`${R}.byDifficulty`)}</span>
          </label>
          <label className="pe-check cg-ct-check">
            <input type="checkbox" checked={rules.scoring.byWork} onChange={(e) => score({ byWork: e.target.checked })} data-rules-work="" />
            <span>{t(`${R}.byWork`)}</span>
          </label>
        </div>
        <p className="cg-muted">{t(`${R}.weightSays`)}</p>
        <div className="cg-ct-grid" data-rules-speed="">
          <label className="pe-check cg-ct-check">
            <input type="checkbox" checked={speedOn} onChange={(e) => set({ speedBonus: { ...rules.speedBonus, enabled: e.target.checked, maxPoints: rules.speedBonus.maxPoints || 500 }, bonusTimer: { ...rules.bonusTimer, enabled: e.target.checked } })} />
            <span>{t(`${S}.speed`)}</span>
          </label>
          {speedOn && (
            <>
              <NumberField label={t(`${S}.speedMax`)} value={rules.speedBonus.maxPoints} min={0} max={100_000} onChange={(n) => set({ speedBonus: { ...rules.speedBonus, maxPoints: n } })} />
              <NumberField label={t(`${S}.speedWindow`)} value={rules.bonusTimer.seconds} min={1} max={600} onChange={(n) => set({ bonusTimer: { ...rules.bonusTimer, seconds: n } })} unit={t(`${S}.sec`)} />
              {mode === 'live' && <Choice label={t(`${S}.speedFrom`)} value={rules.bonusTimer.startMode} onChange={(v) => set({ bonusTimer: { ...rules.bonusTimer, startMode: v } })} options={[
                { value: 'round_start', label: t(`${S}.speedFromQuestion`) },
                { value: 'first_answer', label: t(`${S}.speedFromFirst`) }
              ]} />}
              <GrowthChoice label={t(`${R}.speedGrowth`)} value={rules.speedBonus.growth} onChange={(g) => set({ speedBonus: { ...rules.speedBonus, growth: g } })} what="speed" data="speed-growth" t={t} />
            </>
          )}
        </div>
        {speedOn && <p className="cg-muted">{mode === 'race' ? t(`${R}.speedSaysRace`) : t(`${R}.speedSays`)}</p>}
        <div className="cg-ct-grid" data-rules-streak="">
          <NumberField label={t(`${S}.streak`)} value={rules.scoring.streakBaseBonus} min={0} max={100_000} onChange={(n) => score({ streakBaseBonus: n })} />
          {rules.scoring.streakBaseBonus > 0 && <NumberField label={t(`${S}.streakLimit`)} value={rules.scoring.streakLimit} min={1} max={200} onChange={(n) => score({ streakLimit: n })} />}
          {rules.scoring.streakBaseBonus > 0 && <GrowthChoice label={t(`${R}.streakGrowth`)} value={rules.scoring.streakGrowth} onChange={(g) => score({ streakGrowth: g })} what="streak" data="streak-growth" t={t} />}
        </div>
        <div className="cg-ct-grid" data-rules-wrong="">
          <NumberField label={t(`${S}.wrong`)} value={rules.scoring.wrongAnswerPenalty} min={0} max={100_000} onChange={(n) => score({ wrongAnswerPenalty: n })} />
          <NumberField label={t(`${R}.firstWrong`)} value={rules.scoring.firstWrongPenalty} min={0} max={100_000} onChange={(n) => score({ firstWrongPenalty: n })} data="first-wrong" />
          {rules.scoring.firstWrongPenalty > 0 && <Choice label={t(`${R}.firstWrongFor`)} value={rules.scoring.firstWrongPenaltyMode} onChange={(v) => score({ firstWrongPenaltyMode: v })} data="first-wrong-mode" options={[
            { value: 'first_overall_answer', label: t(`${R}.firstWrongOverall`) },
            { value: 'first_wrong', label: t(`${R}.firstWrongFirst`) }
          ]} />}
          <NumberField label={t(`${R}.wrongStreak`)} value={rules.scoring.wrongStreakBasePenalty} min={0} max={100_000} onChange={(n) => score({ wrongStreakBasePenalty: n })} data="wrong-streak" />
          {rules.scoring.wrongStreakBasePenalty > 0 && <NumberField label={t(`${R}.wrongStreakLimit`)} value={rules.scoring.wrongStreakLimit} min={1} max={200} onChange={(n) => score({ wrongStreakLimit: n })} />}
          {rules.scoring.wrongStreakBasePenalty > 0 && <GrowthChoice label={t(`${R}.wrongStreakGrowth`)} value={rules.scoring.wrongStreakGrowth} onChange={(g) => score({ wrongStreakGrowth: g })} what="streak" data="wrong-streak-growth" t={t} />}
        </div>
        <p className="cg-muted" data-rules-first-wrong-note="">{mode === 'race' ? t(`${R}.firstWrongSaysRace`) : t(`${R}.firstWrongSays`)}</p>
      </fieldset>
    </>
  );
}
