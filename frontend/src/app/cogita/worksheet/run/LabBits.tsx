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
import { LevelMark } from '../../../ui/LevelMark';
import { Modal } from '../../../ui/Modal';
import { mediaDocOf } from '../../story/storyCore';
import { Markup, useCtx } from '../../ui';
import { briefOf, DELIVERABLE, resourcesOf, type Picture, type Resource, type Workspace } from '../../workspace/workspace';
import { taskAvailability, unlockFrontier, type Availability } from '../../workspace/workspaceGraph';
import { MATERIAL_HREF, orientationOf, statementOf, viewMarkup } from '../../workspace/workspaceLab';
import type { WorkspacePlan } from '../../workspace/workspacePlan';
import { findingText, shownText, type WorkspaceProgress, type WorkspaceState } from '../../workspace/workspaceState';
import type { TaskStanding } from '../../workspace/taskLevels';
import { graphLayout } from '../editor/editModel';
import { DoFirst, LockReasons, StateGlyph, taskName, type GlyphState } from './bits';
import { GraphicView, MediaView, ResourceBody } from './ResourcesTab';
import { levelWord } from './levelWords';
import { edgePath, layoutMap, withoutShortcuts } from './mapLayout';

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

/** Der Name eines Materials des Raums (`null`: gibt es nicht — dann steht im Text nichts). */
const nameIn = (all: readonly Resource[]) => (id: string): string | null => { const r = all.find((x) => x.id === id); return r === undefined ? null : r.name || r.id; };

/** EIN MATERIAL AN ORT UND STELLE (über dem Inhalt; Antworten und Stelle darunter bleiben) — für Verweise im Text und Chips an einer Frage. */
function MaterialModal({ resource: open, ws, avail, onClose }: { resource: Resource; ws?: Workspace; avail?: ReadonlyMap<string, Availability>; onClose: () => void }) {
  const t = useT();
  const lock = avail?.get(open.id);
  return (
    <Modal title={open.name || open.id} onClose={onClose} wide>
      <div data-wsp-material-open={open.id}>
        {lock !== undefined && lock.state === 'locked' ? <p className="cg-muted">{t('cogitaWorkspace.lab.material.locked')}</p> : <ResourceBody resource={open} {...(ws === undefined ? {} : { ws })} />}
        {open.shared !== undefined && <p className="cg-muted wsp-shared-from" data-wsp-shared-from={open.shared.sheet}><Icon name="link" /> {t('cogitaWorkspace.lab.material.from', { sheet: open.shared.title })}</p>}
      </div>
    </Modal>
  );
}

/**
 * Markup des Raums — 2026-12-14 (L14) JEDER Text, der dem Lernenden gezeigt wird (Auftrag mit Grenzen und Erfolg, Orientierung, Methoden,
 * Aussagen, Hinweise, Inhalt, Rückmeldungen, Ergebnis): {{material:<id>}} (auch "@arkusz#material") wird ein kleiner Chip mit dem Namen des
 * Materials, ein Tipp öffnet es an Ort und Stelle. Unbekannt: nichts; ein übriger Platzhalter: nichts — nie geschweifte Klammern
 * (`viewMarkup`, die Prüfung meldet es). `inline`: ohne Abstand um den Absatz (Listenpunkt, Zeile).
 */
export function WsMarkup({ text, ws, avail, inline = false }: { text: string; ws?: Workspace; avail?: ReadonlyMap<string, Availability>; inline?: boolean }) {
  const [open, setOpen] = useState<Resource | null>(null);
  const all = useMemo(() => (ws === undefined ? [] : resourcesOf(ws)), [ws]);
  const shown = useMemo(() => viewMarkup(text, nameIn(all)), [text, all]);
  const click = (e: MouseEvent<HTMLDivElement>) => {
    const a = (e.target as Element | null)?.closest?.(`a[href^="${MATERIAL_HREF}"]`);
    if (a === null || a === undefined) return;
    e.preventDefault();
    const id = decodeURIComponent((a.getAttribute('href') ?? '').slice(MATERIAL_HREF.length));
    setOpen(all.find((r) => r.id === id) ?? null);
  };
  const links = (shown.match(/#wsp-material:/g) ?? []).length;
  return (
    <div className={`wsp-markup${inline ? ' is-inline' : ''}`} onClickCapture={click} data-wsp-material-links={links === 0 ? undefined : links}>
      <Markup text={shown} />
      {open !== null && <MaterialModal resource={open} {...(ws === undefined ? {} : { ws })} {...(avail === undefined ? {} : { avail })} onClose={() => setOpen(null)} />}
    </div>
  );
}

/** Eine Zeile ohne Markup (Kopf einer Klappe, Titel): {{material:…}} → der Name, übrige Platzhalter weg. */
export const wsPlain = (text: string, ws: Workspace): string => viewMarkup(text, nameIn(resourcesOf(ws)), 'plain');

/**
 * 2026-12-14 (L18) — DAS MATERIAL AN EINER FRAGE: eine Reihe kleiner Chips („Materiały"), ein Tipp öffnet das Material über der Karte —
 * ohne zurückzurollen; die Antwort, die Stelle und die Karte bleiben (der Zustand liegt nur hier). Mehrere nacheinander.
 */
export function MaterialChips({ ids, ws, avail }: { ids: readonly string[]; ws: Workspace; avail?: ReadonlyMap<string, Availability> }) {
  const t = useT();
  const [open, setOpen] = useState<Resource | null>(null);
  const list = useMemo(() => {
    const all = resourcesOf(ws);
    return [...new Set(ids.map((id) => id.trim()))].map((id) => all.find((r) => r.id === id)).filter((r): r is Resource => r !== undefined);
  }, [ids, ws]);
  if (list.length === 0) return null;
  return (
    <div className="wsp-q-materials" role="group" aria-label={t('cogitaWorkspace.lab.material.chips')} data-wsp-q-materials={list.length}>
      <span className="wsp-q-materials-label"><Icon name="file" />{t('cogitaWorkspace.lab.material.chips')}</span>
      {list.map((r) => {
        const locked = avail?.get(r.id)?.state === 'locked';
        return (
          <button key={r.id} type="button" className={`wsp-chip is-material${locked ? ' is-locked' : ''}`} onClick={() => setOpen(r)} aria-haspopup="dialog" data-wsp-q-material={r.id}>
            {r.legacy === true ? t('cogitaWorkspace.resources.data') : r.name || r.id}
          </button>
        );
      })}
      {open !== null && <MaterialModal resource={open} ws={ws} {...(avail === undefined ? {} : { avail })} onClose={() => setOpen(null)} />}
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
          <div className="wsp-objective"><WsMarkup text={b.objective} ws={ws} inline /></div>
        </div>
      )}
      {b.success.length > 0 && (
        <div className="wsp-intro-part" data-wsp-success={b.success.length}>
          <h3><Icon name="check" />{t('cogitaWorkspace.brief.success')}</h3>
          <ul className="wsp-success">{b.success.map((c, i) => <li key={i}><WsMarkup text={c} ws={ws} inline /></li>)}</ul>
        </div>
      )}
      {b.constraints.length > 0 && (
        <div className="wsp-intro-part" data-wsp-constraints={b.constraints.length}>
          <h3><Icon name="alert" />{t('cogitaWorkspace.brief.constraints')}</h3>
          <ul>{b.constraints.map((c, i) => <li key={i}><WsMarkup text={c} ws={ws} inline /></li>)}</ul>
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
  const value = pf.key !== null ? findingText(pf.key) : shownText(sub?.text ?? '');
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
/* L16 — ein schmaler Schirm (Telefon, 360 px): lieber zwei schmalere Karten je Reihe als eine — nie schmaler als das. */
const NODE_W_MIN = 120;
/* L16 — Platz für einen Titel in bis zu drei Zeilen und die Marke „Hier anfangen“. */
const NODE_H = 88;
const GAP_X = 16;
const GAP_Y = 44;
const PAD = 10;
const ROW_MAX = 4;

/** Gibt es etwas zu zeichnen? Eine Karte nur, wenn Aufgaben aufeinander aufbauen — Kanten nur ins Ergebnis zeigen keinen Weg (L2). */
export { withoutShortcuts };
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
  /** 2026-12-26 — die Stufe je erledigter Aufgabe. */
  readonly standings?: ReadonlyMap<string, TaskStanding> | null;
}

const begun = (state: WorkspaceState, id: string): boolean => (state.hints.get(id) ?? 0) > 0 || [...state.marks.keys()].some((k) => k.startsWith(`${id}|`));

export function TaskMap({ plan, whole, state, progress, ignoreLocks, initial, onOpen, onResult, prepared, standings = null }: TaskMapProps) {
  const t = useT();
  const ws = whole.ws;
  const layout = useMemo(() => graphLayout(ws), [ws]);
  const shownIds = useMemo(() => new Set([...plan.tasks.map((p) => p.id), ...(ws.deliverable === null ? [] : [DELIVERABLE])]), [plan, ws]);
  const nodes = layout.nodes.filter((n) => shownIds.has(n.id));
  /* Wie viele Knoten in eine Reihe passen — gemessen am Kasten (im Effekt, nie beim Zeichnen); vor dem Messen ROW_MAX. */
  const box = useRef<HTMLDivElement | null>(null);
  const [fit, setFit] = useState<{ readonly n: number; readonly w: number; readonly room: number } | null>(null);
  useEffect(() => {
    const el = box.current;
    if (el === null || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const room = el.clientWidth - PAD * 2;
      const full = Math.floor((room + GAP_X) / (NODE_W + GAP_X));
      const two = Math.floor((room - GAP_X) / 2);
      setFit(full >= 2 ? { n: full, w: NODE_W, room } : two >= NODE_W_MIN ? { n: 2, w: Math.min(NODE_W, two), room } : { n: 1, w: NODE_W, room });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  /* Die Zeichnung (mapLayout.ts): nur unmittelbare Abhängigkeiten, Linien in eigenen Spuren statt hinter Karten, eigene Anschlüsse je
     Linie, wenig Kreuzungen; eine zu breite Stufe bricht nach rowMax Karten um (Fahrt L7). L16 — passt die Zeichnung (mit den Spuren der
     langen Linien) nicht in den Kasten, dann dicht (jede Reihe mittig), dann weniger Karten je Reihe, bis sie passt (auf dem Telefon notfalls eine Spalte: lieber nach unten
     rollen als quer); passt keine, die schmalste. */
  const drawn = useMemo(() => {
    const ids = nodes.map((n) => n.id);
    const run = (rowMax: number, nodeW: number, compact = false) => ({ rowMax, nodeW, out: layoutMap(ids, layout.edges, { nodeW, nodeH: NODE_H, gapX: GAP_X, gapY: GAP_Y, pad: PAD, rowMax, compact }) });
    if (fit === null) return run(ROW_MAX, NODE_W);
    const fits = (x: ReturnType<typeof run>) => x.out.width <= fit.room + PAD * 2 + 1;
    const tries: ReturnType<typeof run>[] = [];
    for (let k = Math.min(ROW_MAX, fit.n); k >= 1; k -= 1) {
      const w = k === 1 ? Math.min(NODE_W, Math.max(NODE_W_MIN, fit.room)) : fit.w;
      for (const compact of [false, true]) {
        const one = run(k, w, compact);
        if (fits(one)) return one;
        tries.push(one);
      }
    }
    return tries.reduce((a, b) => (b.out.width < a.out.width ? b : a));
  }, [layout, fit, nodes.map((n) => n.id).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const { rowMax, nodeW } = drawn;
  const { width, height, pos } = drawn.out;
  const pairs = drawn.out.edges;
  /* Die gewählte (oder unter dem Zeiger liegende) Aufgabe hebt ihre eigenen Linien hervor: was sie braucht, wofür sie gebraucht wird. */
  const [hover, setHover] = useState<string | null>(null);
  const avail = useMemo(() => taskAvailability(ws, state.done), [ws, state.done]);
  const next = progress.next;
  const [selected, setSelected] = useState<string | null>(() => (initial !== null && pos.has(initial) ? initial : next ?? nodes[0]?.id ?? null));
  /* L16 — ein Tipp auf eine Karte: ihre Beschreibung (voller Titel, Orientierung, Öffnen) kommt in Sicht, auch unter einer langen Karte
     auf dem Telefon; nur nach einer Wahl, nie beim Öffnen der Karte. */
  const card = useRef<HTMLElement | null>(null);
  const [picked, setPicked] = useState(0);
  const pick = (id: string) => { setSelected(id); setPicked((n) => n + 1); };
  useEffect(() => {
    if (picked === 0) return;
    const el = card.current;
    if (el === null || typeof el.scrollIntoView !== 'function') return;
    const r = el.getBoundingClientRect();
    if (r.top < 0 || r.bottom > (window.innerHeight || 0)) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [picked]);
  /* Die gewählte Aufgabe steht beim Zurückkehren in der Mitte des Ausschnitts (ein schmaler Schirm rollt quer). */
  useEffect(() => {
    const el = box.current;
    const p = selected === null ? undefined : pos.get(selected);
    if (el === null || p === undefined || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = Math.max(0, p.x + nodeW / 2 - el.clientWidth / 2);
  }, [rowMax]); // eslint-disable-line react-hooks/exhaustive-deps

  const glyphOf = (id: string): GlyphState => {
    if (id === DELIVERABLE) return state.done.has(DELIVERABLE) ? 'done' : !ignoreLocks && avail.get(DELIVERABLE)?.state === 'locked' ? 'locked' : 'ready';
    if (state.done.has(id)) return 'done';
    if (!ignoreLocks && avail.get(id)?.state === 'locked') return 'locked';
    return begun(state, id) ? 'progress' : 'ready';
  };
  const stateText = (g: GlyphState): string => (g === 'done' ? t('cogitaWorkspace.list.done') : g === 'locked' ? t('cogitaWorkspace.lab.map.locked')
    : g === 'progress' ? t('cogitaWorkspace.lab.map.progress') : t('cogitaWorkspace.lab.map.ready'));
  /* L15 — offene Einstiege: ohne Voraussetzung, aber Anfang eines Wegs (eine Aufgabe ohne jede Linie steht im Raster oben und ist jederzeit
     machbar — dort sagte die Marke nichts), verfügbar, nicht erledigt → „Hier anfangen“ (Zeichen + Wort, nicht nur Farbe). */
  const entry = useMemo(() => new Set(nodes.map((n) => n.id).filter((id) => id !== DELIVERABLE && !layout.edges.some((e) => e.to === id && shownIds.has(e.from))
    && layout.edges.some((e) => e.from === id && shownIds.has(e.to)))),
    [layout, shownIds, nodes.map((n) => n.id).join('|')]); // eslint-disable-line react-hooks/exhaustive-deps
  const startsHere = (id: string, g: GlyphState): boolean => entry.has(id) && (g === 'ready' || g === 'progress');
  const focus = hover ?? selected;
  const sel = selected === null ? undefined : nodes.find((n) => n.id === selected);
  const selPlan = sel === undefined || sel.id === DELIVERABLE ? undefined : plan.tasks.find((p) => p.id === sel.id);
  const selGlyph = sel === undefined ? null : glyphOf(sel.id);
  const selLevel = sel === undefined ? 0 : standings?.get(sel.id)?.level ?? 0;
  const selLock = sel === undefined ? undefined : avail.get(sel.id);

  return (
    <div className="wsp-map-wrap" data-wsp-map={nodes.length}>
      <div className={`wsp-map${nodeW < NODE_W ? ' is-narrow' : ''}`} ref={box} role="group" aria-label={t('cogitaWorkspace.lab.map.label')}>
        <svg className="wsp-map-canvas" width={width} height={height} viewBox={`0 0 ${width} ${height}`} data-wsp-map-edges={pairs.length}>
          <defs>
            <marker id="wsp-map-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="wsp-map-arrow" />
            </marker>
            <marker id="wsp-map-arrow-hot" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
              <path d="M 0 0 L 10 5 L 0 10 z" className="wsp-map-arrow is-hot" />
            </marker>
          </defs>
          {[...pairs].sort((a, b) => Number(focus !== null && (a.from === focus || a.to === focus)) - Number(focus !== null && (b.from === focus || b.to === focus))).map((e) => {
            const lit = state.done.has(e.from);
            const hot = focus !== null && (e.from === focus || e.to === focus);
            const cls = `wsp-map-edge${lit ? ' is-lit' : ''}${hot ? ' is-hot' : focus !== null ? ' is-dim' : ''}`;
            return <path key={`${e.from}>${e.to}`} d={edgePath(e.points)} className={cls} markerEnd={hot ? 'url(#wsp-map-arrow-hot)' : 'url(#wsp-map-arrow)'} data-wsp-map-edge={`${e.from}>${e.to}`} />;
          })}
          {nodes.map((n) => {
            const p = pos.get(n.id)!;
            const g = glyphOf(n.id);
            const tp = plan.tasks.find((x) => x.id === n.id);
            const isResult = n.id === DELIVERABLE;
            const title = isResult ? (ws.deliverable?.title || t('cogitaWorkspace.tabs.wynik')) : (tp?.task?.title || t('cogitaWorksheet.taskN', { n: tp?.n ?? 0 }));
            const purpose = tp?.phase?.purpose ?? 'core';
            const prep = prepared?.get(n.id);
            const start = startsHere(n.id, g);
            const prepText = prep === undefined ? '' : ` · ${prep.mastered >= prep.total ? t('cogitaTeach.preparedAll') : t('cogitaTeach.prepared', { n: prep.mastered, count: prep.total })}`;
            return (
              <foreignObject key={n.id} x={p.x} y={p.y} width={nodeW} height={NODE_H}>
                <button type="button" className={`wsp-map-node ws-purpose-${purpose} is-${g}${isResult ? ' is-result' : ''}${n.id === selected ? ' is-selected' : ''}${n.id === next ? ' is-next' : ''}${start ? ' is-start' : ''}`}
                  aria-pressed={n.id === selected} title={`${title} — ${stateText(g)}${start ? ` · ${t('cogitaWorkspace.lab.map.startHere')}` : ''}${prepText}`} onClick={() => pick(n.id)}
                  onMouseEnter={() => setHover(n.id)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(n.id)} onBlur={() => setHover(null)}
                  {...(prep === undefined ? {} : { 'data-wsp-prepared': `${prep.mastered}/${prep.total}` })}
                  data-wsp-map-node={n.id} data-wsp-task-state={g === 'done' ? 'done' : g === 'locked' ? 'locked' : 'available'} data-wsp-start={start || undefined}>
                  <span className="wsp-map-side"><span className="wsp-map-n">{isResult ? <Icon name="trophy" /> : tp?.n}</span><StateGlyph state={g} label={stateText(g)} /></span>
                  <span className="wsp-map-title">{title}</span>
                  {start && <span className="wsp-map-start" data-wsp-start-mark=""><Icon name="play" />{t('cogitaWorkspace.lab.map.startHere')}</span>}
                </button>
              </foreignObject>
            );
          })}
        </svg>
      </div>
      {sel !== undefined && selGlyph !== null && (
        <article ref={card} className={`wsp-map-card is-${selGlyph}`} data-wsp-map-card={sel.id} aria-live="polite">
          <h3 className="wsp-map-card-title">
            <StateGlyph state={selGlyph} label={stateText(selGlyph)} />
            <span className="wsp-map-card-name">{sel.id === DELIVERABLE ? (ws.deliverable?.title || t('cogitaWorkspace.tabs.wynik')) : taskName(t, whole, sel.id)}</span>
          </h3>
          {startsHere(sel.id, selGlyph) && <p className="wsp-map-start is-card" data-wsp-start-card=""><Icon name="play" />{t('cogitaWorkspace.lab.map.startHere')}</p>}
          {selLevel !== 0 && <p className="wsp-lab-level" data-wsp-map-level={selLevel}><LevelMark level={selLevel} label={levelWord(selLevel, t)} shown /></p>}
          {selPlan !== undefined && <OrientBlock plan={whole} state={state} task={sel.id} />}
          {selGlyph === 'locked' && selLock !== undefined && (
            <>
              <LockReasons reasons={selLock.reasons} plan={whole} onOpen={pick} />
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
