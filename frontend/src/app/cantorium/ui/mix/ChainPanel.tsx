/**
 * 2026-12-25 — THE CHAIN OF ONE TRACK, OPENED (documentation/CANTORIUM.md §6.1, §6.2): every part of `TrackChain` in the order the
 * chain runs — high-pass, clicks and plosives, denoise (the chain's spectral gating from the room tone, or — opt-in, when installed
 * and allowed — the DeepFilterNet3 model with a solo preview of both), breaths, de-esser, leveling, EQ (preset by role and the bands),
 * the two compressor stages, saturation, the sends; vocal percussion (grid %, transient shaper, kick) and the bass's sub-octave layer
 * where the role has them. Each part says what it did in the last mix (`TrackStats`). "Resetuj do domyślnych" puts the role's
 * defaults back. Every change goes up as a whole new chain; the mixer mixes again.
 */

import { useT, type T } from '../../../core/i18n';
import { Segment } from '../../../ui/Segment';
import { EQ_PRESETS } from '../../dsp/mix/eq';
import type { TrackStats } from '../../dsp/mix/chain';
import type { EqBand, TrackChain } from '../../dsp/mix/types';
import type { TrackRole } from '../../dsp/types';
import { Section, Slider } from './controls';
import { SEND_OFF, setPath, usesDenoiseModel } from './chainEdit';
import { cutText, dbText, hzText, msText, pctText, plainText, ratioText } from './mixWords';

export interface DenoiseModelState {
  /** Installed and allowed on this device. */
  readonly available: boolean;
  readonly running: boolean;
  /** The largest cut it made on the voice (dB), once it ran. */
  readonly voiceCutDb: number | null;
  readonly error: string | null;
}

const ROLES: readonly TrackRole[] = ['lead', 'harmony', 'bass', 'vp', 'double', 'extra'];
const BAND_TYPES: readonly EqBand['type'][] = ['peak', 'lowshelf', 'highshelf', 'highpass', 'lowpass'];
const GRIDS: readonly number[] = [1, 0.5, 0.25, 1 / 3, 1 / 6];

function sendShown(t: T, db: number): string { return db <= SEND_OFF ? t('cantoriumMix.unit.dbOff') : dbText(t, db); }

export function ChainPanel({ name, chain, stats, defaults, hasGrid, onChange, onReset, model, onModel, onPreview }: {
  name: string;
  chain: TrackChain;
  stats: TrackStats | null;
  /** The role's defaults (for double-click resets of single values). */
  defaults: TrackChain;
  /** The session has a score: its beats make the grid the VP is moved toward (a free session has none). */
  hasGrid: boolean;
  onChange: (next: TrackChain) => void;
  onReset: () => void;
  model: DenoiseModelState;
  onModel: (on: boolean) => void;
  onPreview: (kind: 'model' | 'gating') => void;
}) {
  const t = useT();
  const set = (path: readonly (string | number)[], v: unknown) => onChange(setPath(chain, path, v));
  const on = (path: readonly (string | number)[]) => (v: boolean) => set([...path, 'on'], v);
  const modelOn = usesDenoiseModel(chain) && model.available;
  const st = stats;

  const denoiseDid = st === null ? null : modelOn
    ? (model.voiceCutDb === null ? null : t('cantoriumMix.did.denoiseModel', { db: cutText(t, model.voiceCutDb) }))
    : st.denoise === 'off' ? null : t(`cantoriumMix.did.denoise.${st.denoise}`);

  return (
    <div className="ct-mx-chain" data-ct-mx-chain={name}>
      <div className="ct-mx-chain-head">
        <h3 className="ct-mx-chain-title">{t('cantoriumMix.chain.title', { name })}</h3>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onReset} data-ct-mx-reset="">{t('cantoriumMix.chain.reset')}</button>
      </div>
      <div className="ct-mx-sections">
        <Section title={t('cantoriumMix.part.highpass')} on={chain.highpass.on} onToggle={on(['highpass'])}>
          <Slider label={t('cantoriumMix.field.frequency')} value={chain.highpass.hz} min={20} max={300} step={1} shown={hzText(t, chain.highpass.hz)} fallback={defaults.highpass.hz} onChange={(v) => set(['highpass', 'hz'], v)} disabled={!chain.highpass.on} />
        </Section>

        <Section title={t('cantoriumMix.part.declick')} on={chain.declick.on} onToggle={on(['declick'])}
          did={st === null || !chain.declick.on ? null : t('cantoriumMix.did.declick', { clicks: st.clicks, plosives: st.plosives })}>
          <Slider label={t('cantoriumMix.field.mix')} value={chain.declick.mix} min={0} max={1} step={0.05} shown={pctText(t, chain.declick.mix)} fallback={defaults.declick.mix} onChange={(v) => set(['declick', 'mix'], v)} disabled={!chain.declick.on} />
        </Section>

        <Section title={t('cantoriumMix.part.denoise')} on={chain.denoise.on} onToggle={on(['denoise'])} did={chain.denoise.on ? denoiseDid : null} attrs={{ 'data-ct-mx-denoise': modelOn ? 'model' : 'gating' }}>
          {model.available && (
            <div className="ct-mx-field">
              <span className="ct-mx-field-label">{t('cantoriumMix.denoise.method')}</span>
              <Segment
                now={modelOn ? 'model' : 'gating'}
                options={[{ value: 'gating', label: t('cantoriumMix.denoise.gating') }, { value: 'model', label: t('cantoriumMix.denoise.model') }]}
                busy={model.running || !chain.denoise.on}
                onPick={(v) => onModel(v === 'model')}
              />
            </div>
          )}
          <Slider label={t('cantoriumMix.field.maxReduction')} value={chain.denoise.maxDb} min={0} max={12} step={0.5} shown={cutText(t, chain.denoise.maxDb)} fallback={defaults.denoise.maxDb} onChange={(v) => set(['denoise', 'maxDb'], v)} disabled={!chain.denoise.on} />
          <Slider label={t('cantoriumMix.field.mix')} value={chain.denoise.mix} min={0} max={1} step={0.05} shown={pctText(t, chain.denoise.mix)} fallback={defaults.denoise.mix} onChange={(v) => set(['denoise', 'mix'], v)} disabled={!chain.denoise.on} />
          {modelOn && (
            <>
              {model.voiceCutDb !== null && model.voiceCutDb > 6 && <p className="wk-note">{t('cantoriumMix.denoise.deepCut', { db: cutText(t, model.voiceCutDb) })}</p>}
              <p className="wk-actions">
                <button type="button" className="wk-btn wk-btn-line" disabled={model.running} onClick={() => onPreview('model')} data-ct-mx-preview="model">{t('cantoriumMix.denoise.previewModel')}</button>
                <button type="button" className="wk-btn wk-btn-line" disabled={model.running} onClick={() => onPreview('gating')} data-ct-mx-preview="gating">{t('cantoriumMix.denoise.previewGating')}</button>
              </p>
            </>
          )}
          {model.running && <p className="ct-mx-did" role="status">{t('cantoriumMix.denoise.running')}</p>}
          {model.error !== null && <p className="wk-error" role="alert">{model.error}</p>}
        </Section>

        <Section title={t('cantoriumMix.part.breath')} on={chain.breath.on} onToggle={on(['breath'])}
          did={st === null || !chain.breath.on ? null : t('cantoriumMix.did.breaths', { count: st.breaths })}>
          <Slider label={t('cantoriumMix.field.lowerBy')} value={Math.abs(chain.breath.db)} min={0} max={12} step={0.5} shown={cutText(t, chain.breath.db)} fallback={Math.abs(defaults.breath.db)} onChange={(v) => set(['breath', 'db'], v)} disabled={!chain.breath.on} />
        </Section>

        <Section title={t('cantoriumMix.part.deess')} on={chain.deess.on} onToggle={on(['deess'])}
          did={st === null || !chain.deess.on ? null : t('cantoriumMix.did.deess', { db: cutText(t, st.deessDb) })}>
          <Slider label={t('cantoriumMix.field.bandFrom')} value={chain.deess.lowHz} min={3000} max={9000} step={100} shown={hzText(t, chain.deess.lowHz)} fallback={defaults.deess.lowHz} onChange={(v) => set(['deess', 'lowHz'], Math.min(v, chain.deess.highHz - 500))} disabled={!chain.deess.on} />
          <Slider label={t('cantoriumMix.field.bandTo')} value={chain.deess.highHz} min={5000} max={14000} step={100} shown={hzText(t, chain.deess.highHz)} fallback={defaults.deess.highHz} onChange={(v) => set(['deess', 'highHz'], Math.max(v, chain.deess.lowHz + 500))} disabled={!chain.deess.on} />
          <Slider label={t('cantoriumMix.field.thresholdRel')} value={chain.deess.thresholdDb} min={-12} max={12} step={0.5} shown={dbText(t, chain.deess.thresholdDb)} fallback={defaults.deess.thresholdDb} onChange={(v) => set(['deess', 'thresholdDb'], v)} disabled={!chain.deess.on} />
          <Slider label={t('cantoriumMix.field.maxReduction')} value={chain.deess.maxDb} min={0} max={12} step={0.5} shown={cutText(t, chain.deess.maxDb)} fallback={defaults.deess.maxDb} onChange={(v) => set(['deess', 'maxDb'], v)} disabled={!chain.deess.on} />
        </Section>

        <Section title={t('cantoriumMix.part.leveling')} on={chain.leveling.on} onToggle={on(['leveling'])}
          did={st === null || !chain.leveling.on ? null : t('cantoriumMix.did.leveling', { from: dbText(t, st.leveling[0]), to: dbText(t, st.leveling[1]) })}>
          <Slider label={t('cantoriumMix.field.range')} value={chain.leveling.maxDb} min={0} max={6} step={0.5} shown={t('cantoriumMix.unit.plusMinus', { value: dbText(t, chain.leveling.maxDb) })} fallback={defaults.leveling.maxDb} onChange={(v) => set(['leveling', 'maxDb'], v)} disabled={!chain.leveling.on} />
          <Slider label={t('cantoriumMix.field.amount')} value={chain.leveling.amount} min={0} max={1} step={0.05} shown={pctText(t, chain.leveling.amount)} fallback={defaults.leveling.amount} onChange={(v) => set(['leveling', 'amount'], v)} disabled={!chain.leveling.on} />
        </Section>

        <Section title={t('cantoriumMix.part.eq')} on={chain.eq.on} onToggle={on(['eq'])}>
          <label className="ct-mx-field">
            <span className="ct-mx-field-label">{t('cantoriumMix.eq.preset')}</span>
            <select className="ct-mx-select" value={ROLES.includes(chain.eq.preset as TrackRole) ? chain.eq.preset : ''} disabled={!chain.eq.on}
              onChange={(e) => { const r = e.target.value as TrackRole; onChange({ ...chain, eq: { ...chain.eq, preset: r, bands: EQ_PRESETS[r] } }); }}>
              {!ROLES.includes(chain.eq.preset as TrackRole) && <option value="">{t('cantoriumMix.eq.own')}</option>}
              {ROLES.map((r) => <option key={r} value={r}>{t(`cantoriumMix.role.${r}`)}</option>)}
            </select>
          </label>
          {chain.eq.bands.map((b, i) => (
            <fieldset key={i} className="ct-mx-band" disabled={!chain.eq.on}>
              <legend className="ct-mx-band-head">
                <select className="ct-mx-select" value={b.type} aria-label={t('cantoriumMix.eq.type')} onChange={(e) => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: chain.eq.bands.map((x, j) => (j === i ? { ...x, type: e.target.value as EqBand['type'] } : x)) } })}>
                  {BAND_TYPES.map((k) => <option key={k} value={k}>{t(`cantoriumMix.eq.kind.${k}`)}</option>)}
                </select>
                <button type="button" className="wk-btn wk-btn-quiet" onClick={() => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: chain.eq.bands.filter((_, j) => j !== i) } })}>{t('cantoriumMix.eq.remove')}</button>
              </legend>
              <Slider label={t('cantoriumMix.field.frequency')} value={b.hz} min={20} max={18000} step={b.hz < 1000 ? 5 : 50} shown={hzText(t, b.hz)} onChange={(v) => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: chain.eq.bands.map((x, j) => (j === i ? { ...x, hz: v } : x)) } })} />
              {b.type !== 'highpass' && b.type !== 'lowpass' && (
                <Slider label={t('cantoriumMix.field.gain')} value={b.db} min={-12} max={12} step={0.5} shown={dbText(t, b.db)} fallback={0} onChange={(v) => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: chain.eq.bands.map((x, j) => (j === i ? { ...x, db: v } : x)) } })} />
              )}
              <Slider label={t('cantoriumMix.field.q')} value={b.q} min={0.3} max={4} step={0.05} shown={plainText(t, b.q)} fallback={0.7} onChange={(v) => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: chain.eq.bands.map((x, j) => (j === i ? { ...x, q: v } : x)) } })} />
            </fieldset>
          ))}
          <p className="wk-actions">
            <button type="button" className="wk-btn wk-btn-line" disabled={!chain.eq.on || chain.eq.bands.length >= 8} onClick={() => onChange({ ...chain, eq: { ...chain.eq, preset: '', bands: [...chain.eq.bands, { type: 'peak', hz: 1000, db: 0, q: 1 }] } })}>{t('cantoriumMix.eq.add')}</button>
          </p>
        </Section>

        <Section title={t('cantoriumMix.part.comp')} on={chain.comp.on} onToggle={on(['comp'])}
          did={st === null || !chain.comp.on ? null : t('cantoriumMix.did.comp', { stages: st.compDb.map((d) => cutText(t, d)).join(' / ') })}>
          {chain.comp.stages.map((s, i) => {
            const d = defaults.comp.stages[i] ?? s;
            const at = (k: string, v: number) => set(['comp', 'stages', i, k], v);
            return (
              <fieldset key={i} className="ct-mx-band" disabled={!chain.comp.on}>
                <legend className="ct-mx-band-head">{t('cantoriumMix.comp.stage', { n: i + 1 })}</legend>
                <Slider label={t('cantoriumMix.field.thresholdRel')} value={s.thresholdDb} min={-24} max={12} step={0.5} shown={dbText(t, s.thresholdDb)} fallback={d.thresholdDb} onChange={(v) => at('thresholdDb', v)} />
                <Slider label={t('cantoriumMix.field.ratio')} value={s.ratio} min={1} max={10} step={0.1} shown={ratioText(t, s.ratio)} fallback={d.ratio} onChange={(v) => at('ratio', v)} />
                <Slider label={t('cantoriumMix.field.attack')} value={s.attackMs} min={0.5} max={60} step={0.5} shown={msText(t, s.attackMs)} fallback={d.attackMs} onChange={(v) => at('attackMs', v)} />
                <Slider label={t('cantoriumMix.field.release')} value={s.releaseMs} min={20} max={600} step={5} shown={msText(t, s.releaseMs)} fallback={d.releaseMs} onChange={(v) => at('releaseMs', v)} />
                <Slider label={t('cantoriumMix.field.knee')} value={s.kneeDb} min={0} max={12} step={0.5} shown={dbText(t, s.kneeDb)} fallback={d.kneeDb} onChange={(v) => at('kneeDb', v)} />
                <Slider label={t('cantoriumMix.field.makeup')} value={s.makeupDb} min={0} max={12} step={0.5} shown={dbText(t, s.makeupDb)} fallback={d.makeupDb} onChange={(v) => at('makeupDb', v)} />
              </fieldset>
            );
          })}
        </Section>

        <Section title={t('cantoriumMix.part.saturation')} on={chain.saturation.on} onToggle={on(['saturation'])}>
          <Slider label={t('cantoriumMix.field.drive')} value={chain.saturation.drive} min={0} max={1} step={0.05} shown={pctText(t, chain.saturation.drive)} fallback={defaults.saturation.drive} onChange={(v) => set(['saturation', 'drive'], v)} disabled={!chain.saturation.on} />
          <Slider label={t('cantoriumMix.field.mix')} value={chain.saturation.mix} min={0} max={1} step={0.05} shown={pctText(t, chain.saturation.mix)} fallback={defaults.saturation.mix} onChange={(v) => set(['saturation', 'mix'], v)} disabled={!chain.saturation.on} />
        </Section>

        <Section title={t('cantoriumMix.part.sends')}>
          <Slider label={t('cantoriumMix.field.reverbSend')} value={Math.max(-48, chain.sends.reverb)} min={-48} max={0} step={0.5} shown={sendShown(t, chain.sends.reverb)} fallback={defaults.sends.reverb} onChange={(v) => set(['sends', 'reverb'], v <= -48 ? SEND_OFF : v)} />
          <Slider label={t('cantoriumMix.field.delaySend')} value={Math.max(-48, chain.sends.delay)} min={-48} max={0} step={0.5} shown={sendShown(t, chain.sends.delay)} fallback={defaults.sends.delay} onChange={(v) => set(['sends', 'delay'], v <= -48 ? SEND_OFF : v)} />
        </Section>

        {chain.vp !== undefined && (
          <Section title={t('cantoriumMix.part.vp')} did={st === null ? null : t('cantoriumMix.did.kicks', { count: st.kicks })} attrs={{ 'data-ct-mx-vp': '' }}>
            {!hasGrid && <p className="ct-mx-quiet" data-ct-mx-nogrid="">{t('cantoriumMix.grid.none')}</p>}
            <Slider label={t('cantoriumMix.field.gridPercent')} value={chain.vp.gridPercent} min={0} max={100} step={5} shown={pctText(t, chain.vp.gridPercent / 100)} fallback={0} onChange={(v) => set(['vp', 'gridPercent'], v)} disabled={!hasGrid} />
            <label className="ct-mx-field">
              <span className="ct-mx-field-label">{t('cantoriumMix.field.grid')}</span>
              <select className="ct-mx-select" value={String(GRIDS.find((g) => Math.abs(g - chain.vp!.grid) < 1e-6) ?? chain.vp.grid)} onChange={(e) => set(['vp', 'grid'], Number(e.target.value))}>
                {GRIDS.map((g) => <option key={g} value={String(g)}>{t(`cantoriumMix.grid.${g === 1 ? 'quarter' : g === 0.5 ? 'eighth' : g === 0.25 ? 'sixteenth' : g > 0.3 ? 'triplet8' : 'triplet16'}`)}</option>)}
              </select>
            </label>
            <Slider label={t('cantoriumMix.field.attackShape')} value={chain.vp.attack} min={-1} max={1} step={0.05} shown={plainText(t, chain.vp.attack)} fallback={defaults.vp?.attack ?? 0} onChange={(v) => set(['vp', 'attack'], v)} />
            <Slider label={t('cantoriumMix.field.sustainShape')} value={chain.vp.sustain} min={-1} max={1} step={0.05} shown={plainText(t, chain.vp.sustain)} fallback={defaults.vp?.sustain ?? 0} onChange={(v) => set(['vp', 'sustain'], v)} />
            <Section title={t('cantoriumMix.part.kick')} on={chain.vp.kick.on} onToggle={(v) => set(['vp', 'kick', 'on'], v)}>
              <Slider label={t('cantoriumMix.field.level')} value={chain.vp.kick.db} min={-24} max={0} step={0.5} shown={dbText(t, chain.vp.kick.db)} fallback={defaults.vp?.kick.db ?? -6} onChange={(v) => set(['vp', 'kick', 'db'], v)} disabled={!chain.vp.kick.on} />
              <Slider label={t('cantoriumMix.field.frequency')} value={chain.vp.kick.hz} min={35} max={110} step={1} shown={hzText(t, chain.vp.kick.hz)} fallback={defaults.vp?.kick.hz ?? 55} onChange={(v) => set(['vp', 'kick', 'hz'], v)} disabled={!chain.vp.kick.on} />
            </Section>
          </Section>
        )}

        {chain.sub !== undefined && (
          <Section title={t('cantoriumMix.part.sub')} on={chain.sub.on} onToggle={(v) => set(['sub', 'on'], v)} attrs={{ 'data-ct-mx-sub': '' }}>
            <Slider label={t('cantoriumMix.field.level')} value={chain.sub.db} min={-24} max={0} step={0.5} shown={dbText(t, chain.sub.db)} fallback={defaults.sub?.db ?? -8} onChange={(v) => set(['sub', 'db'], v)} disabled={!chain.sub.on} />
          </Section>
        )}
      </div>
    </div>
  );
}
