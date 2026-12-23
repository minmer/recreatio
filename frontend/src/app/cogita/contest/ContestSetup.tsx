/**
 * 2026-12-02 — ZAWODY ANLEGEN, AUS DEM MENÜ DER WELTKARTE (☰ → „Zawody…").
 *
 * <code>
 *   1. das Fenster      live (alle dieselbe Frage zur selben Zeit) oder Rennen (eigenes Tempo, gemeinsame Zeit); wie die Runde
 *                       reagiert (welche Uhr: ab der Frage, ab der ersten Antwort, keine; was die erste Antwort, was „alle haben
 *                       geantwortet", was das Ende der Uhr auslöst; weiter von selbst oder auf Knopfdruck); Punkte (für eine
 *                       richtige Antwort, die erste, Schnelligkeit, Serien, Abzug für falsche) — 2026-12-07: eigene Vorlagen des
 *                       Bereichs statt Voreinstellungen (`rulesTemplates.ts`), das Formular in `RulesForm.tsx`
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
import { askText } from '../../ui/dialogs';
import type { Card } from '../cardBasics';
import { NEW_RULES, type LiveRules } from '../rules';
import { areaTemplates, ownNamed, templateData, type RulesTemplate } from '../rulesTemplates';
import type { CogitaLibrary } from '../store';
import { myClasses } from '../classes/classes';
import { draftFor, SessionFields, type ClassChoice } from '../SessionForm';
import { clampJoinMinutes } from '../sessionLink';
import { areaOf, titleOf, type SessionDraft } from '../sessionDraft';
import type { World } from '../worldmap/wmTypes';
import { createContest } from './contestApi';
import { ThemeSample } from './ContestBoard';
import { CONTEST_THEMES, contestable, contestCards, MAX_QUESTIONS, readTheme, type ContestMode, type ContestOrder, type ContestTheme } from './contestModel';
import { NumberField, RulesForm } from './RulesForm';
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


/** 2026-12-07 — Art, Aussehen und Dauer eines Rennens aus einer Vorlage (was sie nicht sagt, bleibt, wie es war). */
function fromTemplate(was: ContestSettings, tpl: RulesTemplate): ContestSettings {
  const c = tpl.contest;
  const mode: ContestMode = c?.mode === 'race' ? 'race' : c?.mode === 'live' ? 'live' : was.mode;
  const minutes = typeof c?.raceMinutes === 'number' && Number.isFinite(c.raceMinutes) ? Math.max(1, Math.min(120, Math.round(c.raceMinutes))) : was.raceMinutes;
  return { ...was, rules: tpl.rules, mode, theme: c?.theme === undefined ? was.theme : readTheme(c.theme), raceMinutes: minutes };
}

/**
 * DAS FENSTER: Art, Reaktionen, Punkte — dann weiter zur Karte. 2026-12-07 — statt fertiger Voreinstellungen VORLAGEN: die eigenen dieser
 * Baza und die jeder Baza wiedzy desselben Bereichs (`rulesTemplates.ts`); was man einstellt, speichert man als Vorlage (neu oder über
 * eine eigene gleichnamige / die gewählte eigene).
 */
export function ContestSetupModal({ initial, templates, writes, onSaveTemplate, classes, onNext, onClose, t }: {
  initial: ContestSettings;
  /** Die Klassen, die ich mit dieser Baza führe (Zawody für eine Klasse liegen in ihrem Bereich). */
  classes: readonly ClassChoice[];
  /** Die Vorlagen des Bereichs — `null`: werden noch gelesen. */
  templates: readonly RulesTemplate[] | null;
  /** Darf in dieser Baza gespeichert werden (Vorlagen liegen in der Baza). */
  writes: boolean;
  /** Speichert eine Vorlage (`id`: eine eigene überschreiben) und gibt ihre Kennung zurück. */
  onSaveTemplate: (name: string, s: ContestSettings, id?: string) => Promise<string>;
  onNext: (s: ContestSettings) => void;
  onClose: () => void;
  t: T;
}) {
  const S = 'contest.setup';
  const R = 'contestRules.templates';
  const [s, setS] = useState<ContestSettings>(initial);
  const [picked, setPicked] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [said, setSaid] = useState<string | null>(null);
  const list = templates ?? [];
  const pick = (id: string) => {
    setPicked(id);
    setSaid(null);
    if (id === '') return;
    if (id === 'default') { setS((was) => ({ ...was, rules: NEW_RULES })); return; }
    const tpl = list.find((x) => x.id === id);
    if (tpl === undefined) return;
    setS((was) => fromTemplate(was, tpl));
    if (tpl.own) setName(tpl.name);
  };
  /* Je Baza eine Gruppe: zuerst die eigene, dann die anderen des Bereichs. */
  const groups = [...new Map(list.map((x) => [x.libraryId, x.baseName] as const))].map(([libraryId, baseName]) => ({ libraryId, baseName, items: list.filter((x) => x.libraryId === libraryId) }));
  const label = (x: RulesTemplate) => x.name || t(`${R}.unnamed`);
  /* Eine eigene Vorlage gleichen Namens wird (nach Rückfrage) überschrieben, sonst entsteht eine neue. */
  const target = ownNamed(list, name);
  const save = async () => {
    const n = name.trim();
    if (n === '' || busy) return;
    if (target !== undefined && !(await askText(t(`${R}.askOverwrite`, { name: n })))) return;
    setBusy(true);
    setSaid(null);
    try {
      const id = await onSaveTemplate(n, s, target?.id);
      setPicked(id);
      setSaid(target === undefined ? t(`${R}.saved`, { name: n }) : t(`${R}.overwritten`, { name: n }));
    } catch (e) {
      setSaid(e instanceof Error ? e.message : t(`${R}.failed`));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal title={t(`${S}.title`)} onClose={onClose} wide>
      <form className="cg cg-ct-setup" data-contest-setup="" onSubmit={(e) => { e.preventDefault(); onNext({ ...s, title: titleOf(s.draft, t(`${S}.defaultTitle`)) }); }}>
        <SessionFields value={s.draft} onChange={(draft) => setS({ ...s, draft })} kinds={['contest']} classes={classes} join="fixed" own={false} lifetime
          titleData="contest-title" titlePlaceholder={t(`${S}.defaultTitle`)} />
        <label className="wk-field"><span>{t(`${R}.pick`)}</span>
          <select value={picked} onChange={(e) => pick(e.target.value)} data-contest-template="" disabled={templates === null && list.length === 0}>
            <option value="">{templates === null ? t(`${R}.loading`) : t(`${R}.current`)}</option>
            <option value="default">{t(`${R}.standard`)}</option>
            {groups.map((g) => (
              <optgroup key={g.libraryId} label={g.baseName === '' ? t(`${R}.thisBase`) : t(`${R}.otherBase`, { name: g.baseName })}>
                {g.items.map((x) => <option key={x.id} value={x.id}>{label(x)}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {templates !== null && list.length === 0 && <p className="cg-muted">{t(`${R}.none`)}</p>}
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
        <RulesForm rules={s.rules} mode={s.mode} t={t} onChange={(rules) => setS({ ...s, rules })} />
        <fieldset className="cg-ct-group" data-contest-save-template="">
          <legend>{t(`${R}.saveTitle`)}</legend>
          {writes ? (
            <div className="cg-row">
              <label className="wk-field"><span>{t(`${R}.name`)}</span>
                <input value={name} maxLength={80} onChange={(e) => { setName(e.target.value); setSaid(null); }} placeholder={t(`${R}.namePlaceholder`)} data-contest-template-name=""
                  onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void save(); } }} />
              </label>
              <button type="button" className="wk-btn wk-btn-line" disabled={busy || name.trim() === ''} onClick={() => void save()} data-contest-template-save="">
                {busy ? t('common.saving') : target === undefined ? t(`${R}.save`) : t(`${R}.overwrite`)}
              </button>
            </div>
          ) : <p className="cg-muted">{t(`${R}.readOnly`)}</p>}
          <p className="cg-muted">{t(`${R}.saveSays`)}</p>
          {said !== null && <p className="wk-note" role="status">{said}</p>}
        </fieldset>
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
  const [settings, setSettings] = useState<ContestSettings>(() => ({ title: '', draft: draftFor(lib, { kind: 'contest' }), mode: 'live', rules: NEW_RULES, raceMinutes: 10, theme: 'studio' }));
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

  /* 2026-12-07 — die Vorlagen des ganzen Bereichs (diese Baza und jede andere lesbare Baza wiedzy desselben Bereichs), beim Öffnen des Fensters gelesen. */
  const [templates, setTemplates] = useState<readonly RulesTemplate[] | null>(null);
  const [templatesTick, setTemplatesTick] = useState(0);
  useEffect(() => {
    if (stage !== 'setup') return undefined;
    let alive = true;
    void areaTemplates(me, lib).then((found) => { if (alive) setTemplates(found); }, () => { if (alive) setTemplates([]); });
    return () => { alive = false; };
  }, [stage, me, lib, templatesTick]);
  const saveTemplate = async (name: string, s: ContestSettings, id?: string): Promise<string> => {
    const was = id === undefined ? undefined : lib.docs('rules').find((e) => e.id === id)?.data;
    const made = await lib.saveDoc('rules', templateData(was, name, s.rules, { mode: s.mode, theme: s.theme, raceMinutes: s.raceMinutes }), id);
    setTemplatesTick((n) => n + 1);
    return made.id;
  };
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
        viewKey, towers: ordered, cards: keys, order, raceSeconds: settings.raceMinutes * 60, deliver: settings.draft.classId !== '',
        joinMinutes: clampJoinMinutes(settings.draft.joinMinutes)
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
    <ContestSetupModal t={t} initial={settings} templates={templates} writes={lib.writes} onSaveTemplate={saveTemplate} classes={classes} onClose={() => setStage('off')}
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
