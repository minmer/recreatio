/**
 * 2026-12-21 — DER EDITOR DES BAUSTEINS „VORBEREITETE SITZUNG" (`play.tsx`): wie viele Fragen und in welcher Folge, wer spielen darf, wie
 * gespielt wird (zusammen oder als Rennen, das Aussehen), was der Besucher selbst ändern darf — und die ganzen Regeln, dieselben wie bei
 * den Zawody (`RulesForm.tsx`). Woraus gefragt wird — die ganze Baza, eine Powtórka, Türme und einzelne Fragen — wählt `SourcePick.tsx`.
 * Die erste Änderung der Regeln schreibt `rules` und leert die Kurzformen `seconds` und `penalty`.
 */

import { useMemo } from 'react';

import { useT } from '../../core/i18n';
import { ThemeSample } from '../../cogita/contest/ContestBoard';
import { CONTEST_THEMES, readTheme } from '../../cogita/contest/contestModel';
import { Choice, NumberField, RulesForm } from '../../cogita/contest/RulesForm';
import { PLAY_CHANGES, playRules } from '../../cogita/play/playModel';
import { SourcePick } from '../../cogita/play/SourcePick';
import { describeRules } from '../../cogita/rules';
import type { EditorProps } from '../part';
import { playRead } from './play';
import '../../cogita/cogita.css';
import '../../cogita/play.css';

export function PlayEditor({ raw, onSet, busy }: Pick<EditorProps, 'raw' | 'onSet' | 'busy'>) {
  const t = useT();
  const E = 'pagePlay.edit';
  const c = useMemo(() => playRead(raw), [raw]);
  const rules = useMemo(() => playRules(c), [c]);
  const theme = readTheme(c.theme);
  return (
    <fieldset className="cg cg-quiz-edit" disabled={busy} data-play-edit="">
      <SourcePick config={c} busy={busy} onSet={onSet} />
      <div className="cg-ct-grid">
        <NumberField label={t(`${E}.count`)} value={c.count} min={1} max={200} onChange={(n) => onSet({ count: String(n) })} data="play-count" />
        <Choice label={t(`${E}.order`)} value={c.order} onChange={(v) => onSet({ order: v })} data="play-order" options={[{ value: 'shuffled', label: t(`${E}.shuffled`) }, { value: 'fixed', label: t(`${E}.fixed`) }]} />
        <Choice label={t(`${E}.modes`)} value={c.modes} onChange={(v) => onSet({ modes: v })} data="play-modes" options={[{ value: 'both', label: t(`${E}.both`) }, { value: 'alone', label: t(`${E}.alone`) }, { value: 'group', label: t(`${E}.group`) }]} />
        <Choice label={t(`${E}.mode`)} value={c.mode} onChange={(v) => onSet({ mode: v })} data="play-mode" options={[{ value: 'live', label: t(`${E}.live`) }, { value: 'race', label: t(`${E}.race`) }]} />
        {c.mode === 'race' && <NumberField label={t(`${E}.minutes`)} value={c.minutes} min={1} max={120} onChange={(n) => onSet({ minutes: String(n) })} />}
      </div>
      <fieldset className="wk-field cg-quiz-change">
        <legend>{t(`${E}.change`)}</legend>
        {PLAY_CHANGES.map((k) => (
          <label key={k} className="pe-check">
            <input type="checkbox" checked={c.change.includes(k)} data-play-change={k}
              onChange={(e) => onSet({ change: PLAY_CHANGES.filter((x) => (x === k ? e.target.checked : c.change.includes(x))).join(',') })} />
            <span>{t(`pagePlay.pick.${k}`)}</span>
          </label>
        ))}
      </fieldset>
      <details className="cg-quiz-rules" data-play-rules="">
        <summary>{t(`${E}.rules`)}</summary>
        <ul className="cg-muted">{describeRules(rules).map((l, i) => <li key={i}>{l}</li>)}</ul>
        <RulesForm rules={rules} mode={c.mode} t={t} onChange={(r) => onSet({ rules: JSON.stringify(r), seconds: '', penalty: '' })} />
      </details>
      {c.modes !== 'alone' && (
        <details className="cg-quiz-look">
          <summary>{t(`${E}.look`)}: {t(`contest.theme.${theme}`)}</summary>
          <div className="ct-themes">
            {CONTEST_THEMES.map((th) => (
              <label key={th} className={`ct-themepick${theme === th ? ' is-on' : ''}`} data-play-theme={th}>
                <input type="radio" name="play-theme" checked={theme === th} onChange={() => onSet({ theme: th })} />
                <ThemeSample theme={th} />
                <span><strong>{t(`contest.theme.${th}`)}</strong><span className="cg-muted">{t(`contest.theme.${th}Says`)}</span></span>
              </label>
            ))}
          </div>
        </details>
      )}
    </fieldset>
  );
}
