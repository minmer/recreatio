/**
 * 2026-12-22 — THE PROPERTIES of the touched thing (order §5, §6.4; ledger T7, T8): unfolded in the place of the tray. Its values, to
 * read and (through its options) to change, and its OPTIONS — the tools its kind offers (`options` of the kind, the mark kind, the link
 * kind), in the kit's order and never reordered by use: the first `optionsShown` stand, the rest behind "More". Several things touched
 * together show the options they have in common. A thing first works with the same tools from the same kits as a tool first.
 */

import { useState } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { BenchController } from '../useBench';
import { KitIcon } from './bits';

export function Properties({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  const [more, setMore] = useState(false);
  const p = bench.props();
  if (p === null) return null;
  const n = Math.max(1, bench.kits.defaults.optionsShown);
  const first = p.options.slice(0, n);
  const rest = p.options.slice(n);
  const option = (o: (typeof p.options)[number]) => (
    <button key={o.name} type="button" className={`bn-chip${o.ok ? '' : ' is-off'}`} aria-disabled={o.ok ? undefined : true} title={o.ok ? undefined : o.why}
      onClick={() => (o.ok ? bench.runOption(o.name) : bench.say(o.why))} data-bn-option={o.name}>
      <KitIcon name={o.tool.icon} />
      <span className="bn-chip-word">{o.tool.label}</span>
      {!o.ok && <span className="bn-chip-why">{o.why}</span>}
    </button>
  );
  return (
    <section className="bn-props" aria-label={p.chip} data-bn-props="">
      <div className="bn-props-head">
        <span className="bn-props-title">{p.chip}</span>
        <button type="button" className="bn-icon" onClick={() => bench.openPanel(null)} aria-label={t('bench.close')} title={t('bench.close')}><Icon name="down" /></button>
      </div>
      {p.values.length > 1 && (
        <dl className="bn-values" data-bn-values={p.values.length}>
          {p.values.map((v) => <div key={v.label} className="bn-value"><dt>{v.label}</dt><dd>{v.value}</dd></div>)}
        </dl>
      )}
      <div className="bn-ask-row" role="group" aria-label={t('bench.props.options')} data-bn-options={p.options.length}>
        {first.map(option)}
        {rest.length > 0 && !more && (
          <button type="button" className="bn-chip" onClick={() => setMore(true)} aria-expanded={false} data-bn-more-options={rest.length}>
            <Icon name="dots" /><span className="bn-chip-word">{t('bench.more')}</span>
          </button>
        )}
        {more && rest.map(option)}
      </div>
      {p.options.length === 0 && <p className="bn-tray-empty">{t('bench.props.none')}</p>}
    </section>
  );
}
