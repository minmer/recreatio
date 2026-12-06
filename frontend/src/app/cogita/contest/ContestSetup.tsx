/**
 * 2026-12-02 — ZAWODY ANLEGEN, AUS DEM MENÜ DER WELTKARTE (☰ → „Zawody…").
 *
 * <code>
 *   1. das Fenster      live (alle dieselbe Frage zur selben Zeit) oder Rennen (eigenes Tempo, gemeinsame Zeit); wie die Runde
 *                       reagiert (welche Uhr: ab der Frage, ab der ersten Antwort, keine; was die erste Antwort, was „alle haben
 *                       geantwortet", was das Ende der Uhr auslöst; weiter von selbst oder auf Knopfdruck); Punkte (für eine
 *                       richtige Antwort, die erste, Schnelligkeit, Serien, Abzug für falsche) — Vorlagen aus `rules.ts`
 *   2. die Karte        Türme an- und abwählen (Modus `contestPickMode`, ausschliessend): wie viele Fragen, in welcher Folge
 *                       (Turm für Turm, gemischt, abwechselnd), wie viele je Turm
 *   3. anlegen          die Sitzung entsteht (`createContest`), die Seite geht zum Pult (Nauka → Zawody)
 * </code>
 *
 * 2026-12-06 — das Fenster beginnt mit dem gemeinsamen Teil JEDER neuen Sitzung (`SessionForm.tsx`: Titel, für welche Klasse,
 * wer mitmacht); Art, Aussehen und Regeln der Zawody sind ihr eigener Teil darunter.
 */

import { useEffect, useId, useMemo, useState, type ReactNode } from 'react';

import type { T } from '../../core/i18n';
import type { Me } from '../../core/me';
import { Modal } from '../../ui/Modal';
import type { Card } from '../cardBasics';
import { DEFAULT_RULES, PRESETS, readRules, type LiveRules } from '../rules';
import type { CogitaLibrary } from '../store';
import { myClasses } from '../classes/classes';
import { draftFor, SessionFields, type ClassChoice } from '../SessionForm';
import { areaOf, titleOf, type SessionDraft } from '../sessionDraft';
import type { World } from '../worldmap/wmTypes';
import { createContest } from './contestApi';
import { ThemeSample } from './ContestBoard';
import { CONTEST_THEMES, contestable, contestCards, MAX_QUESTIONS, type ContestMode, type ContestOrder, type ContestTheme } from './contestModel';
import './contest.css';

export interface ContestSettings {
  readonly title: string;
  /** Der gemeinsame Teil (Titel, Klasse oder Bereich der Baza). */
  readonly draft: SessionDraft;
  readonly mode: ContestMode;
  readonly rules: LiveRules;
  readonly raceMinutes: number;
  readonly theme: ContestTheme;
}


/** Eine Zahl: getippt wird frei, in die Grenzen gesetzt erst beim Verlassen des Feldes (sonst würde aus „12" mit Minimum 3 eine „32"). */
function NumberField({ label, value, min, max, onChange, unit }: { label: string; value: number; min: number; max: number; onChange: (n: number) => void; unit?: string }) {
  const [text, setText] = useState<string | null>(null);
  const commit = () => {
    if (text === null) return;
    const n = Number(text);
    if (text.trim() !== '' && Number.isFinite(n)) onChange(Math.max(min, Math.min(max, Math.round(n))));
    setText(null);
  };
  return (
    <label className="wk-field cg-ct-num">
      <span>{label}</span>
      <span className="cg-ct-numrow">
        <input type="number" min={min} max={max} value={text ?? String(value)} onChange={(e) => setText(e.target.value)} onBlur={commit}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); commit(); } }} />
        {unit !== undefined && <span className="cg-muted">{unit}</span>}
      </span>
    </label>
  );
}

function Choice<V extends string>({ label, value, options, onChange }: { label: string; value: V; options: readonly { value: V; label: string }[]; onChange: (v: V) => void }) {
  return (
    <label className="wk-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value as V)}>{options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}</select>
    </label>
  );
}

/** WIE DIE RUNDE REAGIERT UND WAS ZÄHLT — die Regeln einer Sitzung (`rules.ts`) in Worten der Zawody. */
function RulesForm({ rules, mode, onChange, t }: { rules: LiveRules; mode: ContestMode; onChange: (r: LiveRules) => void; t: T }) {
  const S = 'contest.setup';
  const set = (patch: Partial<LiveRules>) => onChange(readRules({ ...rules, ...patch }));
  const score = (patch: Partial<LiveRules['scoring']>) => onChange(readRules({ ...rules, scoring: { ...rules.scoring, ...patch } }));
  const moveOptions = [
    { value: 'none' as const, label: t(`${S}.move.none`) },
    { value: 'reveal' as const, label: t(`${S}.move.reveal`) },
    { value: 'next' as const, label: t(`${S}.move.next`) }
  ];
  /* 2026-12-04 — drei Zeiten, jede für sich und jede wirkt wirklich: die ganze Frage (`roundTimer`), was nach der ersten Antwort bleibt
     (`actionTimer`, nur wenn „nach der ersten Antwort" auf der Uhr steht) und die Wartezeit bis zur nächsten Frage (`nextQuestion`).
     Vorher zeigte das Feld je nach „Uhr startet" nur EINE der beiden Uhren; die andere lief unsichtbar weiter (der Voreinstellung 12 s). */
  const afterFirst = rules.firstAnswerAction === 'start_timer' && rules.actionTimer.enabled ? 'start_timer' : rules.firstAnswerAction === 'start_timer' ? 'none' : rules.firstAnswerAction;
  const expireOf = (m: 'none' | 'reveal' | 'next'): 'reveal' | 'next' => (m === 'next' ? 'next' : 'reveal');
  const expire = expireOf(rules.roundTimer.enabled ? rules.roundTimer.onExpire : rules.actionTimer.onExpire);
  const setExpire = (m: 'reveal' | 'next') => set({ roundTimer: { ...rules.roundTimer, onExpire: m }, actionTimer: { ...rules.actionTimer, onExpire: m } });
  const setAfterFirst = (v: 'none' | 'start_timer' | 'reveal' | 'next') => set(v === 'start_timer'
    ? { firstAnswerAction: 'start_timer', actionTimer: { ...rules.actionTimer, enabled: true, onExpire: expire } }
    : { firstAnswerAction: v, actionTimer: { ...rules.actionTimer, enabled: false } });
  const noClock = !rules.roundTimer.enabled && afterFirst !== 'start_timer';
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
          <label className="pe-check cg-ct-check">
            <input type="checkbox" checked={rules.speedBonus.enabled && rules.bonusTimer.enabled} onChange={(e) => set({ speedBonus: { ...rules.speedBonus, enabled: e.target.checked, maxPoints: rules.speedBonus.maxPoints || 500 }, bonusTimer: { ...rules.bonusTimer, enabled: e.target.checked } })} />
            <span>{t(`${S}.speed`)}</span>
          </label>
          {rules.speedBonus.enabled && rules.bonusTimer.enabled && (
            <>
              <NumberField label={t(`${S}.speedMax`)} value={rules.speedBonus.maxPoints} min={0} max={100_000} onChange={(n) => set({ speedBonus: { ...rules.speedBonus, maxPoints: n } })} />
              <NumberField label={t(`${S}.speedWindow`)} value={rules.bonusTimer.seconds} min={1} max={600} onChange={(n) => set({ bonusTimer: { ...rules.bonusTimer, seconds: n } })} unit={t(`${S}.sec`)} />
              {mode === 'live' && <Choice label={t(`${S}.speedFrom`)} value={rules.bonusTimer.startMode} onChange={(v) => set({ bonusTimer: { ...rules.bonusTimer, startMode: v } })} options={[
                { value: 'round_start', label: t(`${S}.speedFromQuestion`) },
                { value: 'first_answer', label: t(`${S}.speedFromFirst`) }
              ]} />}
            </>
          )}
          <NumberField label={t(`${S}.streak`)} value={rules.scoring.streakBaseBonus} min={0} max={100_000} onChange={(n) => score({ streakBaseBonus: n })} />
          {rules.scoring.streakBaseBonus > 0 && <NumberField label={t(`${S}.streakLimit`)} value={rules.scoring.streakLimit} min={1} max={200} onChange={(n) => score({ streakLimit: n })} />}
          <NumberField label={t(`${S}.wrong`)} value={rules.scoring.wrongAnswerPenalty} min={0} max={100_000} onChange={(n) => score({ wrongAnswerPenalty: n })} />
        </div>
      </fieldset>
    </>
  );
}

/** DAS FENSTER: Art, Reaktionen, Punkte — dann weiter zur Karte. */
export function ContestSetupModal({ initial, ownRules, classes, onNext, onClose, t }: {
  initial: ContestSettings;
  /** Die Klassen, die ich mit dieser Baza führe (Zawody für eine Klasse liegen in ihrem Bereich). */
  classes: readonly ClassChoice[];
  /** Eigene Regeln der Baza (Wpisy der Art `rules`). */
  ownRules: readonly { readonly id: string; readonly name: string; readonly rules: unknown }[];
  onNext: (s: ContestSettings) => void;
  onClose: () => void;
  t: T;
}) {
  const S = 'contest.setup';
  const [s, setS] = useState<ContestSettings>(initial);
  const [preset, setPreset] = useState('');
  const pickPreset = (id: string) => {
    setPreset(id);
    const own = ownRules.find((r) => `doc:${r.id}` === id);
    const rules = own !== undefined ? readRules(own.rules) : PRESETS.find((p) => p.id === id)?.rules;
    if (rules !== undefined) setS((was) => ({ ...was, rules }));
  };
  return (
    <Modal title={t(`${S}.title`)} onClose={onClose} wide>
      <form className="cg cg-ct-setup" data-contest-setup="" onSubmit={(e) => { e.preventDefault(); onNext({ ...s, title: titleOf(s.draft, t(`${S}.defaultTitle`)) }); }}>
        <SessionFields value={s.draft} onChange={(draft) => setS({ ...s, draft })} kinds={['contest']} classes={classes} join="fixed" own={false}
          titleData="contest-title" titlePlaceholder={t(`${S}.defaultTitle`)} />
        <fieldset className="wk-field cg-ct-modes">
          <legend>{t(`${S}.kind`)}</legend>
          {(['live', 'race'] as const).map((m) => (
            <label key={m} className={`cg-ct-mode${s.mode === m ? ' is-on' : ''}`} data-contest-mode={m}>
              <input type="radio" name="contest-mode" checked={s.mode === m} onChange={() => setS({ ...s, mode: m })} />
              <span><strong>{t(`${S}.mode.${m}`)}</strong><span className="cg-muted">{t(`${S}.mode.${m}Says`)}</span></span>
            </label>
          ))}
        </fieldset>
        <fieldset className="wk-field ct-themes" data-contest-themes="">
          <legend>{t(`${S}.look`)}</legend>
          {CONTEST_THEMES.map((th) => (
            <label key={th} className={`ct-themepick${s.theme === th ? ' is-on' : ''}`} data-contest-theme={th}>
              <input type="radio" name="contest-theme" checked={s.theme === th} onChange={() => setS({ ...s, theme: th })} />
              <ThemeSample theme={th} />
              <span><strong>{t(`contest.theme.${th}`)}</strong><span className="cg-muted">{t(`contest.theme.${th}Says`)}</span></span>
            </label>
          ))}
        </fieldset>
        {s.mode === 'race' && <NumberField label={t(`${S}.raceMinutes`)} value={s.raceMinutes} min={1} max={120} onChange={(n) => setS({ ...s, raceMinutes: n })} unit={t(`${S}.min`)} />}
        <label className="wk-field"><span>{t(`${S}.preset`)}</span>
          <select value={preset} onChange={(e) => pickPreset(e.target.value)} data-contest-preset="">
            <option value="">{t(`${S}.presetOwn`)}</option>
            {PRESETS.filter((p) => p.mode === 'simultaneous').map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
            {ownRules.map((r) => <option key={r.id} value={`doc:${r.id}`}>{r.name}</option>)}
          </select>
        </label>
        <RulesForm rules={s.rules} mode={s.mode} t={t} onChange={(rules) => { setPreset(''); setS({ ...s, rules }); }} />
        <div className="wk-actions">
          <button type="submit" className="wk-btn" data-contest-next="">{t(`${S}.toMap`)}</button>
          <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

/* -- Auf der Karte wählen ------------------------------------------------------------------------------------------------- */

export interface ContestPick {
  readonly enabled: boolean;
  readonly active: boolean;
  readonly begin: () => void;
  readonly lit: ReadonlySet<string> | null;
  readonly toggle: (place: string) => void;
  readonly bar: ReactNode;
  /** Das Fenster der Einstellungen (in einem Portal). */
  readonly modal: ReactNode;
}

/**
 * DIE WAHL DER TÜRME. `world`: die Karte, wie sie gezeigt wird (ihre Türme und Karten); `cards`: die Karten der Nauka (nur, was
 * der Computer beurteilt, zählt).
 */
export function useContestPick({ lib, me, world, cards, viewKey, enabled, t, onMade }: {
  lib: CogitaLibrary;
  me: Me | null;
  world: World;
  cards: readonly Card[];
  viewKey: string;
  enabled: boolean;
  t: T;
  onMade: (sessionId: string) => void;
}): ContestPick {
  const S = 'contest.pick';
  const [stage, setStage] = useState<'off' | 'setup' | 'map'>('off');
  const [settings, setSettings] = useState<ContestSettings>(() => ({ title: '', draft: draftFor(lib, { kind: 'contest' }), mode: 'live', rules: PRESETS.find((p) => p.id === 'sprint_race')?.rules ?? DEFAULT_RULES, raceMinutes: 10, theme: 'studio' }));
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [order, setOrder] = useState<ContestOrder>('tower');
  const [pick, setPick] = useState<'all' | 'each' | 'total'>('all');
  const [countText, setCountText] = useState('10');
  const countId = useId();
  const count = Math.min(MAX_QUESTIONS, Math.max(1, Math.floor(Number(countText)) || 1));
  const perTower = pick === 'each' ? count : null;
  const total = pick === 'total' ? count : null;
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const usable = useMemo(() => new Set(cards.filter(contestable).map((c) => c.key)), [cards]);
  const towerCards = (id: string): string[] => (world.places.get(id)?.cards ?? []).filter((k) => usable.has(k));
  const ordered = world.order.filter((id) => chosen.has(id));
  const seed = useMemo(() => Math.floor(Math.random() * 2 ** 31), [stage]); // eslint-disable-line react-hooks/exhaustive-deps
  const keys = contestCards(ordered.map((id) => ({ id, cards: towerCards(id) })), { order, perTower, total, seed });
  const withQuestions = world.order.filter((id) => towerCards(id).length > 0);

  const ownRules = lib.docs('rules').map((e) => ({ id: e.id, name: String(e.data.name ?? t(`${S}.ownRules`)), rules: e.data.rules }));
  /* 2026-12-06 — die Klassen für den gemeinsamen Teil des Fensters (dieselbe Liste wie überall: `myClasses`). */
  const [classes, setClasses] = useState<readonly ClassChoice[]>([]);
  useEffect(() => {
    if (stage !== 'setup' || me === null) return undefined;
    let alive = true;
    void myClasses(true, lib.libraryId).then((found) => { if (alive) setClasses(found); }, () => undefined);
    return () => { alive = false; };
  }, [stage, me, lib.libraryId]);
  const toggle = (id: string) => {
    if (towerCards(id).length === 0) { setNote(t(`${S}.noQuestions`, { name: world.places.get(id)?.label ?? id })); return; }
    setNote(null);
    setChosen((was) => { const next = new Set(was); if (next.has(id)) next.delete(id); else next.add(id); return next; });
  };

  const create = async () => {
    if (me === null || keys.length === 0) return;
    setBusy(true);
    setNote(null);
    try {
      const session = await createContest(lib, me, {
        areaId: areaOf(settings.draft), title: settings.title, mode: settings.mode, rules: settings.rules, theme: settings.theme,
        viewKey, towers: ordered, cards: keys, order, raceSeconds: settings.raceMinutes * 60, deliver: settings.draft.classId !== ''
      });
      setStage('off');
      setChosen(new Set());
      onMade(session.sessionId);
    } catch (e) {
      setNote(e instanceof Error ? e.message : t(`${S}.failed`));
    } finally {
      setBusy(false);
    }
  };

  const bar: ReactNode = stage !== 'map' ? null : (
    <section className="cg-wm-selbar cg-ct-bar" role="region" aria-label={t(`${S}.title`, { name: settings.title })} data-contest-pick={`${chosen.size}/${keys.length}`}>
      <p className="cg-wm-selhead"><strong>{t(`${S}.title`, { name: settings.title })}</strong></p>
      <p className="cg-wm-selcount" data-contest-count={keys.length}>{t(`${S}.counts`, { towers: chosen.size, questions: keys.length })}{keys.length >= MAX_QUESTIONS ? ` · ${t(`${S}.max`, { count: MAX_QUESTIONS })}` : ''}</p>
      <p className="cg-muted cg-wm-selhint">{t(`${S}.hint`)}</p>
      <div className="cg-ct-barrow">
        <label className="wk-field"><span>{t(`${S}.order`)}</span>
          <select value={order} onChange={(e) => setOrder(e.target.value as ContestOrder)} data-contest-order="">
            <option value="tower">{t(`${S}.orderTower`)}</option>
            <option value="random">{t(`${S}.orderRandom`)}</option>
            <option value="mixed">{t(`${S}.orderMixed`)}</option>
          </select>
        </label>
        <label className="wk-field"><span>{t(`${S}.pick`)}</span>
          <select value={pick} onChange={(e) => setPick(e.target.value as 'all' | 'each' | 'total')} data-contest-pickmode="">
            <option value="all">{t(`${S}.pickAll`)}</option>
            <option value="each">{t(`${S}.pickEach`)}</option>
            <option value="total">{t(`${S}.pickTotal`)}</option>
          </select>
        </label>
        {pick !== 'all' && (
          <label className="wk-field cg-ct-count"><span>{pick === 'each' ? t(`${S}.perTower`) : t(`${S}.totalCount`)}</span>
            <input type="number" min={1} max={MAX_QUESTIONS} step={1} inputMode="numeric" list={countId} value={countText}
              onChange={(e) => setCountText(e.target.value)} onBlur={() => setCountText(String(count))} data-contest-per="" />
            <datalist id={countId}>{[1, 2, 3, 5, 10, 15, 20, 30, 50].map((n) => <option key={n} value={n} />)}</datalist>
          </label>
        )}
      </div>
      {note !== null && <p className="wk-note cg-wm-selnote" role="status">{note}</p>}
      <div className="wk-actions cg-wm-selacts">
        <button type="button" className="wk-btn" disabled={busy || keys.length === 0 || me === null} onClick={() => void create()} data-contest-create="">{busy ? t(`${S}.creating`) : t(`${S}.create`)}</button>
        <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setStage('setup')} data-contest-back="">{t(`${S}.back`)}</button>
        <button type="button" className="wk-link-btn" disabled={busy} onClick={() => { setStage('off'); setNote(null); }} data-contest-cancel="">{t('common.cancel')}</button>
        <button type="button" className="wk-link-btn" onClick={() => setChosen(new Set(withQuestions))} data-contest-all="">{t(`${S}.all`)}</button>
        <button type="button" className="wk-link-btn" onClick={() => setChosen(new Set())} data-contest-none="">{t(`${S}.none`)}</button>
      </div>
    </section>
  );

  const modal: ReactNode = stage !== 'setup' ? null : (
    <ContestSetupModal t={t} initial={settings} ownRules={ownRules} classes={classes} onClose={() => setStage('off')}
      onNext={(s) => { setSettings(s); setStage('map'); }} />
  );

  return {
    enabled: enabled && me !== null,
    active: stage === 'map',
    begin: () => { setNote(null); setStage('setup'); },
    lit: stage === 'map' ? chosen : null,
    toggle,
    bar,
    modal
  };
}
