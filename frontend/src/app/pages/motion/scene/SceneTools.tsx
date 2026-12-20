/**
 * 2026-12-20 — WHAT ONE WORKS WITH, right under the drawing of a scene: the box of parts (tap a part, then where it goes — or
 * drag it there), what can be done with the chosen part (pour, replace, turn …), „Check" with the count of what is right, and
 * time: run, pause, one step, slower and faster, from the beginning. What can be done says the kit, not this file.
 */

import { useState } from 'react';

import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { fmt, toNum } from '../expr';
import type { Program } from '../liveRun';
import type { Thing } from '../liveThings';
import type { Offer } from './actions';
import { numberText } from './visual';
import { useFresh, type Held, type Listeners, type SceneTool } from './tools';

export interface SceneToolsProps {
  readonly program: Program;
  readonly version: number;
  readonly selected: string | null;
  readonly locked: boolean;
  readonly held: Held;
  readonly onHeld: (held: Held) => void;
  /** A part was let go over another one: what can be done with these two comes first. */
  readonly met: { readonly a: string; readonly b: string } | null;
  /** The chosen value of an entry of the box (by its number). */
  readonly values: Readonly<Record<number, number>>;
  readonly onValue: (index: number, value: number) => void;
  readonly onTool: (tool: SceneTool) => void;
  readonly listeners: Listeners;
}

const PACES = [0.05, 0.2, 1, 3] as const;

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

export function SceneTools({ program, version, selected, locked, held, onHeld, met, values, onValue, onTool, listeners }: SceneToolsProps) {
  const t = useT();
  useFresh(listeners);
  void version;
  const world = program.world;
  const scene = world?.scene ?? null;
  if (world === null || scene === null) return null;
  const { spec, marks } = scene;
  const part = selected === null || locked ? undefined : world.get(selected);
  const tray = scene.trayed();
  const boxed = !locked && (spec.parts.length > 0 || tray.length > 0);

  /* What can be done with the chosen part: alone, and with others (one row per action, a button per other part). */
  const deeds: { offer: Offer; partners: Thing[] }[] = [];
  if (part !== undefined && part.ends === null && world.actions !== null) {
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
  const places = part === undefined || part.ends !== null || !world.movable(part) ? []
    : scene.elements().filter((p) => p !== part.place && world.canPut(part, p));
  const placeName = (p: Thing, i: number) => { const own = String(p.env.text ?? '').trim(); return own !== '' ? own : `${scene.sceneOf(p)?.slot?.label || p.kind.spec.label} ${i + 1}`; };
  const boxable = part !== undefined && part.ends === null && world.movable(part) && (part.part !== null || world.fromTray(part));
  const damaged = part !== undefined && toNum(part.env.damaged) > 0;
  const turnable = part !== undefined && part.ends === null && world.canTurn(part);

  const total = marks.any ? marks.total() : null;
  const checks = marks.any && !locked && (marks.mode === 'check' || marks.mode === 'live');
  const told = marks.any && (marks.checked || marks.mode === 'live') && marks.mode !== 'off' && marks.mode !== 'submit';
  const missing = marks.list.filter((m) => m.item === 'missing').length;
  const timed = program.sim !== null && scene.moves;
  const going = program.status === 'running' || program.sleeping;

  if (!boxed && deeds.length === 0 && !boxable && !damaged && !turnable && places.length === 0 && !checks && !told && !timed) return null;
  return (
    <div className="sc-tools">
      {boxed && (
        <div className="sc-box" data-box="" role="group" aria-label={t('scene.box.label')}>
          <p className="sc-hint">{t(held === null ? 'scene.box.hint' : 'scene.box.held')}</p>
          <div className="sc-card-row">
            {spec.parts.map((p, i) => {
              const left = world.left(i);
              const key = `part:${i}`;
              const kind = world.kinds.get(p.kind);
              const value = values[i] ?? p.values[0];
              const words = p.label || kind?.spec.label || p.kind;
              return (
                <span key={key} className="sc-part">
                  <button type="button" data-held={key} className={`sc-card-btn${held === key ? ' is-held' : ''}`} disabled={left <= 0}
                    aria-pressed={held === key} onClick={() => onHeld(held === key ? null : key)}>
                    {words}
                    {Number.isFinite(left) && <span className="sc-part-left">{t('scene.box.left', { n: left })}</span>}
                  </button>
                  {p.prop !== null && p.values.length > 1 && (
                    <select className="sc-part-value" aria-label={t('scene.box.value', { name: words })} value={String(value)} onChange={(e) => onValue(i, Number(e.currentTarget.value))}>
                      {p.values.map((v) => <option key={v} value={String(v)}>{world.captionFor(i, v) || fmt(v, 6)}</option>)}
                    </select>
                  )}
                </span>
              );
            })}
            {tray.map((x) => {
              const key = `tray:${x.id}`;
              return (
                <button key={key} type="button" data-held={key} className={`sc-card-btn${held === key ? ' is-held' : ''}`}
                  aria-pressed={held === key} onClick={() => onHeld(held === key ? null : key)}>
                  {scene.textOf(x)}
                </button>
              );
            })}
          </div>
        </div>
      )}
      {part !== undefined && (deeds.length > 0 || boxable || damaged || turnable || places.length > 0) && (
        <div className="sc-deeds" role="group" aria-label={t('scene.tools.label', { name: scene.textOf(part) })}>
          {deeds.map((d) => <Deed key={`${part.id}.${d.offer.name}`} offer={d.offer} a={part} partners={d.partners} program={program} onTool={onTool} />)}
          {(boxable || damaged || turnable || places.length > 0) && (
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
            </div>
          )}
        </div>
      )}
      {(checks || told) && (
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
      )}
      {timed && (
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
      )}
    </div>
  );
}
