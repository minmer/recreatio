/**
 * 2026-12-24 (SCREEN §7) — THE BOX OF A CHOSEN THING: everything about it at once — its values (changeable where an option changes one:
 * a few values as tiles with the present one filled, a free number as a field with its steps and the calculator), then what can be done
 * with it, as tiles with icon and word. Changing a value is one tap and the box stays open (the next value can be tried); an action
 * closes it. A mark of a group offers its group (name, colour, letter). "Link to …" takes a tool that needs a second thing, with this
 * thing as the first. Options stand in the kit's order, never reordered by use. Several things chosen together show what they share.
 */

import { useT } from '../../../../core/i18n';
import type { BenchController, PropsControl, PropsView } from '../useBench';
import { NumberBody, withUnit } from './AskRow';
import { KitIcon, Swatch } from './bits';

type Option = PropsView['options'][number];

function ValueControl({ bench, option, control }: { readonly bench: BenchController; readonly option: Option; readonly control: PropsControl }) {
  const t = useT();
  const label = control.ask.label === '' ? option.tool.label : control.ask.label;
  if (control.kind === 'choose') {
    return (
      <div className="bn-prop" role="group" aria-label={label} data-bn-control={option.name}>
        <span className="bn-prop-label">{label}</span>
        <div className="bn-tiles is-values">
          {control.options.map((c) => {
            const on = c.id === control.now;
            return (
              <button key={c.id} type="button" className={`bn-tile is-value${on ? ' is-on' : ''}`} aria-pressed={on} disabled={!option.ok}
                onClick={() => { if (!on) bench.setValue(option.name, c.id); }} data-bn-value={c.id}>
                <span className="bn-tile-word">{c.label}</span>
              </button>
            );
          })}
        </div>
        {!option.ok && option.why !== '' && <p className="bn-ask-why">{option.why}</p>}
      </div>
    );
  }
  const n = control.view;
  if (control.tiles !== null) {
    return (
      <div className="bn-prop" role="group" aria-label={label} data-bn-control={option.name}>
        <span className="bn-prop-label">{label}</span>
        <div className="bn-tiles is-values">
          {control.tiles.map((v) => {
            const on = Math.abs(v - n.value) < 1e-9 * Math.max(1, Math.abs(v));
            return (
              <button key={v} type="button" className={`bn-tile is-value${on ? ' is-on' : ''}`} aria-pressed={on} disabled={!option.ok}
                onClick={() => { if (!on) bench.setValue(option.name, v); }} data-bn-value={v}>
                <span className="bn-tile-word">{withUnit(v, n.unit, t.lang)}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  }
  return (
    <div className="bn-prop" role="group" aria-label={label} data-bn-control={option.name}>
      <span className="bn-prop-label">{label}</span>
      <NumberBody key={`${option.name}:${n.value}`} bench={bench} tool={option.tool} ask={control.ask} view={n} onSet={(v) => bench.setValue(option.name, v)} />
    </div>
  );
}

export function PropsBox({ bench }: { readonly bench: BenchController }) {
  const t = useT();
  const p = bench.props();
  if (p === null) return null;
  const controls = p.options.filter((o) => o.control !== null);
  const actions = p.options.filter((o) => o.control === null);
  /* values an option already shows as a control are not said twice */
  const shownLabels = new Set(controls.map((o) => (o.control!.ask.label === '' ? o.tool.label : o.control!.ask.label)));
  const values = p.values.filter((v) => !shownLabels.has(v.label));
  /* "Link to …": the tools that need a second thing and take this thing as the first */
  const first = bench.selection[0];
  const links = p.count === 1 && first !== undefined
    ? bench.toolEntries().filter((e) => e.kind === 'tool' && e.tool.with !== null && bench.usableEntry(e).ok && !actions.some((a) => a.name === e.held.tool))
    : [];
  const g = p.group;
  return (
    <section className="bn-props" aria-label={p.chip} data-bn-props="">
      <div className="bn-box-head">
        <span className="bn-box-title">{p.chip}</span>
      </div>
      {values.length > 0 && (
        <dl className="bn-values" aria-label={t('bench.props.values')} data-bn-values={values.length}>
          {values.map((v) => <div key={v.label} className="bn-value"><dt>{v.label}</dt><dd>{v.value}</dd></div>)}
        </dl>
      )}
      {controls.map((o) => <ValueControl key={o.name} bench={bench} option={o} control={o.control!} />)}
      {(actions.length > 0 || links.length > 0 || g !== null) && (
        <div className="bn-tiles" role="group" aria-label={t('bench.props.actions')} data-bn-options={actions.length}>
          {g !== null && (
            <button type="button" className="bn-tile" onClick={() => bench.openPanel({ kind: 'group', id: g.id })} data-bn-group-edit={g.id}>
              <Swatch color={g.color} letter={g.letter} />
              <span className="bn-tile-word">{g.name}</span>
            </button>
          )}
          {actions.map((o) => (
            <button key={o.name} type="button" className={`bn-tile${o.ok ? '' : ' is-off'}${o.tool.do.length > 0 && o.tool.do.every((s) => 'remove' in s) ? ' is-danger' : ''}`}
              aria-disabled={o.ok ? undefined : true} onClick={() => (o.ok ? bench.runOption(o.name) : bench.say(o.why))} data-bn-option={o.name}>
              <KitIcon name={o.tool.icon} />
              <span className="bn-tile-word">{o.tool.label}</span>
              {!o.ok && o.why !== '' && <span className="bn-tile-why">{o.why}</span>}
            </button>
          ))}
          {links.map((e) => 'held' in e && (
            <button key={`link:${e.key}`} type="button" className="bn-tile" onClick={() => bench.takeTool(e.held, bench.selection)} data-bn-link-to={e.held.tool}>
              <KitIcon name={'icon' in e ? e.icon : 'link'} />
              <span className="bn-tile-word">{t('bench.props.linkTo', { name: e.label })}</span>
            </button>
          ))}
        </div>
      )}
      {p.options.length === 0 && links.length === 0 && g === null && <p className="bn-tray-empty">{t('bench.props.none')}</p>}
    </section>
  );
}
