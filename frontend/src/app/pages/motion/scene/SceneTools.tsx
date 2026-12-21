/**
 * 2026-12-20 — WHAT ONE WORKS WITH in a scene: the box of parts (tap a part, then where it goes — or drag it there), „Check" with
 * the count of what is right, and time: run, pause, one step, slower and faster, from the beginning. What can be done says the
 * kit, not this file.
 * 2026-12-21 (A1–A3) — in pieces, so that the workbench can put them where they belong (the box on the left, the time above the
 * scene): `SceneBox` groups the parts by kind, one colour per group always with its name, every part with a „?" for its card;
 * what can be done with the chosen part (`PartDeeds`) stands in the inspector (`SceneInspector.tsx`).
 */

import { useState, type ReactNode } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { fmt, toNum } from '../expr';
import type { WorldAct } from '../LivePanel';
import type { Program } from '../liveRun';
import type { Thing } from '../liveThings';
import type { Offer } from './actions';
import { numberText } from './visual';
import { useFresh, type Held, type Listeners, type SceneTool } from './tools';

export const PACES = [0.05, 0.2, 1, 3] as const;

/** One thing to do with the chosen part — alone, or with one of the others; with an amount where the kit asks for one. */
function Deed({ offer, a, partners, program, onTool }: { offer: Offer; a: Thing; partners: readonly Thing[]; program: Program; onTool: (tool: SceneTool) => void }) {
  const [own, setOwn] = useState<number | null>(null);
  const { ask } = offer;
  const value = ask === null ? null : Math.max(ask.min, Math.min(ask.max, own ?? ask.value));
  const digits = ask === null ? 0 : Math.max(0, Math.min(4, Math.ceil(-Math.log10(ask.step))));
  const run = (b: string | null) => onTool({ type: 'deed', name: offer.name, a: a.id, b, value });
  const name = (t: Thing) => program.world!.scene!.textOf(t);
  return (
    <div className="sc-deed" role="group" aria-label={offer.label}>
      {offer.two && <span className="sc-deed-name">{offer.label}</span>}
      {ask !== null && (
        <label className="sc-deed-ask">
          <span>{ask.label}</span>
          <input type="range" min={ask.min} max={ask.max} step={ask.step} value={value ?? 0} onChange={(e) => setOwn(e.currentTarget.valueAsNumber)} />
          <output>{numberText(value ?? 0, digits, ask.unit)}</output>
        </label>
      )}
      {offer.two
        ? partners.map((b) => <button key={b.id} type="button" className="wk-btn wk-btn-line" data-deed={offer.name} data-with={b.id} onClick={() => run(b.id)}>{name(b)}</button>)
        : <button type="button" className="wk-btn wk-btn-line" data-deed={offer.name} onClick={() => run(null)}>{offer.label}</button>}
    </div>
  );
}

/** WHAT CAN BE DONE WITH THE CHOSEN PART: the kit's actions (alone, with others), replace, turn, put into a place, back into the box, remove. */
export function PartDeeds({ program, part, met, onTool, onAct }: {
  program: Program; part: Thing; met: { readonly a: string; readonly b: string } | null; onTool: (tool: SceneTool) => void; onAct: (act: WorldAct) => void;
}) {
  const t = useT();
  const world = program.world!;
  const scene = world.scene!;
  const deeds: { offer: Offer; partners: Thing[] }[] = [];
  if (part.ends === null && world.actions !== null) {
    const others = world.actions.partners(part);
    const first = met !== null && met.a === part.id ? others.find((b) => b.id === met.b) : undefined;
    if (first === undefined) for (const offer of world.actions.offers(part, null)) deeds.push({ offer, partners: [] });
    for (const b of first === undefined ? others : [first]) {
      for (const offer of world.actions.offers(part, b)) {
        if (!offer.two) continue;
        const had = deeds.find((d) => d.offer.name === offer.name);
        if (had === undefined) deeds.push({ offer, partners: [b] }); else had.partners.push(b);
      }
    }
  }
  const places = part.ends !== null || !world.movable(part) ? [] : scene.elements().filter((p) => p !== part.place && world.canPut(part, p));
  const placeName = (p: Thing, i: number) => { const own = String(p.env.text ?? '').trim(); return own !== '' ? own : `${scene.sceneOf(p)?.slot?.label || p.kind.spec.label} ${i + 1}`; };
  const boxable = part.ends === null && world.movable(part) && (part.part !== null || world.fromTray(part));
  const damaged = toNum(part.env.damaged) > 0;
  const turnable = part.ends === null && world.canTurn(part);
  const removable = world.canRemove(part) && !boxable;
  if (deeds.length === 0 && !boxable && !damaged && !turnable && places.length === 0 && !removable) return null;
  return (
    <div className="sc-deeds" role="group" aria-label={t('scene.tools.label', { name: scene.textOf(part) })}>
      {deeds.map((d) => <Deed key={`${part.id}.${d.offer.name}`} offer={d.offer} a={part} partners={d.partners} program={program} onTool={onTool} />)}
      <div className="sc-deed">
        {damaged && <button type="button" className="wk-btn" data-tool="renew" onClick={() => onTool({ type: 'renew', id: part.id })}>{t('scene.tools.renew')}</button>}
        {turnable && <button type="button" className="wk-btn wk-btn-line" data-tool="turn" onClick={() => onTool({ type: 'turn', id: part.id })}>{t('scene.tools.turn')}</button>}
        {places.length > 0 && (
          <select className="sc-part-value" aria-label={t('scene.tools.put')} value="" onChange={(e) => { if (e.currentTarget.value !== '') onTool({ type: 'put', id: part.id, place: e.currentTarget.value }); }}>
            <option value="">{t('scene.tools.put')}</option>
            {places.map((p, i) => <option key={p.id} value={p.id}>{placeName(p, i)}</option>)}
          </select>
        )}
        {boxable && <button type="button" className="wk-btn wk-btn-line" data-tool="toBox" onClick={() => onTool({ type: 'toBox', id: part.id })}>{t('scene.tools.toBox')}</button>}
        {removable && <button type="button" className="wk-btn wk-btn-line" data-tool="remove" onClick={() => onAct({ type: 'remove', id: part.id })}>{t('scene.tools.remove')}</button>}
      </div>
    </div>
  );
}

export interface SceneBoxProps {
  readonly program: Program;
  readonly version: number;
  readonly held: Held;
  /** `byKey`: taken with the keyboard — the scene takes the keyboard then. */
  readonly onHeld: (held: Held, byKey?: boolean) => void;
  /** The chosen value of an entry of the box (by its number). */
  readonly values: Readonly<Record<number, number>>;
  readonly onValue: (index: number, value: number) => void;
  /** Open the card of a kind of part. */
  readonly onCard: (kind: string) => void;
}

/** THE BOX OF PARTS: exactly the scene's `parts` (and what lies in its tray), grouped by kind — one colour per group, always with its name. */
export function SceneBox({ program, version, held, onHeld, values, onValue, onCard }: SceneBoxProps) {
  const t = useT();
  void version;
  const world = program.world;
  const scene = world?.scene ?? null;
  if (world === null || scene === null) return null;
  const { spec } = scene;
  const tray = scene.trayed();
  if (spec.parts.length === 0 && tray.length === 0) return null;
  const groups: { kind: string; label: string; entries: { key: string; node: ReactNode }[] }[] = [];
  const group = (kind: string) => {
    let g = groups.find((x) => x.kind === kind);
    if (g === undefined) { g = { kind, label: world.kinds.get(kind)?.spec.label || kind, entries: [] }; groups.push(g); }
    return g;
  };
  const ask = (kind: string, words: string) => (
    <button type="button" className="sc-part-ask" aria-label={t('scene.card.open', { name: words })} title={t('scene.card.open', { name: words })} onClick={() => onCard(kind)} data-sc-card-open={kind}>?</button>
  );
  spec.parts.forEach((p, i) => {
    const left = world.left(i);
    const key = `part:${i}`;
    const value = values[i] ?? p.values[0];
    const words = p.label || world.kinds.get(p.kind)?.spec.label || p.kind;
    group(p.kind).entries.push({
      key,
      node: (
        <span className="sc-part">
          <button type="button" data-held={key} className={`sc-card-btn${held === key ? ' is-held' : ''}`} disabled={left <= 0}
            aria-pressed={held === key} onClick={(e) => onHeld(held === key ? null : key, e.detail === 0)}>
            {words}
            {Number.isFinite(left) && <span className="sc-part-left">{t('scene.box.left', { n: left })}</span>}
          </button>
          {p.prop !== null && p.values.length > 1 && (
            <select className="sc-part-value" aria-label={t('scene.box.value', { name: words })} value={String(value)} onChange={(e) => onValue(i, Number(e.currentTarget.value))}>
              {p.values.map((v) => <option key={v} value={String(v)}>{world.captionFor(i, v) || fmt(v, 6)}</option>)}
            </select>
          )}
          {ask(p.kind, words)}
        </span>
      )
    });
  });
  for (const x of tray) {
    const key = `tray:${x.id}`;
    group(x.kind.spec.name).entries.push({
      key,
      node: (
        <span className="sc-part">
          <button type="button" data-held={key} className={`sc-card-btn${held === key ? ' is-held' : ''}`} aria-pressed={held === key} onClick={(e) => onHeld(held === key ? null : key, e.detail === 0)}>
            {scene.textOf(x)}
          </button>
          {ask(x.kind.spec.name, scene.textOf(x))}
        </span>
      )
    });
  }
  return (
    <div className="sc-box vz" data-box="" role="group" aria-label={t('scene.box.label')}>
      <p className="sc-hint">{t(held === null ? 'scene.box.hint' : 'scene.box.held')}</p>
      {groups.map((g, i) => (
        <div key={g.kind} className={`sc-box-group is-${(i % 6) + 1}`} role="group" aria-label={g.label} data-sc-group={g.kind}>
          <span className="sc-box-kind"><span className="sc-box-swatch" aria-hidden="true" />{g.label}</span>
          <div className="sc-card-row">{g.entries.map((e) => <span key={e.key} className="sc-box-entry">{e.node}</span>)}</div>
        </div>
      ))}
    </div>
  );
}

/** „Check" and the count of what is right, wrong, open. */
export function SceneCheck({ program, locked, onTool }: { program: Program; locked: boolean; onTool: (tool: SceneTool) => void }) {
  const t = useT();
  const scene = program.world?.scene ?? null;
  if (scene === null) return null;
  const { marks } = scene;
  const total = marks.any ? marks.total() : null;
  const checks = marks.any && !locked && (marks.mode === 'check' || marks.mode === 'live');
  const told = marks.any && (marks.checked || marks.mode === 'live') && marks.mode !== 'off' && marks.mode !== 'submit';
  const missing = marks.list.filter((m) => m.item === 'missing').length;
  if (!checks && !told) return null;
  return (
    <div className="sc-check">
      {checks && marks.mode === 'check' && <button type="button" className="wk-btn" data-tool="check" onClick={() => onTool({ type: 'check' })}>{t('scene.check.button')}</button>}
      {told && total !== null && (
        <p className="sc-check-count" role="status">
          <strong>{t('scene.check.right', { n: total.right, all: total.all })}</strong>
          {total.wrong > 0 && <span className="is-wrong">{t('scene.check.wrong', { n: total.wrong })}</span>}
          {total.open - missing > 0 && <span>{t('scene.check.open', { n: total.open - missing })}</span>}
          {missing > 0 && <span>{t('scene.check.missing', { n: missing })}</span>}
        </p>
      )}
    </div>
  );
}

/** Time: run, pause, one step, from the beginning, the speed, the clock. */
export function SceneTime({ program, onTool, listeners }: { program: Program; onTool: (tool: SceneTool) => void; listeners: Listeners }) {
  const t = useT();
  useFresh(listeners);
  const scene = program.world?.scene ?? null;
  if (scene === null || program.sim === null || !scene.moves) return null;
  const going = program.status === 'running' || program.sleeping;
  return (
    <div className="sc-time" role="group" aria-label={t('scene.run.label')}>
      <button type="button" className="wk-btn wk-btn-line" data-tool="run" onClick={() => onTool({ type: 'run' })}>
        <Icon name={going ? 'pause' : 'play'} />{t(going ? 'scene.run.pause' : 'scene.run.start')}
      </button>
      <button type="button" className="wk-btn wk-btn-line" data-tool="step" onClick={() => onTool({ type: 'step' })}>{t('scene.run.step')}</button>
      <button type="button" className="wk-btn wk-btn-line" data-tool="begin" onClick={() => onTool({ type: 'begin' })}>{t('scene.run.begin')}</button>
      <span className="sc-paces" role="group" aria-label={t('scene.run.pace')}>
        {PACES.map((p, i) => (
          <button key={p} type="button" className={`sc-pace${Math.abs(program.pace - p) < 1e-9 ? ' is-on' : ''}`} aria-pressed={Math.abs(program.pace - p) < 1e-9} data-pace={p}
            onClick={() => onTool({ type: 'pace', pace: p })}>{t(`scene.run.pace${i + 1}`)}</button>
        ))}
      </span>
      <output className="sc-clock">{numberText(toNum(program.env.t), toNum(program.env.t) < 10 ? 2 : 1, 's')}</output>
      {program.behind && <p className="sc-hint">{t('scene.run.behind')}</p>}
    </div>
  );
}

export interface SceneToolsProps extends SceneBoxProps {
  readonly locked: boolean;
  readonly onTool: (tool: SceneTool) => void;
  readonly listeners: Listeners;
  /** On a workbench the box and the time stand elsewhere: only „Check" here. */
  readonly benched?: boolean;
}

/** Under the drawing (no workbench): the box, „Check", the time. */
export function SceneTools({ program, version, locked, held, onHeld, values, onValue, onCard, onTool, listeners, benched = false }: SceneToolsProps) {
  useFresh(listeners);
  void version;
  const scene = program.world?.scene ?? null;
  if (scene === null) return null;
  return (
    <div className="sc-tools">
      {!locked && !benched && <SceneBox program={program} version={version} held={held} onHeld={onHeld} values={values} onValue={onValue} onCard={onCard} />}
      <SceneCheck program={program} locked={locked} onTool={onTool} />
      {!benched && <SceneTime program={program} onTool={onTool} listeners={listeners} />}
    </div>
  );
}
