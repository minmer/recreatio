/**
 * 2026-11-04 (Prompt 15) — DIE ABSTÄNDE DER WIEDERHOLUNGEN EINSTELLEN (`spacing.ts`): drei Namen („Standard", „Lżej",
 * „Raz i gotowe") und „Zaawansowane" mit beiden Werten genau. Derselbe Baustein für den Bereich (Ustawienia der Baza)
 * und für den Lernenden selbst (Nauka: die Zeile „Powtórki: …" und „Zmień").
 */

import { useEffect, useId, useState } from 'react';

import { tFor } from '../core/i18n';
import { IMPLIED_DEFAULTS, impliedDoc, learnerImpliedOff, readImplied } from './implied';
import type { Spacing } from './knowness';
import { baseLang, spacingWords, type SpacingWords } from './lang';
import type { Learner } from './learn';
import {
  DEFAULT_STACK, effectiveFor, effectiveStackFor, STACK_MAX, STACK_MIN, STACK_PRESETS, FIRST_MAX, FIRST_MIN, GROWTH_MAX, GROWTH_MIN, PRESET_SPACING, presetOf, readSpacing, SPACING_PRESETS, SPACING_UNITS, UNIT_MS, unitOf,
  type SpacingUnit
} from './spacing';
import type { CogitaLibrary } from './store';
import { Marker } from '../ui/useMarker';

/** Eine Änderung beim Lernenden ablegen: solange sie läuft, ist die Wahl gesperrt; ein Fehler bleibt still. */
function useKeeper(): { busy: boolean; keeping: (job: Promise<unknown>) => void } {
  const [busy, setBusy] = useState(false);
  return { busy, keeping: (job) => { setBusy(true); void job.catch(() => undefined).finally(() => setBusy(false)); } };
}

/** Ein Abstand in Worten: „15 minut", „1 rok". */
function durationText(ms: number, W: SpacingWords): string {
  const { amount, unit } = unitOf(ms);
  return `${amount} ${amount === 1 ? W.unitOne[unit] : W.unit[unit]}`;
}

/** Der Name einer Einstellung — ein Preset oder „własne" mit den Werten. */
function spacingName(sp: Spacing, W: SpacingWords): string {
  const p = presetOf(sp);
  return p === null ? `${W.custom} (${W.summary(durationText(sp.first, W), sp.growth)})` : W.preset[p];
}

/** Die Wahl: Namen, und darunter „Zaawansowane". */
function SpacingPicker({ value, onChange, disabled = false, W }: { value: Spacing; onChange: (sp: Spacing) => void; disabled?: boolean; W: SpacingWords }) {
  const name = useId();
  const chosen = presetOf(value);
  const start = unitOf(value.first);
  const [amount, setAmount] = useState(String(start.amount));
  const [unit, setUnit] = useState<SpacingUnit>(start.unit);
  const [growth, setGrowth] = useState(String(value.growth));
  useEffect(() => {
    const u = unitOf(value.first);
    setAmount(String(u.amount));
    setUnit(u.unit);
    setGrowth(String(value.growth));
  }, [value.first, value.growth]);
  const exact = readSpacing({ first: Number(amount.replace(',', '.')) * UNIT_MS[unit], growth: Number(growth.replace(',', '.')) });
  const valid = exact !== undefined && Number(amount.replace(',', '.')) > 0;
  return (
    <div className="cg" data-spacing-picker={chosen ?? 'custom'}>
      {SPACING_PRESETS.map((p) => (
        <label key={p} className="pe-check">
          <input type="radio" name={name} checked={chosen === p} disabled={disabled} onChange={() => onChange(PRESET_SPACING[p])} data-spacing-preset={p} />
          <span><strong>{W.preset[p]}</strong> — {W.presetSays[p]}</span>
        </label>
      ))}
      <details open={chosen === null}>
        <summary>{W.advanced}{chosen === null ? ` · ${W.summary(durationText(value.first, W), value.growth)}` : ''}</summary>
        <div className="cg-row">
          <label className="wk-field">
            <span>{W.first}</span>
            <input type="number" inputMode="decimal" min={0} step="any" value={amount} disabled={disabled} onChange={(e) => setAmount(e.target.value)} data-spacing-first="" />
          </label>
          <label className="wk-field">
            <span>&nbsp;</span>
            <select value={unit} disabled={disabled} onChange={(e) => setUnit(e.target.value as SpacingUnit)} data-spacing-unit="">
              {SPACING_UNITS.map((u) => <option key={u} value={u}>{W.unit[u]}</option>)}
            </select>
          </label>
          <label className="wk-field">
            <span>{W.growth}</span>
            <input type="number" inputMode="decimal" min={GROWTH_MIN} max={GROWTH_MAX} step="any" value={growth} disabled={disabled} onChange={(e) => setGrowth(e.target.value)} data-spacing-growth="" />
          </label>
        </div>
        <p className="cg-muted">{W.first}: {W.firstSays} ({durationText(FIRST_MIN, W)} – {durationText(FIRST_MAX, W)})</p>
        <p className="cg-muted">{W.growth}: {W.growthSays}</p>
        <button type="button" className="wk-btn" disabled={disabled || !valid} onClick={() => { if (exact !== undefined) onChange(exact); }} data-spacing-apply="">{W.apply}</button>
      </details>
    </div>
  );
}

/**
 * FÜR DEN LERNENDEN, wo Wiederholungen beginnen: „Powtórki: Raz i gotowe · Zmień" — darunter, aufgeklappt, die Wahl (oder,
 * vom Bereich festgelegt, warum es nicht geht).
 */
export function SpacingLine({ lib, learner }: { lib: CogitaLibrary; learner: Learner | null }) {
  const W = spacingWords(baseLang(lib));
  const [open, setOpen] = useState(false);
  const { busy, keeping } = useKeeper();
  const eff = effectiveFor(lib, learner);
  const area = lib.settings().spacing;
  const from = eff.from === 'own' ? W.fromOwn : eff.from === 'area' ? W.fromArea : W.fromDefault;
  const keep = (sp: Spacing | null) => {
    if (learner === null) return;
    keeping(learner.keepSpacing(sp));
  };
  return (
    <div className="cg" data-spacing-line={presetOf(eff.spacing) ?? 'custom'} data-spacing-from={eff.from}>
      <span className="cg-muted">
        {W.line(spacingName(eff.spacing, W))} <span>({from})</span>{' '}
        {learner !== null && <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)} data-spacing-change="">{open ? W.close : W.change}</button>}
      </span>
      {open && learner !== null && (
        <section className="cg-card" data-spacing-own="">
          <h3>{W.title}</h3>
          {!eff.changeable ? <p className="cg-muted">{W.locked}</p> : (
            <>
              <SpacingPicker value={eff.spacing} onChange={(sp) => keep(sp)} disabled={busy} W={W} />
              {eff.from === 'own' && (
                <button type="button" className="wk-link-btn" disabled={busy} onClick={() => keep(null)} data-spacing-reset="">{area === undefined ? W.useDefault : W.useArea}</button>
              )}
              <p className="cg-muted">{W.recompute}</p>
            </>
          )}
          {/* 2026-11-05 — und wie viele Karten eine Wiederholung zugleich hat. */}
          <StackChoice lib={lib} learner={learner} />
          {/* 2026-12-04 — und ob übersprungen wird, was aus schwereren Antworten folgt (nur, wenn die Baza es eingeschaltet hat). */}
          <ImpliedChoice lib={lib} learner={learner} />
        </section>
      )}
    </div>
  );
}

/**
 * 2026-11-05 — DIE KURZE WAHL im Baustein „Krajobraz": „Jak często pytać: Częściej · Standard · Lżej · Raz i gotowe · Inne…",
 * darunter in einem Satz, was die gewählte tut. Nur wenn der Lernende es darf — hat der Bereich es festgelegt, steht nur
 * da, was gilt. Gespeichert wie in `SpacingLine` (`learner.keepSpacing`): für diese Baza, überall.
 */
export function SpacingChoice({ lib, learner }: { lib: CogitaLibrary; learner: Learner | null }) {
  const W = spacingWords(baseLang(lib));
  const [open, setOpen] = useState(false);
  const { busy, keeping } = useKeeper();
  if (learner === null) return null;
  const eff = effectiveFor(lib, learner);
  const chosen = presetOf(eff.spacing);
  if (!eff.changeable) {
    return <p className="cg-muted" data-spacing-choice="locked">{W.line(spacingName(eff.spacing, W))} <span>({W.fromArea})</span></p>;
  }
  const area = lib.settings().spacing;
  const from = eff.from === 'own' ? null : eff.from === 'area' ? W.fromArea : W.fromDefault;
  const keep = (sp: Spacing | null) => {
    keeping(learner.keepSpacing(sp));
  };
  return (
    <div className="cg-spacing-choice" data-spacing-choice={chosen ?? 'custom'} data-spacing-from={eff.from}>
      <div className="cg-row">
        <span className="cg-muted">{W.ask}:</span>
        <span className="cg-subtabs mo-bar" role="radiogroup" aria-label={W.ask}>
          {SPACING_PRESETS.map((p) => (
            <button key={p} type="button" role="radio" aria-checked={chosen === p} className={chosen === p ? 'is-on' : ''} disabled={busy}
              onClick={() => { if (chosen !== p) keep(PRESET_SPACING[p]); }} data-spacing-preset={p}>{W.preset[p]}</button>
          ))}
          <button type="button" className={chosen === null ? 'is-on' : ''} aria-expanded={open} onClick={() => setOpen(!open)} data-spacing-other="">{chosen === null ? W.custom : W.other}</button>
          <Marker on={chosen} kind="subtabs" />
        </span>
      </div>
      <p className="cg-muted">
        {chosen === null ? W.summary(durationText(eff.spacing.first, W), eff.spacing.growth) : W.presetSays[chosen]}
        {from !== null && <> <span>({from})</span></>}
      </p>
      {open && (
        <section className="cg-card" data-spacing-own="">
          <SpacingPicker value={eff.spacing} onChange={(sp) => keep(sp)} disabled={busy} W={W} />
          {eff.from === 'own' && (
            <button type="button" className="wk-link-btn" disabled={busy} onClick={() => keep(null)} data-spacing-reset="">{area === undefined ? W.useDefault : W.useArea}</button>
          )}
          <p className="cg-muted">{W.choiceSays} {W.recompute}</p>
        </section>
      )}
    </div>
  );
}

/** FÜR DEN BEREICH (Ustawienia der Baza): die Abstände für alle — und ob die Lernenden sie für sich ändern dürfen. */
export function AreaSpacingSettings({ lib, busy, onSave }: { lib: CogitaLibrary; busy: boolean; onSave: (spacing: unknown) => void }) {
  const W = spacingWords(baseLang(lib));
  const area = lib.settings().spacing;
  const value: Spacing = area ?? PRESET_SPACING.standard;
  const locked = area?.locked === true;
  return (
    <section className="cg-card" data-settings-spacing={area === undefined ? 'none' : presetOf(area) ?? 'custom'}>
      <h3>{W.areaTitle}</h3>
      <p className="cg-muted">{W.areaSays}</p>
      {area === undefined && <p className="cg-muted">{W.areaNone}</p>}
      <SpacingPicker value={value} disabled={busy} W={W} onChange={(sp) => onSave({ first: sp.first, growth: sp.growth, locked })} />
      <label className="pe-check">
        <input type="checkbox" checked={!locked} disabled={busy} onChange={(e) => onSave({ first: value.first, growth: value.growth, locked: !e.target.checked })} data-spacing-may-change="" />
        <span>{W.mayChange}</span>
      </label>
      {area !== undefined && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => onSave(undefined)} data-spacing-clear="">{W.areaClear}</button>}
      <p className="cg-muted">{W.recompute}</p>
    </section>
  );
}

/* -- 2026-11-05: wie viele Karten auf einmal ------------------------------------------------------------------- */

/** Eine Zahl zwischen den Grenzen eingeben und übernehmen (für „Inna liczba"). */
function StackNumber({ value, disabled, apply, onApply }: { value: number; disabled: boolean; apply: string; onApply: (n: number) => void }) {
  const [text, setText] = useState(String(value));
  useEffect(() => { setText(String(value)); }, [value]);
  const n = Number(text);
  const ok = Number.isFinite(n) && n >= STACK_MIN && n <= STACK_MAX;
  return (
    <span className="cg-row">
      <input type="number" inputMode="numeric" min={STACK_MIN} max={STACK_MAX} step={1} value={text} disabled={disabled} onChange={(e) => setText(e.target.value)} className="cg-stack-input" data-stack-number="" />
      <button type="button" className="wk-btn wk-btn-line is-small" disabled={disabled || !ok} onClick={() => onApply(n)} data-stack-apply="">{apply}</button>
    </span>
  );
}

/**
 * DER LERNENDE: „Ile kart naraz: 10 · 15 · 20 · 30 · Inna liczba" — wie viele Karten eine Wiederholung zugleich hat
 * (`spacing.ts`, Stapel). Nur wenn er darf; sonst steht da, was gilt.
 */
export function StackChoice({ lib, learner }: { lib: CogitaLibrary; learner: Learner | null }) {
  const W = spacingWords(baseLang(lib));
  const [open, setOpen] = useState(false);
  const { busy, keeping } = useKeeper();
  if (learner === null) return null;
  const eff = effectiveStackFor(lib, learner);
  if (!eff.changeable) return <p className="cg-muted" data-stack-choice="locked">{W.stackAsk}: {eff.size} <span>({W.fromArea})</span></p>;
  const keep = (n: number | null) => {
    keeping(learner.keepStack(n));
  };
  const preset = STACK_PRESETS.includes(eff.size);
  const from = eff.from === 'own' ? null : eff.from === 'area' ? W.fromArea : W.fromDefault;
  return (
    <div className="cg-spacing-choice" data-stack-choice={eff.size} data-stack-from={eff.from}>
      <div className="cg-row">
        <span className="cg-muted">{W.stackAsk}:</span>
        <span className="cg-subtabs mo-bar" role="radiogroup" aria-label={W.stackAsk}>
          {STACK_PRESETS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={eff.size === n} className={eff.size === n ? 'is-on' : ''} disabled={busy}
              onClick={() => { if (eff.size !== n) keep(n); }} data-stack-preset={n}>{n}</button>
          ))}
          <button type="button" className={preset ? '' : 'is-on'} aria-expanded={open} onClick={() => setOpen(!open)} data-stack-other="">{preset ? W.stackOther : `${eff.size}`}</button>
          <Marker on={eff.size} kind="subtabs" />
        </span>
      </div>
      <p className="cg-muted">{W.stackSays(eff.size)}{from !== null && <> <span>({from})</span></>}</p>
      {open && (
        <div className="cg-row" data-stack-own="">
          <StackNumber value={eff.size} disabled={busy} apply={W.apply} onApply={(n) => { keep(n); setOpen(false); }} />
          {eff.from === 'own' && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => keep(null)} data-stack-reset="">{lib.settings().stack === undefined ? W.useDefault : W.useArea}</button>}
        </div>
      )}
    </div>
  );
}

/** DER BEREICH (Ustawienia der Baza): wie viele Karten eine Wiederholung zugleich hat — und ob die Lernenden es ändern dürfen. */
export function AreaStackSettings({ lib, busy, onSave }: { lib: CogitaLibrary; busy: boolean; onSave: (stack: unknown) => void }) {
  const W = spacingWords(baseLang(lib));
  const area = lib.settings().stack;
  const size = area?.size ?? DEFAULT_STACK;
  const locked = area?.locked === true;
  return (
    <section className="cg-card" data-settings-stack={area === undefined ? 'none' : area.size}>
      <h3>{W.stackAreaTitle}</h3>
      <p className="cg-muted">{W.stackSays(size)}</p>
      <div className="cg-row">
        <span className="cg-subtabs mo-bar" role="radiogroup" aria-label={W.stackAsk}>
          {STACK_PRESETS.map((n) => (
            <button key={n} type="button" role="radio" aria-checked={size === n} className={size === n ? 'is-on' : ''} disabled={busy} onClick={() => onSave({ size: n, locked })} data-stack-area-preset={n}>{n}</button>
          ))}
          <Marker on={size} kind="subtabs" />
        </span>
        <StackNumber value={size} disabled={busy} apply={W.apply} onApply={(n) => onSave({ size: n, locked })} />
      </div>
      <label className="pe-check">
        <input type="checkbox" checked={!locked} disabled={busy} onChange={(e) => onSave({ size, locked: !e.target.checked })} data-stack-may-change="" />
        <span>{W.stackMayChange}</span>
      </label>
      {area !== undefined && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => onSave(undefined)} data-stack-clear="">{W.stackAreaClear}</button>}
    </section>
  );
}

/* -- 2026-12-04: Mitgewusst (`implied.ts`) ------------------------------------------------------------------------------ */

/**
 * DER LERNENDE: „Überspringen, was aus schwereren Antworten folgt" — nur wenn die Baza es eingeschaltet hat; er kann es für sich
 * ausschalten (Wert `~implied.off`, wie `~spacing.*`), dann wird alles wieder nach seinen eigenen Antworten gefragt.
 */
export function ImpliedChoice({ lib, learner }: { lib: CogitaLibrary; learner: Learner | null }) {
  const t = tFor(baseLang(lib));
  const { busy, keeping } = useKeeper();
  if (learner === null || lib.settings().implied?.on !== true) return null;
  const off = learnerImpliedOff(learner.progress.values);
  return (
    <div className="cg-spacing-choice" data-implied-choice={off ? 'off' : 'on'}>
      <label className="pe-check">
        <input type="checkbox" checked={!off} disabled={busy} onChange={(e) => keeping(learner.keepImpliedOff(!e.target.checked))} data-implied-toggle="" />
        <span>{t('cogitaLearn.implied.toggle')}</span>
      </label>
      <p className="cg-muted">{off ? t('cogitaLearn.implied.saysOff') : t('cogitaLearn.implied.saysOn')}</p>
    </div>
  );
}

/** Eine Zahl 0–1 als Prozent eingeben (für die Einstellung der Baza). */
function ShareInput({ label, value, disabled, onSave, name }: { label: string; value: number; disabled: boolean; onSave: (v: number) => void; name: string }) {
  const [text, setText] = useState(String(Math.round(value * 100)));
  useEffect(() => { setText(String(Math.round(value * 100))); }, [value]);
  const n = Number(text.replace(',', '.'));
  const ok = Number.isFinite(n) && n >= 0 && n <= 100;
  return (
    <label className="wk-field">
      <span>{label}</span>
      <input type="number" inputMode="decimal" min={0} max={100} step="any" value={text} disabled={disabled} className="cg-stack-input"
        onChange={(e) => setText(e.target.value)} onBlur={() => { if (ok && Math.abs(n / 100 - value) > 1e-9) onSave(n / 100); }} data-implied-number={name} />
    </label>
  );
}

/** DER BEREICH (Ustawienia der Baza): Mitgewusst an/aus, Gewicht, Abfall je Schritt, Schwelle, Stichprobe, Gutschrift in der Einstufung. */
export function AreaImpliedSettings({ lib, busy, onSave }: { lib: CogitaLibrary; busy: boolean; onSave: (implied: unknown) => void }) {
  const t = tFor(baseLang(lib));
  const raw = lib.settingsEntry()?.data.implied;
  const kept = impliedDoc(raw) ?? {};
  const s = readImplied(raw) ?? IMPLIED_DEFAULTS;
  const put = (patch: Record<string, unknown>) => onSave({ ...kept, ...patch });
  return (
    <section className="cg-card" data-settings-implied={s.on ? 'on' : 'off'}>
      <h3>{t('cogitaLearn.implied.areaTitle')}</h3>
      <p className="cg-muted">{t('cogitaLearn.implied.areaSays')}</p>
      <label className="pe-check">
        <input type="checkbox" checked={s.on} disabled={busy} onChange={(e) => put({ on: e.target.checked })} data-implied-on="" />
        <span>{t('cogitaLearn.implied.areaOn')}</span>
      </label>
      {s.on && (
        <>
          <div className="cg-row">
            <ShareInput name="weight" label={t('cogitaLearn.implied.weight')} value={s.weight} disabled={busy} onSave={(v) => put({ weight: v })} />
            <ShareInput name="decay" label={t('cogitaLearn.implied.decay')} value={s.decay} disabled={busy} onSave={(v) => put({ decay: v })} />
            <ShareInput name="threshold" label={t('cogitaLearn.implied.threshold')} value={s.threshold} disabled={busy} onSave={(v) => put({ threshold: v })} />
            <ShareInput name="spotCheck" label={t('cogitaLearn.implied.spotCheck')} value={s.spotCheck} disabled={busy} onSave={(v) => put({ spotCheck: v })} />
          </div>
          <label className="pe-check">
            <input type="checkbox" checked={s.placement} disabled={busy} onChange={(e) => put({ placement: e.target.checked })} data-implied-placement="" />
            <span>{t('cogitaLearn.implied.placement')}</span>
          </label>
          <p className="cg-muted">{t('cogitaLearn.implied.areaHow')}</p>
        </>
      )}
      {raw !== undefined && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => onSave(undefined)} data-implied-clear="">{t('cogitaLearn.implied.areaClear')}</button>}
    </section>
  );
}
