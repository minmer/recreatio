/**
 * 2026-12-25 — WHAT THE RENDERERS DID (documentation/CANTORIUM.md "Rendering tiers"): the instant preview (tier A, how long it took,
 * whether only the changed notes were rendered), the final render in the background (tiers B/C: kept or rendered now, how long),
 * the tier each edited note was rendered with, the quality gates that failed (splice, level, phasiness, formant — with the measured
 * value and the limit), the notes that fell back to the next tier because of a gate, and the notes that asked for tier C without
 * it (not installed, not allowed by the non-commercial switch, or failed). The track's default tier and the robot tuning live here,
 * and the loudness match of A/B. View.
 */

import { useT } from '../../../core/i18n';
import { Segment } from '../../../ui/Segment';
import { Switch } from '../../../ui/Switch';
import { WorkButton } from '../../../ui/WorkButton';
import { isEmpty } from '../../dsp/editList';
import { GATE_LIMITS } from '../../dsp/render/gates';
import type { Tier } from '../../dsp/types';
import type { EditorSnapshot } from './takeEditor';
import { valueText } from './words';

interface RenderProps {
  readonly snap: EditorSnapshot;
  readonly tierC: boolean;
  readonly match: boolean;
  readonly editable: boolean;
  /** A note as the editor names it (its syllable or its id). */
  readonly noteName: (id: string) => string;
  readonly onMatch: (on: boolean) => void;
  readonly onTrackTier: (tier: Tier | null) => void;
  readonly onHard: (on: boolean) => void;
  readonly onRender: () => Promise<void>;
}

const TIERS: readonly Tier[] = ['A', 'B', 'C'];

export function RenderPanel(p: RenderProps) {
  const t = useT();
  const { preview, final } = p.snap;
  const res = final.render?.result ?? null;
  const spans = res?.spans ?? preview.spans;
  const gates = (res?.gates ?? preview.gates).filter((g) => !g.ok);
  const counts = new Map<Tier, number>();
  for (const s of spans) if (s.note !== null) counts.set(s.tier, (counts.get(s.tier) ?? 0) + 1);
  const track = p.snap.present.track;
  const trackTier: 'auto' | Tier = track?.tier ?? 'auto';
  const unitOf = (gate: string) => (gate === 'formant' ? 'st' : 'db') as 'st' | 'db';
  return (
    <div className="ct-ed-render">
      <dl className="wk-facts ct-ed-render-facts">
        <div className="wk-fact">
          <dt>{t('cantoriumEdit.render.preview')}</dt>
          <dd data-state={preview.state}>
            {preview.state === 'ready'
              ? t(preview.incremental ? 'cantoriumEdit.render.previewPart' : 'cantoriumEdit.render.previewAll', { ms: Math.round(preview.ms) })
              : t(`cantoriumEdit.render.state.${preview.state}`)}
          </dd>
        </div>
        <div className="wk-fact">
          <dt>{t('cantoriumEdit.render.final')}</dt>
          <dd data-state={final.state}>
            {final.state === 'ready' && final.render !== null
              ? t(`cantoriumEdit.render.from.${final.render.from}`, { tier: t(`cantoriumEdit.tier.${final.render.tier}`), ms: Math.round(res?.ms ?? 0) })
              : t(`cantoriumEdit.render.state.${final.state}`)}
          </dd>
        </div>
        <div className="wk-fact">
          <dt>{t('cantoriumEdit.render.tiers')}</dt>
          <dd>
            {counts.size === 0
              ? t('cantoriumEdit.render.noNotes')
              : TIERS.filter((x) => counts.has(x)).map((x) => t('cantoriumEdit.render.tierCount', { tier: t(`cantoriumEdit.tier.${x}`), count: counts.get(x)! })).join(' · ')}
          </dd>
        </div>
        <div className="wk-fact">
          <dt>{t('cantoriumEdit.render.tierC')}</dt>
          <dd>{t(p.tierC ? 'cantoriumEdit.render.tierCReady' : 'cantoriumEdit.render.tierCMissing')}</dd>
        </div>
      </dl>
      {res !== null && res.fallbacks.length > 0 && (
        <>
          <h3 className="ct-ed-sub">{t('cantoriumEdit.render.fallbacks')}</h3>
          <ul className="ct-ed-render-list">
            {res.fallbacks.map((f, i) => (
              <li key={`${f.note}-${i}`}>
                {t('cantoriumEdit.render.fallback', { note: p.noteName(f.note), from: t(`cantoriumEdit.tier.${f.from}`), to: t(`cantoriumEdit.tier.${f.to}`), gate: t(`cantoriumEdit.gate.${f.gate}`) })}
              </li>
            ))}
          </ul>
        </>
      )}
      {res !== null && res.lowered.length > 0 && (
        <>
          <h3 className="ct-ed-sub">{t('cantoriumEdit.render.lowered')}</h3>
          <ul className="ct-ed-render-list">
            {res.lowered.map((l) => (
              <li key={l.note}>{t('cantoriumEdit.render.loweredOne', { note: p.noteName(l.note), want: t(`cantoriumEdit.tier.${l.want}`), got: t(`cantoriumEdit.tier.${l.got}`) })}</li>
            ))}
          </ul>
        </>
      )}
      {gates.length > 0 && (
        <>
          <h3 className="ct-ed-sub">{t('cantoriumEdit.render.gates')}</h3>
          <ul className="ct-ed-render-list">
            {gates.map((g, i) => (
              <li key={`${g.note}-${g.gate}-${i}`}>
                {t('cantoriumEdit.render.gateOne', {
                  note: p.noteName(g.note), gate: t(`cantoriumEdit.gate.${g.gate}`),
                  value: valueText(t, unitOf(g.gate), g.value), limit: valueText(t, unitOf(g.gate), GATE_LIMITS[g.gate])
                })}
              </li>
            ))}
          </ul>
        </>
      )}
      <div className="ct-ed-tier">
        <span>{t('cantoriumEdit.render.trackTier')}</span>
        <Segment<'auto' | Tier>
          now={trackTier}
          busy={!p.editable}
          options={[
            { value: 'auto', label: t('cantoriumEdit.note.tierAuto') },
            { value: 'A', label: t('cantoriumEdit.tier.A') },
            { value: 'B', label: t('cantoriumEdit.tier.B') },
            { value: 'C', label: t('cantoriumEdit.tier.C') }
          ]}
          onPick={(v) => p.onTrackTier(v === 'auto' ? null : v)}
        />
      </div>
      <Switch on={track?.hard === true} disabled={!p.editable} onChange={p.onHard} label={t('cantoriumEdit.render.hard')} note={t('cantoriumEdit.render.hardNote')} />
      <Switch on={p.match} onChange={p.onMatch} label={t('cantoriumEdit.render.match')} note={t('cantoriumEdit.render.matchNote')} />
      <div className="wk-actions">
        <WorkButton label={t('cantoriumEdit.render.now')} icon="refresh" disabled={isEmpty(p.snap.present) || final.state === 'busy'} run={p.onRender} />
      </div>
    </div>
  );
}
