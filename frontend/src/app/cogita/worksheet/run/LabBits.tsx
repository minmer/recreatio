/**
 * 2026-12-13 (L1–L9) — DER ARBEITSRAUM ALS LABOR (documentation/cogita-workspaces/SUMMARY.md „Labore"), die Ansichten:
 * <code>
 *   IntroView     die Einführung als EINE lesbare Seite (Titelbild, Rolle, Lage, Ziel, Erfolg, Grenzen) → „Beginnen" zeigt die Karte
 *   TaskMap       die Karte der Aufgaben: Stufen von oben nach unten (`graphLayout`), Kanten = „braucht", ein Zeichen je Zustand; ein
 *                 Tipp wählt eine Aufgabe → darunter ihre Orientierung und „Öffnen" (zu: was fehlt, was zuerst)
 *   OrientBlock   was wir wissen (verfasst + die Befunde, die die Aufgabe braucht), was wir herausfinden, warum — drei Zeichen, nie leer
 *   AddedCard     „Ins Notizbuch": die Aussage, die eben dazukam (nach einem Fehler unter der Erklärung), die eigene Antwort klein daneben
 *   WsMarkup      Markup mit {{material:…}} als Verweis, der das Material an Ort und Stelle öffnet
 *   PictureView   ein Bild (Medium oder Grafik der Baza) mit Alternativtext und Unterschrift
 * </code>
 */

import { useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { Modal } from '../../../ui/Modal';
import { TexText } from '../../../ui/tex/Tex';
import { mediaDocOf } from '../../story/storyCore';
import { Markup, useCtx } from '../../ui';
import { briefOf, DELIVERABLE, resourcesOf, type Picture, type Resource, type Workspace } from '../../workspace/workspace';
import { taskAvailability, unlockFrontier, type Availability } from '../../workspace/workspaceGraph';
import { orientationOf, statementOf } from '../../workspace/workspaceLab';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { findingText, type WorkspaceProgress, type WorkspaceState } from '../../workspace/workspaceState';
import { graphLayout } from '../editor/editModel';
import { DoFirst, LockReasons, StateGlyph, taskName, type GlyphState } from './bits';
import { GraphicView, MediaView, ResourceBody } from './ResourcesTab';

/* -- Bilder ------------------------------------------------------------------------------------------------------------- */

/** Ein Bild: ein Medium der Baza (ein Bild gleich), sonst eine Grafik; fehlt beides, sein Name. */
export function PictureView({ picture, className }: { picture: Picture; className?: string }) {
  const { lib } = useCtx();
  const isMedia = useMemo(() => mediaDocOf(lib, picture.ref) !== null, [lib, lib.revision, picture.ref]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <figure className={`wsp-picture${className === undefined ? '' : ` ${className}`}`} data-wsp-picture={picture.ref} data-wsp-picture-alt={picture.alt === undefined ? 'none' : undefined}
      {...(isMedia || picture.alt === undefined ? {} : { role: 'img', 'aria-label': picture.alt })}>
      {isMedia ? <MediaView src={picture.ref} name={picture.alt ?? ''} /> : <GraphicView src={picture.ref} />}
      {picture.caption !== undefined && <figcaption className="cg-muted">{picture.caption}</figcaption>}
    </figure>
  );
}

/* -- Markup mit Material ------------------------------------------------------------------------------------------------ */

const MATERIAL = /\{\{\s*material:([^}]+?)\s*\}\}/g;
const MATERIAL_HREF = '#wsp-material:';

/**
 * Markup des Raums: {{material:<id>}} (auch "@arkusz#material") wird ein Verweis mit dem Namen des Materials, ein Klick öffnet es an
 * Ort und Stelle (über dem Inhalt, die Stelle bleibt). Unbekannt: die Kennung als Text (die Prüfung meldet es).
 */
export function WsMarkup({ text, ws, avail }: { text: string; ws: Workspace; avail?: ReadonlyMap<string, Availability> }) {
  const t = useT();
  const [open, setOpen] = useState<Resource | null>(null);
  const all = useMemo(() => resourcesOf(ws), [ws]);
  const shown = useMemo(() => text.replace(MATERIAL, (_, raw: string) => {
    const id = raw.trim();
    const r = all.find((x) => x.id === id);
    return r === undefined ? id : `[${(r.name || r.id).replace(/[[\]]/g, '')}](${MATERIAL_HREF}${encodeURIComponent(r.id)})`;
  }), [text, all]);
  const click = (e: MouseEvent<HTMLDivElement>) => {
    const a = (e.target as Element | null)?.closest?.(`a[href^="${MATERIAL_HREF}"]`);
    if (a === null || a === undefined) return;
    e.preventDefault();
    const id = decodeURIComponent((a.getAttribute('href') ?? '').slice(MATERIAL_HREF.length));
    setOpen(all.find((r) => r.id === id) ?? null);
  };
  const lock = open === null ? undefined : avail?.get(open.id);
  return (
    <div className="wsp-markup" onClickCapture={click} data-wsp-material-links={shown === text ? undefined : (shown.match(/#wsp-material:/g) ?? []).length}>
      <Markup text={shown} />
      {open !== null && (
        <Modal title={open.name || open.id} onClose={() => setOpen(null)} wide>
          <div data-wsp-material-open={open.id}>
            {lock !== undefined && lock.state === 'locked' ? <p className="cg-muted">{t('cogitaWorkspace.lab.material.locked')}</p> : <ResourceBody resource={open} />}
            {open.shared !== undefined && <p className="cg-muted wsp-shared-from" data-wsp-shared-from={open.shared.sheet}><Icon name="link" /> {t('cogitaWorkspace.lab.material.from', { sheet: open.shared.title })}</p>}
          </div>
        </Modal>
      )}
    </div>
  );
}

/* -- Einführung --------------------------------------------------------------------------------------------------------- */

/** Hat der Raum eine Einführung (ein neuer Raum mit Auftrag)? Ein alter Arkusz zeigt seine Geschichte wie bisher. */
export const hasIntro = (ws: Workspace): boolean => ws.extended && briefOf(ws) !== null;

/** DIE EINFÜHRUNG als eine Seite — beim ersten Öffnen vor der Karte, danach jederzeit über ihr Zeichen. */
export function IntroView({ ws, onStart, seen }: { ws: Workspace; onStart: () => void; seen: boolean }) {
  const t = useT();
  const b = briefOf(ws);
  if (b === null) return null;
  return (
    <section className="wsp-pane wsp-intro" data-wsp-pane="zlecenie" data-wsp-intro={seen ? 'seen' : 'first'}>
      {b.image !== undefined && <PictureView picture={b.image} className="wsp-cover" />}
      <header className="ws-head">
        <h2 className="ws-title">{ws.name}</h2>
        {ws.subject !== undefined && <p className="cg-muted ws-subject">{ws.subject}</p>}
      </header>
      {b.role !== undefined && <p className="wsp-role" data-wsp-role="">{t('cogitaWorkspace.brief.youAre', { role: b.role })}</p>}
      {b.context !== undefined && <div className="ws-story wsp-intro-context" data-wsp-context=""><WsMarkup text={b.context} ws={ws} /></div>}
      {b.objective !== undefined && (
        <div className="wsp-intro-part" data-wsp-objective="">
          <h3><Icon name="task" />{t('cogitaWorkspace.brief.objective')}</h3>
          <p className="wsp-objective"><TexText text={b.objective} /></p>
        </div>
      )}
      {b.success.length > 0 && (
        <div className="wsp-intro-part" data-wsp-success={b.success.length}>
          <h3><Icon name="check" />{t('cogitaWorkspace.brief.success')}</h3>
          <ul className="wsp-success">{b.success.map((c, i) => <li key={i}><TexText text={c} /></li>)}</ul>
        </div>
      )}
      {b.constraints.length > 0 && (
        <div className="wsp-intro-part" data-wsp-constraints={b.constraints.length}>
          <h3><Icon name="alert" />{t('cogitaWorkspace.brief.constraints')}</h3>
          <ul>{b.constraints.map((c, i) => <li key={i}><TexText text={c} /></li>)}</ul>
        </div>
      )}
      <button type="button" className="wk-btn ws-wide" onClick={onStart} data-wsp-intro-start=""><Icon name="map" />{seen ? t('cogitaWorkspace.lab.intro.toMap') : t('cogitaWorkspace.lab.intro.start')}</button>
    </section>
  );
}

/* -- Orientierung ------------------------------------------------------------------------------------------------------- */

/** Was wir wissen, was wir herausfinden, warum — kompakt, drei Zeichen; nichts zu sagen: nichts. Ersetzt im neuen Raum die „Eingänge". */
export function OrientBlock({ plan, state, task }: { plan: WorkspacePlan; state: WorkspaceState; task: string }) {
  const t = useT();
  const v = orientationOf(plan, state, task);
  if (v === null) return null;
  const ws = plan.ws;
  const known = v.known !== undefined || v.facts.length > 0;
  const discover = v.discover !== undefined || v.discoverFindings.length > 0;
  return (
    <section className="wsp-orient" data-wsp-orient="" aria-label={t('cogitaWorkspace.lab.orient.label')}>
      {known && (
        <div className="wsp-orient-part is-known" data-wsp-orient-known={v.facts.length} {...(v.facts.length === 0 ? {} : { 'data-wsp-inputs': v.facts.length })}>
          <Icon name="book" label={t('cogitaWorkspace.lab.orient.known')} />
          <div>
            <h4>{t('cogitaWorkspace.lab.orient.known')}</h4>
            {v.known !== undefined && <WsMarkup text={v.known} ws={ws} />}
            {v.facts.length > 0 && (
              <ul className="wsp-orient-facts">
                {v.facts.map((f) => (
                  <li key={f.finding} data-wsp-input={f.finding} data-wsp-input-ready={f.ready || undefined}>
                    {f.ready ? <WsMarkup text={f.text} ws={ws} /> : <span>{f.text} <span className="cg-muted">{t('cogitaWorkspace.notebook.pending')}</span></span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
      {discover && (
        <div className="wsp-orient-part is-discover" data-wsp-orient-discover="">
          <Icon name="search" label={t('cogitaWorkspace.lab.orient.discover')} />
          <div>
            <h4>{t('cogitaWorkspace.lab.orient.discover')}</h4>
            {v.discover !== undefined ? <WsMarkup text={v.discover} ws={ws} /> : <p>{v.discoverFindings.join(' · ')}</p>}
          </div>
        </div>
      )}
      {v.why !== undefined && (
        <div className="wsp-orient-part is-why" data-wsp-orient-why="">
          <Icon name="bulb" label={t('cogitaWorkspace.lab.orient.why')} />
          <div>
            <h4>{t('cogitaWorkspace.lab.orient.why')}</h4>
            <WsMarkup text={v.why} ws={ws} />
          </div>
        </div>
      )}
    </section>
  );
}

/* -- Ins Notizbuch ------------------------------------------------------------------------------------------------------ */

/** Was ein Befund im Notizbuch sagt: die Aussage, sonst „Name: Wert" (der richtige — nie die falsche Eingabe). */
export function noteText(plan: WorkspacePlan, state: WorkspaceState, finding: string): { text: string; given?: string; statement: boolean } | null {
  const pf = plan.findings.get(finding);
  if (pf === undefined) return null;
  const st = statementOf(plan, state, finding);
  if (st !== null) return { text: st.text, statement: true, ...(st.given === undefined ? {} : { given: st.given }) };
  const sub = state.submissions.get(finding);
  const value = pf.key !== null ? findingText(pf.key) : sub?.text ?? '';
  const given = sub !== undefined && sub.grade !== 'right' && sub.grade !== 'open' && sub.text !== '' ? sub.text : undefined;
  return { text: value === '' ? pf.finding.name : `${pf.finding.name}: ${value}`, statement: false, ...(given === undefined ? {} : { given }) };
}

/** „Ins Notizbuch" — gleich nach der Antwort (nach einem Fehler UNTER der Erklärung der Karte). */
export function AddedCard({ plan, state, finding, onOpen }: { plan: WorkspacePlan; state: WorkspaceState; finding: string; onOpen?: () => void }) {
  const t = useT();
  const n = noteText(plan, state, finding);
  if (n === null) return null;
  return (
    <aside className="wsp-added" role="status" data-wsp-added={finding} data-wsp-added-statement={n.statement || undefined}>
      <Icon name="compose" />
      <div className="wsp-added-body">
        <strong className="wsp-added-title">{t('cogitaWorkspace.lab.added.title')}</strong>
        <WsMarkup text={n.text} ws={plan.ws} />
        {n.given !== undefined && <p className="cg-muted wsp-given" data-wsp-given="">{t('cogitaWorkspace.lab.added.given', { given: n.given })}</p>}
      </div>
      {onOpen !== undefined && <button type="button" className="wk-link-btn wsp-added-open" onClick={onOpen} title={t('cogitaWorkspace.run.openNotebook')} aria-label={t('cogitaWorkspace.run.openNotebook')} data-wsp-added-open=""><Icon name="next" /></button>}
    </aside>
  );
}

/* -- Die Karte der Aufgaben --------------------------------------------------------------------------------------------- */

const NODE_W = 152;
const NODE_H = 64;
const GAP_X = 16;
const GAP_Y = 44;
const PAD = 10;
const ROW_MAX = 4;

/** Gibt es etwas zu zeichnen (ein neuer Raum mit mindestens einer Abhängigkeit)? */
/** Eine Karte nur, wenn Aufgaben aufeinander aufbauen — Kanten nur ins Ergebnis zeigen keinen Weg (L2). */
/* Die Karte zeigt nur unmittelbare Abhängigkeiten: eine Kante a→b fällt weg, wenn b von a auch über einen längeren Weg
   erreichbar ist (transitive Reduktion) — „1 → Ende“ steht nicht neben „1 → 4 → Ende“. */
export function withoutShortcuts<E extends { from: string; to: string }>(edges: E[]): E[] {
  const out = new Map<string, string[]>();
  for (const e of edges) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const reachesAvoiding = (from: string, to: string): boolean => {
    const seen = new Set<string>();
    const stack = (out.get(from) ?? []).filter((n) => n !== to);
    while (stack.length > 0) {
      const n = stack.pop()!;
      if (n === to) return true;
      if (seen.has(n)) continue;
      seen.add(n);
      stack.push(...(out.get(n) ?? []));
    }
    return false;
  };
  return edges.filter((e) => !reachesAvoiding(e.from, e.to));
}

export const hasMap = (ws: Workspace): boolean => ws.extended && graphLayout(ws).edges.some((e) => e.to !== DELIVERABLE);

export interface TaskMapProps {
  readonly plan: WorkspacePlan;
  readonly whole: WorkspacePlan;
  readonly state: WorkspaceState;
  readonly progress: WorkspaceProgress;
  readonly ignoreLocks: boolean;
  /** Die gewählte Aufgabe (zuerst die zuletzt geöffnete, sonst die nächste). */
  readonly initial: string | null;
  readonly onOpen: (task: string) => void;
  readonly onResult?: () => void;
  /** T7 — wie vorbereitet (gekonnte / gebrauchte Türme je Aufgabe). */
  readonly prepared?: ReadonlyMap<string, { readonly mastered: number; readonly total: number }>;
}

const begun = (state: WorkspaceState, id: string): boolean => (state.hints.get(id) ?? 0) > 0 || [...state.marks.keys()].some((k) => k.startsWith(`${id}|`));

export function TaskMap({ plan, whole, state, progress, ignoreLocks, initial, onOpen, onResult, prepared }: TaskMapProps) {
  const t = useT();
  const ws = whole.ws;
  const layout = useMemo(() => graphLayout(ws), [ws]);
  const shownIds = useMemo(() => new Set([...plan.tasks.map((p) => p.id), ...(ws.deliverable === null ? [] : [DELIVERABLE])]), [plan, ws]);
  const nodes = layout.nodes.filter((n) => shownIds.has(n.id));
  /* Wie viele Knoten in eine Reihe passen — gemessen am Kasten (im Effekt, nie beim Zeichnen); vor dem Messen ROW_MAX. */
  const box = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState<number | null>(null);
  useEffect(() => {
    const el = box.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => setFit(Math.max(1, Math.floor((el.clientWidth - PAD * 2 + GAP_X) / (NODE_W + GAP_X))));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const rowMax = Math.min(ROW_MAX, fit ?? ROW_MAX);
  /* Stufen von oben nach unten, je Stufe nebeneinander und mittig; eine breite Stufe (viele unabhängige Aufgaben) bricht nach
     ROW_MAX Knoten (auf schmalen Schirmen nach so vielen, wie passen) in die nächste Reihe um — sonst stünde der Rest der Karte weit rechts außerhalb des Ausschnitts (Fahrt L7). */
  const levels = [...new Set(nodes.map((n) => n.level))].sort((a, b) => a - b);
  const rows = levels.flatMap((l) => {
    const all = nodes.filter((n) => n.level === l);
    return Array.from({ length: Math.ceil(all.length / rowMax) }, (_, i) => all.slice(i * rowMax, (i + 1) * rowMax));
  });
  const widest = Math.max(1, ...rows.map((x) => x.length));
  const width = PAD * 2 + widest * NODE_W + (widest - 1) * GAP_X;
  const height = PAD * 2 + rows.length * NODE_H + Math.max(0, rows.length - 1) * GAP_Y;
  const pos = new Map<string, { x: number; y: number }>();
  rows.forEach((row, ri) => {
    const rowW = row.length * NODE_W + (row.length - 1) * GAP_X;
    row.forEach((n, i) => pos.set(n.id, { x: (width - rowW) / 2 + i * (NODE_W + GAP_X), y: PAD + ri * (NODE_H + GAP_Y) }));
  });
  const pairs = withoutShortcuts([...new Map(layout.edges.filter((e) => pos.has(e.from) && pos.has(e.to)).map((e) => [`${e.from}>${e.to}`, e] as const)).values()]);
  const avail = useMemo(() => taskAvailability(ws, state.done), [ws, state.done]);
  const next = progress.next;
  const [selected, setSelected] = useState<string | null>(() => (initial !== null && pos.has(initial) ? initial : next ?? nodes[0]?.id ?? null));
  /* Die gewählte Aufgabe steht beim Zurückkehren in der Mitte des Ausschnitts (ein schmaler Schirm rollt quer). */
  useEffect(() => {
    const el = box.current;
    const p = selected === null ? undefined : pos.get(selected);
    if (el === null || p === undefined || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = Math.max(0, p.x + NODE_W / 2 - el.clientWidth / 2);
  }, [rowMax]); // eslint-disable-line react-hooks/exhaustive-deps

  const glyphOf = (id: string): GlyphState => {
    if (id === DELIVERABLE) return state.done.has(DELIVERABLE) ? 'done' : !ignoreLocks && avail.get(DELIVERABLE)?.state === 'locked' ? 'locked' : 'ready';
    if (state.done.has(id)) return 'done';
    if (!ignoreLocks && avail.get(id)?.state === 'locked') return 'locked';
    return begun(state, id) ? 'progress' : 'ready';
  };
  const stateText = (g: GlyphState): string => (g === 'done' ? t('cogitaWorkspace.list.done') : g === 'locked' ? t('cogitaWorkspace.lab.map.locked')
    : g === 'progress' ? t('cogitaWorkspace.lab.map.progress') : t('cogitaWorkspace.lab.map.ready'));
  const sel = selected === null ? undefined : nodes.find((n) => n.id === selected);
  const selPlan = sel === undefined || sel.id === DELIVERABLE ? undefined : plan.tasks.find((p) => p.id === sel.id);
  const selGlyph = sel === undefined ? null : glyphOf(sel.id);
  const selLock = sel === undefined ? undefined : avail.get(sel.id);

  return (
    <div className="wsp-map-wrap" data-wsp-map={nodes.length}>
      <div className="wsp-map" ref={box} role="group" aria-label={t('cogitaWorkspace.lab.map.label')}>
        <svg className="wsp-map-canvas" width={width} height={height} viewBox={`0 0 ${width} ${height}`} data-wsp-map-edges={pairs.length}>
          <defs>
            <marker id="wsp-map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="wsp-map-arrow" />
            </marker>
          </defs>
          {pairs.map((e) => {
            const a = pos.get(e.from)!;
            const b = pos.get(e.to)!;
            const x1 = a.x + NODE_W / 2;
            const y1 = a.y + NODE_H;
            const x2 = b.x + NODE_W / 2;
            const y2 = b.y;
            const back = y2 <= y1;
            const d = back
              ? `M ${a.x + NODE_W} ${a.y + NODE_H / 2} C ${a.x + NODE_W + GAP_X * 2} ${a.y + NODE_H / 2}, ${b.x + NODE_W + GAP_X * 2} ${b.y + NODE_H / 2}, ${b.x + NODE_W} ${b.y + NODE_H / 2}`
              : `M ${x1} ${y1} C ${x1} ${(y1 + y2) / 2}, ${x2} ${(y1 + y2) / 2}, ${x2} ${y2 - 2}`;
            const lit = state.done.has(e.from);
            return <path key={`${e.from}>${e.to}`} d={d} className={`wsp-map-edge is-${e.kind}${lit ? ' is-lit' : ''}`} markerEnd="url(#wsp-map-arrow)" data-wsp-map-edge={`${e.from}>${e.to}`} />;
          })}
          {nodes.map((n) => {
            const p = pos.get(n.id)!;
            const g = glyphOf(n.id);
            const tp = plan.tasks.find((x) => x.id === n.id);
            const isResult = n.id === DELIVERABLE;
            const title = isResult ? (ws.deliverable?.title || t('cogitaWorkspace.tabs.wynik')) : (tp?.task?.title || t('cogitaWorksheet.taskN', { n: tp?.n ?? 0 }));
            const purpose = tp?.phase?.purpose ?? 'core';
            const prep = prepared?.get(n.id);
            const prepText = prep === undefined ? '' : ` · ${prep.mastered >= prep.total ? t('cogitaTeach.preparedAll') : t('cogitaTeach.prepared', { n: prep.mastered, count: prep.total })}`;
            return (
              <foreignObject key={n.id} x={p.x} y={p.y} width={NODE_W} height={NODE_H}>
                <button type="button" className={`wsp-map-node ws-purpose-${purpose} is-${g}${isResult ? ' is-result' : ''}${n.id === selected ? ' is-selected' : ''}${n.id === next ? ' is-next' : ''}`}
                  aria-pressed={n.id === selected} title={`${title} — ${stateText(g)}${prepText}`} onClick={() => setSelected(n.id)}
                  {...(prep === undefined ? {} : { 'data-wsp-prepared': `${prep.mastered}/${prep.total}` })}
                  data-wsp-map-node={n.id} data-wsp-task-state={g === 'done' ? 'done' : g === 'locked' ? 'locked' : 'available'}>
                  <span className="wsp-map-n">{isResult ? <Icon name="trophy" /> : tp?.n}</span>
                  <span className="wsp-map-title">{title}</span>
                  <StateGlyph state={g} label={stateText(g)} />
                </button>
              </foreignObject>
            );
          })}
        </svg>
      </div>
      {sel !== undefined && selGlyph !== null && (
        <article className={`wsp-map-card is-${selGlyph}`} data-wsp-map-card={sel.id} aria-live="polite">
          <h3 className="wsp-map-card-title">
            <StateGlyph state={selGlyph} label={stateText(selGlyph)} />
            {sel.id === DELIVERABLE ? (ws.deliverable?.title || t('cogitaWorkspace.tabs.wynik')) : taskName(t, whole, sel.id)}
          </h3>
          {selPlan !== undefined && <OrientBlock plan={whole} state={state} task={sel.id} />}
          {selGlyph === 'locked' && selLock !== undefined && (
            <>
              <LockReasons reasons={selLock.reasons} plan={whole} onOpen={(id) => setSelected(id)} />
              <DoFirst tasks={unlockFrontier(ws, state.done, sel.id)} plan={whole} onOpen={onOpen} />
            </>
          )}
          {sel.id === DELIVERABLE
            ? onResult !== undefined && <button type="button" className="wk-btn ws-wide" onClick={onResult} data-wsp-map-open={sel.id}><Icon name="trophy" />{t('cogitaWorkspace.lab.map.toResult')}</button>
            : selPlan !== undefined && selPlan.answerable && (
              <button type="button" className={selGlyph === 'locked' ? 'wk-btn wk-btn-line ws-wide' : 'wk-btn ws-wide'} onClick={() => onOpen(sel.id)} data-wsp-map-open={sel.id}>
                <Icon name={selGlyph === 'done' ? 'eye' : 'play'} />
                {selGlyph === 'done' ? t('cogitaWorkspace.lab.map.review') : selGlyph === 'progress' ? t('cogitaWorkspace.lab.map.continue') : t('cogitaWorkspace.lab.map.open')}
              </button>
            )}
        </article>
      )}
    </div>
  );
}
