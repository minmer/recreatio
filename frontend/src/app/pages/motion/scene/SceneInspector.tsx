/**
 * 2026-12-21 (A3) — THE CHOSEN PART: what one can read on it now (its readouts, live), the state it is in (in the kit's words),
 * what one may set on it (`can.edit`), and what one may do with it (turn, replace, remove, the kit's actions) — and beside every
 * readout „show on the graph": the value goes onto a scope of the learner under the scene (one per unit, `SceneRun.addMine`).
 * A tapped port shows its potential and what flows through it. Read-only (a story, a replay): readouts and graphs only.
 */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { toNum } from '../expr';
import { propRange, type WorldAct } from '../LivePanel';
import type { PropSpec } from '../liveModel';
import type { Program } from '../liveRun';
import type { Thing } from '../liveThings';
import type { World } from '../liveWorld';
import { stateOf } from './draw';
import { measurablesOf, quantityOf, type Measurable } from './inspect';
import { quantityText } from './numbers';
import { MINE_LIMITS } from './run';
import { PartDeeds } from './SceneTools';
import { useFresh, type Listeners, type SceneTool } from './tools';

export interface SceneInspectorProps {
  readonly program: Program;
  readonly version: number;
  readonly listeners: Listeners;
  readonly selected: string | null;
  /** A tapped port ("c1.plus"). */
  readonly port: string | null;
  readonly readOnly: boolean;
  /** A part let go over another one (what to do with these two comes first). */
  readonly met: { readonly a: string; readonly b: string } | null;
  readonly onAct: (act: WorldAct) => void;
  readonly onTool: (tool: SceneTool) => void;
  readonly onTrace: (thing: string, m: Measurable, on: boolean) => void;
  readonly onCard: (kind: string) => void;
}

/** A value one may set: a slider and the number, with its unit. */
function PropEdit({ world, thing, p, onAct }: { world: World; thing: Thing; p: PropSpec; onAct: (act: WorldAct) => void }) {
  const t = useT();
  const value = toNum(thing.env[p.name]);
  const r = propRange(p, world.bounds(thing, p.name), value);
  const [draft, setDraft] = useState<number | null>(null);
  const shown = draft ?? value;
  const name = p.label || p.name;
  const edit = (v: number) => { if (Number.isFinite(v)) { setDraft(v); onAct({ type: 'edit', id: thing.id, prop: p.name, value: v }); } };
  const end = () => { setDraft(null); onAct({ type: 'endEdit' }); };
  return (
    <div className="sc-insp-prop" data-sc-prop={p.name}>
      <span className="sc-insp-prop-head"><span>{name}</span><output>{quantityText(shown, p.unit)}</output></span>
      <span className="sc-insp-prop-row">
        <input type="range" aria-label={name} min={r.min} max={r.max} step={r.step} value={shown}
          onChange={(e) => edit(e.currentTarget.valueAsNumber)} onPointerUp={end} onKeyUp={end} onBlur={end} />
        <input type="number" inputMode="decimal" className="sc-insp-num" aria-label={t('pageMotion.world.number', { name })} value={Number(shown.toPrecision(6))}
          onChange={(e) => edit(toNum(e.currentTarget.value))} onBlur={end} onKeyDown={(e) => { if (e.key === 'Enter') end(); }} />
      </span>
    </div>
  );
}

export function SceneInspector({ program, version, listeners, selected, port, readOnly, met, onAct, onTool, onTrace, onCard }: SceneInspectorProps) {
  const t = useT();
  useFresh(listeners, 200);
  void version;
  const [full, setFull] = useState(false);
  const world = program.world;
  const scene = world?.scene ?? null;
  if (world === null || scene === null) return null;
  const part = selected === null ? undefined : world.get(selected);
  const portThing = port === null ? undefined : world.get(port.split('.')[0] ?? '');
  if (part === undefined && portThing === undefined) return null;

  /* the port: its potential and what flows into the part there */
  const portView = (() => {
    if (port === null || portThing === undefined) return null;
    const level = scene.levelAt(port);
    const flow = scene.flowAt(port);
    const branch = portThing.kind.spec.scene?.model?.branches[0];
    const across = branch === undefined ? null : quantityOf(scene, portThing.kind.spec, branch.across);
    const through = branch === undefined ? null : quantityOf(scene, portThing.kind.spec, branch.through);
    const unitAcross = across?.unit ?? scene.spec.unit?.domains[0]?.across.unit ?? '';
    const unitThrough = through?.unit ?? scene.spec.unit?.domains[0]?.through?.unit ?? '';
    return (
      <div className="sc-insp-port" data-sc-port={port}>
        <strong>{t('scene.inspect.port', { part: scene.textOf(portThing), port: port.split('.')[1] ?? '' })}</strong>
        <dl>
          <div><dt>{t('scene.inspect.potential')}</dt><dd>{level === undefined ? '–' : quantityText(level, unitAcross)}</dd></div>
          <div><dt>{t('scene.inspect.flow')}</dt><dd>{flow === undefined ? '–' : quantityText(flow, unitThrough)}</dd></div>
        </dl>
      </div>
    );
  })();
  if (part === undefined) return <section className="sc-inspector" aria-label={t('scene.inspect.label')}>{portView}</section>;

  const word = (key: string) => t(`scene.${key}`);
  const st = stateOf(scene, part.env.state, word, part);
  const measurables = measurablesOf(scene, part);
  const props = readOnly ? [] : world.editable(part);
  const words = Object.entries(part.data).filter(([k]) => k !== 'text' && k !== 'key' && k !== 'role');
  const toggle = (m: Measurable) => {
    const on = !scene.hasMine(part.id, m.key);
    if (on && !scene.addMine({ thing: part.id, key: m.key, label: `${scene.textOf(part)} · ${m.label}` }, m.unit)) { setFull(true); return; } // i18n-ignore — two names of the content joined
    if (!on) scene.dropMine(part.id, m.key);
    setFull(false);
    onTrace(part.id, m, on);
  };
  const title = world.title(part);
  return (
    <section className="sc-inspector" aria-label={t('scene.tools.label', { name: title })} data-sc-inspector={part.id}>
      <header className="sc-insp-head">
        <strong className="sc-insp-name">{title}</strong>
        {part.ends === null && <button type="button" className="sc-insp-card" aria-label={t('scene.card.open', { name: part.kind.spec.label })} title={t('scene.card.open', { name: part.kind.spec.label })} onClick={() => onCard(part.kind.spec.name)} data-sc-card-open={part.kind.spec.name}>?</button>}
        <button type="button" className="sc-insp-close" aria-label={t('common.close')} onClick={() => onAct({ type: 'select', id: null })}>×</button>
      </header>
      {st !== null && st.label !== '' && <p className={`sc-insp-state is-${st.tone}`} role="status" data-sc-state="">{st.label}</p>}
      {portView}
      {measurables.length > 0 && (
        <ul className="sc-insp-values">
          {measurables.map((m) => {
            const v = scene.readValue(part.id, m.key);
            const on = scene.hasMine(part.id, m.key);
            return (
              <li key={m.key} className="sc-insp-value" data-sc-readout={m.key}>
                <span className="sc-insp-label">{m.label}</span>
                <output className="sc-insp-out">{Number.isFinite(v) ? quantityText(v, m.unit) : '–'}</output>
                <button type="button" className={`sc-insp-plot${on ? ' is-on' : ''}`} aria-pressed={on} onClick={() => toggle(m)} data-sc-plot={m.key}
                  title={t('scene.inspect.plot')} aria-label={`${t('scene.inspect.plot')}: ${m.label}`}>
                  <Icon name="chart" /><span>{t('scene.inspect.plot')}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {full && <p className="sc-hint" role="status">{t('scene.inspect.full', { scopes: MINE_LIMITS.scopes, traces: MINE_LIMITS.traces })}</p>}
      {words.length > 0 && (
        <dl className="sc-insp-words">
          {words.map(([k, v]) => <div key={k}><dt>{scene.spec.unit?.labels[k] ?? k}</dt><dd>{v}</dd></div>)}
        </dl>
      )}
      {props.map((p) => <PropEdit key={p.name} world={world} thing={part} p={p} onAct={onAct} />)}
      {!readOnly && <PartDeeds program={program} part={part} met={met} onTool={onTool} onAct={onAct} />}
    </section>
  );
}
