/**
 * 2026-12-25 — THE MIX BUS, OPENED (documentation/CANTORIUM.md §6.2): the reverb (a procedural room, plate or hall, its length,
 * pre-delay and return), the delay (time, feedback, the band of its echoes, return), the glue compressor, the limiter's ceiling,
 * the bus gain, and the target — demo (−14 LUFS integrated, −1 dBTP) or master (no limiting; its loudest true peak is brought to the
 * ceiling by gain only). What the last mix measured stands at the top. "Resetuj do domyślnych" puts the bus defaults back.
 */

import { useT } from '../../../core/i18n';
import { Segment } from '../../../ui/Segment';
import type { BusOut } from '../../dsp/mix/chain';
import type { BusChain } from '../../dsp/mix/types';
import { Section, Slider } from './controls';
import { setPath } from './chainEdit';
import { dbText, dbtpText, hzText, luText, lufsText, msText, pctText, plainText, ratioText } from './mixWords';

type IrKind = 'room' | 'plate' | 'hall';
const IR_SECONDS: Readonly<Record<IrKind, number>> = { room: 1, plate: 2, hall: 2.8 };

/** `hall:2.4:7` → its parts (an unknown kind is a plate, as `reverb.ts` reads it). */
function irParts(id: string): { readonly kind: IrKind; readonly seconds: number; readonly seed: number } {
  const [name, secs, seed] = id.split(':');
  const kind: IrKind = name === 'room' || name === 'hall' ? name : 'plate';
  const s = Number(secs);
  return { kind, seconds: Number.isFinite(s) && s > 0 ? s : IR_SECONDS[kind], seed: Number(seed) || 1 };
}

const irId = (kind: IrKind, seconds: number, seed: number): string =>
  Math.abs(seconds - IR_SECONDS[kind]) < 0.01 && seed === 1 ? kind : `${kind}:${seconds.toFixed(2)}${seed === 1 ? '' : `:${seed}`}`;

export function BusPanel({ bus, defaults, last, onChange, onReset }: {
  bus: BusChain;
  defaults: BusChain;
  last: Pick<BusOut, 'lufs' | 'truePeakDb' | 'momentaryMaxLufs' | 'shortTermMaxLufs' | 'rangeLu' | 'normalisedDb' | 'limitedDb'> | null;
  onChange: (next: BusChain) => void;
  onReset: () => void;
}) {
  const t = useT();
  const set = (path: readonly (string | number)[], v: unknown) => onChange(setPath(bus, path, v));
  const ir = irParts(bus.reverb.ir);
  return (
    <div className="ct-mx-chain" data-ct-mx-bus="">
      <div className="ct-mx-chain-head">
        <h3 className="ct-mx-chain-title">{t('cantoriumMix.bus.title')}</h3>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={onReset}>{t('cantoriumMix.chain.reset')}</button>
      </div>
      {last !== null && (
        <dl className="ct-mx-facts">
          <div><dt>{t('cantoriumMix.loud.integrated')}</dt><dd>{lufsText(t, last.lufs)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.truePeak')}</dt><dd>{dbtpText(t, last.truePeakDb)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.shortTerm')}</dt><dd>{lufsText(t, last.shortTermMaxLufs)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.momentary')}</dt><dd>{lufsText(t, last.momentaryMaxLufs)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.range')}</dt><dd>{luText(t, last.rangeLu)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.normalised')}</dt><dd>{dbText(t, last.normalisedDb)}</dd></div>
          <div><dt>{t('cantoriumMix.loud.limited')}</dt><dd>{dbText(t, -Math.abs(last.limitedDb))}</dd></div>
        </dl>
      )}
      <div className="ct-mx-sections">
        <Section title={t('cantoriumMix.bus.target')}>
          <Segment now={bus.target} busy={false} onPick={(v) => set(['target'], v)}
            options={[{ value: 'demo', label: t('cantoriumMix.target.demo') }, { value: 'master', label: t('cantoriumMix.target.master') }]} />
          <p className="ct-mx-did">{t(`cantoriumMix.target.${bus.target}Note`)}</p>
          <Slider label={t('cantoriumMix.field.busGain')} value={bus.gainDb} min={-12} max={12} step={0.5} shown={dbText(t, bus.gainDb)} fallback={defaults.gainDb} onChange={(v) => set(['gainDb'], v)} />
        </Section>

        <Section title={t('cantoriumMix.part.reverb')}>
          <Segment now={ir.kind} busy={false} onPick={(k) => set(['reverb', 'ir'], irId(k, IR_SECONDS[k], ir.seed))}
            options={(['room', 'plate', 'hall'] as const).map((k) => ({ value: k, label: t(`cantoriumMix.ir.${k}`) }))} />
          <Slider label={t('cantoriumMix.field.length')} value={ir.seconds} min={0.4} max={5} step={0.1} shown={t('cantoriumMix.unit.s', { value: plainText(t, ir.seconds, 1) })} fallback={IR_SECONDS[ir.kind]} onChange={(v) => set(['reverb', 'ir'], irId(ir.kind, v, ir.seed))} />
          <Slider label={t('cantoriumMix.field.preDelay')} value={bus.reverb.preDelayMs} min={0} max={150} step={1} shown={msText(t, bus.reverb.preDelayMs)} fallback={defaults.reverb.preDelayMs} onChange={(v) => set(['reverb', 'preDelayMs'], v)} />
          <Slider label={t('cantoriumMix.field.return')} value={bus.reverb.returnDb} min={-24} max={6} step={0.5} shown={dbText(t, bus.reverb.returnDb)} fallback={defaults.reverb.returnDb} onChange={(v) => set(['reverb', 'returnDb'], v)} />
        </Section>

        <Section title={t('cantoriumMix.part.delay')}>
          <Slider label={t('cantoriumMix.field.time')} value={bus.delay.ms} min={40} max={1200} step={5} shown={msText(t, bus.delay.ms)} fallback={defaults.delay.ms} onChange={(v) => set(['delay', 'ms'], v)} />
          <Slider label={t('cantoriumMix.field.feedback')} value={bus.delay.feedback} min={0} max={0.85} step={0.01} shown={pctText(t, bus.delay.feedback)} fallback={defaults.delay.feedback} onChange={(v) => set(['delay', 'feedback'], v)} />
          <Slider label={t('cantoriumMix.field.bandFrom')} value={bus.delay.highpassHz} min={20} max={2000} step={10} shown={hzText(t, bus.delay.highpassHz)} fallback={defaults.delay.highpassHz} onChange={(v) => set(['delay', 'highpassHz'], Math.min(v, bus.delay.lowpassHz - 100))} />
          <Slider label={t('cantoriumMix.field.bandTo')} value={bus.delay.lowpassHz} min={1000} max={18000} step={100} shown={hzText(t, bus.delay.lowpassHz)} fallback={defaults.delay.lowpassHz} onChange={(v) => set(['delay', 'lowpassHz'], Math.max(v, bus.delay.highpassHz + 100))} />
          <Slider label={t('cantoriumMix.field.return')} value={bus.delay.returnDb} min={-24} max={6} step={0.5} shown={dbText(t, bus.delay.returnDb)} fallback={defaults.delay.returnDb} onChange={(v) => set(['delay', 'returnDb'], v)} />
        </Section>

        <Section title={t('cantoriumMix.part.glue')} on={bus.glue.on} onToggle={(v) => set(['glue', 'on'], v)}>
          <Slider label={t('cantoriumMix.field.thresholdRel')} value={bus.glue.thresholdDb} min={-24} max={12} step={0.5} shown={dbText(t, bus.glue.thresholdDb)} fallback={defaults.glue.thresholdDb} onChange={(v) => set(['glue', 'thresholdDb'], v)} disabled={!bus.glue.on} />
          <Slider label={t('cantoriumMix.field.ratio')} value={bus.glue.ratio} min={1} max={6} step={0.1} shown={ratioText(t, bus.glue.ratio)} fallback={defaults.glue.ratio} onChange={(v) => set(['glue', 'ratio'], v)} disabled={!bus.glue.on} />
          <Slider label={t('cantoriumMix.field.attack')} value={bus.glue.attackMs} min={1} max={100} step={1} shown={msText(t, bus.glue.attackMs)} fallback={defaults.glue.attackMs} onChange={(v) => set(['glue', 'attackMs'], v)} disabled={!bus.glue.on} />
          <Slider label={t('cantoriumMix.field.release')} value={bus.glue.releaseMs} min={50} max={1000} step={10} shown={msText(t, bus.glue.releaseMs)} fallback={defaults.glue.releaseMs} onChange={(v) => set(['glue', 'releaseMs'], v)} disabled={!bus.glue.on} />
          <Slider label={t('cantoriumMix.field.knee')} value={bus.glue.kneeDb} min={0} max={12} step={0.5} shown={dbText(t, bus.glue.kneeDb)} fallback={defaults.glue.kneeDb} onChange={(v) => set(['glue', 'kneeDb'], v)} disabled={!bus.glue.on} />
          <Slider label={t('cantoriumMix.field.makeup')} value={bus.glue.makeupDb} min={0} max={12} step={0.5} shown={dbText(t, bus.glue.makeupDb)} fallback={defaults.glue.makeupDb} onChange={(v) => set(['glue', 'makeupDb'], v)} disabled={!bus.glue.on} />
        </Section>

        <Section title={t('cantoriumMix.part.limiter')} on={bus.limiter.on} onToggle={(v) => set(['limiter', 'on'], v)}>
          <Slider label={t('cantoriumMix.field.ceiling')} value={bus.limiter.ceilingDb} min={-6} max={0} step={0.1} shown={dbtpText(t, bus.limiter.ceilingDb)} fallback={defaults.limiter.ceilingDb} onChange={(v) => set(['limiter', 'ceilingDb'], v)} />
          {bus.target === 'master' && <p className="ct-mx-did">{t('cantoriumMix.target.masterCeiling')}</p>}
        </Section>
      </div>
    </div>
  );
}
