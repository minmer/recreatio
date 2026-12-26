/**
 * 2026-12-26 — DIE KARTE EINER GRUPPE VON WELTEN (documentation/COGITA-WORLDS.md, 4b): das Meer, und jede Welt darin eine runde Insel — so
 * gross, wie sie Türme hat, mit ihrer Küste, ihren Gebieten (je grüner, desto mehr davon ist gewonnen) und ihren Türmen; am Ufer ein Ring,
 * wie viel davon der Lernende hat. Wer einander braucht, liegt beieinander, und ein Fährweg verbindet sie. Jede Insel ist ein Link.
 *
 * Leicht: ein SVG aus den Höhenkarten, einmal gezeichnet — kein Modell, kein 3D, nichts je Bild. Und still: auf ihr bewegt sich nichts; in eine
 * Welt hinein und wieder heraus führt der eine Wechsel der Bühne. Auf einem Handy bleibt sie gross genug für Finger und Namen: ist sie breiter
 * als das Bild, verschiebt man das Meer, und die Insel, aus der man kam, steht zuerst da.
 * Was sie zeigt, rechnet `groupLand.ts`; wo die Inseln liegen, `groupLayout.ts`.
 */

import { useId, useLayoutEffect, useMemo, useRef } from 'react';

import { useT } from '../../core/i18n';
import { useWidth } from '../../ui/useWidth';
import { groupBox, layoutGroup } from './groupLayout';
import { ferry, groupScale, landOf, LINE, SHORE, spread } from './groupLand';
import { goFrom } from './groupPaths';
import type { HeightMap } from './types';
import './groupMap.css';

/** Eine Welt, wie die Karte und die Liste sie zeigen. */
export interface GroupIsland {
  readonly libraryId: string;
  readonly name: string;
  /** Jeder liest sie: sie wird zuerst gelegt (`groupLayout.ts`) — eine andere verschiebt nie, was ein Besucher sieht. */
  readonly open: boolean;
  readonly map: HeightMap | null;
  /** Welche Türme er hat (`hadIn`) — `null`: noch nicht nachgesehen. */
  readonly had: ReadonlySet<number> | null;
  /** Man kam aus ihr. */
  readonly here: boolean;
  readonly href: string;
  /** „25 von 100", „100 Türme", „noch nicht nachgesehen". */
  readonly says: string;
}

/** Auf einem breiten Bild soll die ganze Karte zu sehen sein: höchstens dieser Teil der Höhe des Fensters (für die Namen darf sie noch etwas wachsen). */
const HIGH = 0.64;
const NARROW = 640;

export function GroupMap({ name, worlds, needs }: { readonly name: string; readonly worlds: readonly GroupIsland[]; readonly needs: ReadonlyMap<string, ReadonlyMap<string, number>> }) {
  const t = useT();
  const id = useId();
  const [ref, wide] = useWidth();
  const placed = useMemo(() => layoutGroup(worlds.map((w) => ({ libraryId: w.libraryId, open: w.open, towers: w.map?.ids.length ?? 0 })), needs), [worlds, needs]);
  const here = t('worldGroups.here');
  const drawn = useMemo(() => {
    if (wide === 0 || placed.length === 0) return null;
    const rem = Number.parseFloat(window.getComputedStyle(document.documentElement).fontSize) || 16;
    const px = { name: 0.875 * rem, small: 0.75 * rem };
    const k = groupScale(placed, wide, wide < NARROW ? 0 : window.innerHeight * HIGH);
    const by = new Map(worlds.map((w) => [w.libraryId, w] as const));
    const list = placed.map((p) => by.get(p.libraryId)!);
    const { discs, labels } = spread(placed, k, list.map((w) => ({ name: w.name, small: w.here ? [w.says, here] : [w.says] })), px);
    /* Der Rahmen: Inseln und Namen, mit Ufer; ist er schmaler als das Bild, steht die Gruppe in der Mitte. */
    const box = groupBox(discs.map((d, i) => ({ libraryId: String(i), ...d })));
    const x0 = Math.min(box.x, ...labels.map((l) => l.box.x)) - SHORE, y0 = Math.min(box.y, ...labels.map((l) => l.box.y)) - SHORE;
    const x1 = Math.max(box.x + box.w, ...labels.map((l) => l.box.x + l.box.w)) + SHORE, y1 = Math.max(box.y + box.h, ...labels.map((l) => l.box.y + l.box.h)) + SHORE;
    const w = Math.max(wide, Math.ceil(x1 - x0)), h = Math.ceil(y1 - y0);
    const left = Math.round(x0 - (w - (x1 - x0)) / 2);
    const lands = list.map((one, i) => landOf(one.map, one.had, discs[i]!.x, discs[i]!.y, discs[i]!.r));
    const at = new Map(placed.map((p, i) => [p.libraryId, i] as const));
    const ways: { readonly key: string; readonly d: string }[] = [];
    for (const [a, l] of needs) for (const b of l.keys()) {
      const i = at.get(a), j = at.get(b);
      if (i === undefined || j === undefined || ways.some((x) => x.key === `${j}-${i}`)) continue;
      ways.push({ key: `${i}-${j}`, d: ferry(discs[i]!, discs[j]!) });
    }
    return { list, discs, labels, lands, ways, w, h, left, top: Math.floor(y0), px };
  }, [placed, worlds, needs, wide, here]);

  /* Breiter als das Bild: die Insel, aus der man kam, steht in der Mitte, ohne Bewegung — auch wenn weitere Welten antworten oder das Bild
     sich ändert, bis jemand das Meer selbst verschiebt. */
  const moved = useRef(false);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el === null || drawn === null || moved.current) return;
    const i = Math.max(0, drawn.list.findIndex((w) => w.here));
    el.scrollLeft = drawn.discs[i]!.x - drawn.left - el.clientWidth / 2;
  }, [drawn, ref]);

  return (
    <div className="gm" ref={ref} data-group-map={worlds.length} onPointerDown={() => { moved.current = true; }} onWheel={() => { moved.current = true; }} onKeyDown={() => { moved.current = true; }}>
      {drawn !== null && (
        <svg className="gm-sea" width={drawn.w} height={drawn.h} viewBox={`${drawn.left} ${drawn.top} ${drawn.w} ${drawn.h}`} role="group" aria-label={t('worldGroups.mapOf', { name })}>
          <g aria-hidden="true">{drawn.ways.map((x) => <path key={x.key} className="gm-way" d={x.d} />)}</g>
          {drawn.list.map((w, i) => {
            const d = drawn.discs[i]!, land = drawn.lands[i], label = drawn.labels[i]!;
            const all = w.map?.ids.length ?? 0;
            const share = w.had === null || all === 0 ? 0 : (100 * w.had.size) / all;
            return (
              <a key={w.libraryId} href={w.href} onClick={(e) => goFrom(e, w.href)} className={`gm-isle${w.here ? ' is-here' : ''}${share >= 100 ? ' is-whole' : ''}`}
                aria-label={w.here ? `${w.name}: ${w.says}. ${here}` : `${w.name}: ${w.says}`} data-group-world={w.libraryId} data-group-had={w.had === null ? '' : w.had.size} data-group-all={all}>
                <circle className="gm-water" cx={d.x} cy={d.y} r={d.r} />
                {land === null || land === undefined ? <circle className="gm-coast is-unknown" cx={d.x} cy={d.y} r={0.6 * d.r} /> : (
                  <>
                    <clipPath id={`${id}-${i}`}><path d={land.coast} /></clipPath>
                    <path className="gm-beach" d={land.coast} />
                    <path className={`gm-land is-w${land.regions.length === 0 ? land.won : 0}`} d={land.coast} />
                    <g clipPath={`url(#${id}-${i})`}>{land.regions.map((r, j) => <path key={j} className={`gm-land is-w${r.won}${r.inner ? ' is-inner' : ''}`} d={r.d} />)}</g>
                    {land.rest !== '' && <path className="gm-tower" d={land.rest} strokeWidth={land.dot} />}
                    {land.had !== '' && <path className="gm-tower is-rim" d={land.had} strokeWidth={land.dot + 2.4} />}
                    {land.had !== '' && <path className="gm-tower is-had" d={land.had} strokeWidth={land.dot + 0.6} />}
                  </>
                )}
                <circle className="gm-shore" cx={d.x} cy={d.y} r={d.r} />
                {share > 0 && <circle className="gm-share" cx={d.x} cy={d.y} r={d.r} pathLength={100} strokeDasharray={`${Math.max(1.5, share)} 100`} transform={`rotate(-90 ${d.x} ${d.y})`} />}
                {w.here && <circle className="gm-ring" cx={d.x} cy={d.y} r={d.r + 4.5} />}
                <text x={label.x} y={label.y} textAnchor={label.anchor}>
                  {label.lines.map((l, j) => <tspan key={j} className="gm-name" x={label.x} dy={j === 0 ? 0 : LINE * drawn.px.name}>{l}</tspan>)}
                  <tspan className="gm-says" x={label.x} dy={LINE * drawn.px.small + 1}>{w.says}</tspan>
                  {w.here && <tspan className="gm-here" x={label.x} dy={LINE * drawn.px.small}>{here}</tspan>}
                </text>
              </a>
            );
          })}
        </svg>
      )}
    </div>
  );
}
