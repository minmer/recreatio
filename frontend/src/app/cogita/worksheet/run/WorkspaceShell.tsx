/**
 * 2026-12-13 — DER ARBEITSRAUM ZUM LÖSEN (documentation/cogita-workspaces/DESIGN.md §8 P1), zuerst fürs Telefon: eine Spalte, unten
 * eine feste Leiste mit den Reitern, die etwas zu zeigen haben —
 * <code>
 *   Zlecenie    der Auftrag (Rolle, Ziel, Lage, Grenzen, Erfolg)           — ein alter Arkusz: seine Geschichte
 *   Zadania     der Überblick und eine Aufgabe nach der anderen; zu Aufgaben bleiben sichtbar mit dem, was fehlt
 *   Materiały   Material, offenes und noch zu                               — ein alter Arkusz: seine gemeinsamen Daten
 *   Metody      wie man vorgeht, mit Türmen, Folien, Abläufen, Quellen
 *   Notatnik    eingereicht ≠ geprüft, je Befund nebeneinander
 *   Wynik       die Bewertung (selbständig / mit Hilfe) und das Ergebnis
 * </code>
 * Reiter und Aufgabe stehen im Weg (`arkusze/<id>/<reiter>/<aufgabe>`, wo der Gastgeber einen Weg hat — sonst im Fenster), der Stand
 * in der Stelle `worksheet:<id>`: Auftrag, Material, Heft lassen sich jederzeit wieder ansehen, nichts geht verloren.
 * `present` (Zajęcia): gezeigt, nichts gemerkt, nichts ist zu; `phase` zeigt nur diese Phase.
 * 2026-12-13 (X6) — `preview` (Editor): wie ein Lernender, Sperren gelten, nichts wird gemerkt (nur im Fenster); oben eine Leiste
 * „Alles zeigen" (Sperren aus, wie im Vortrag) und „Zurücksetzen" (der Stand des Fensters leer).
 */

import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { InFullFrame } from '../../../ui/FullFrame';
import { Icon, type IconName } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { lazyShaped, Swap } from '../../../ui/swap';
import { mergePosition, type FlowPosition, type Learner } from '../../learn';
import { worksheetJson, type Worksheet } from '../../layers/layers';
import type { CogitaLibrary } from '../../store';
import { useCtx } from '../../ui';
import { BenchKeeper } from '../../benchStore';
import { benchWho } from '../../benchSign';
import { worldKitSource } from '../../../pages/motion/bench/worldKits';
import { usesBench } from '../bench/benchSheet';
import { planStandings } from '../../workspace/taskLevels';
import { briefOf, readWorkspace, resourcesOf, type Workspace } from '../../workspace/workspace';
import { resourceAvailability, type Availability } from '../../workspace/workspaceGraph';
import { readWorkspaceState, requiredOf, workspaceProgress, WORKSPACE_POSITION } from '../../workspace/workspaceState';
import { assemblySections } from '../../workspace/workspaceGraph';
import { placeCard, positionAssembly, readAssembly } from '../../workspace/workspaceEvidence';
import { materialLookupFrom, withMaterials } from '../../workspace/workspaceLab';
import { useWorkspacePlan } from '../useSheet';
import { hasIntro, IntroView } from './LabBits';
import { BriefView } from './BriefView';
import { DeliverableView } from './DeliverableView';
import { LabNext } from './LabAfter';
import { MethodsTab } from './MethodsTab';
import { Notebook } from './Notebook';
import { ResourcesTab } from './ResourcesTab';
import { TaskList } from './TaskList';
import { OpenStoreContext } from './Fold';
import { deviceRead, deviceWrite, positionStore, type OpenStore } from './openParts';
import { usePrepared } from './TeachPath';
import { TaskRun, type RunCtx } from './TaskRun';
import type { OnWhere } from '../../follow/pupilWhere';
import { HOME, recordsTo, WS_TABS, type RunAt, type WsTab } from './taskRunModel';
import './workspace.css';

/* 2026-12-23 (WORKSHEET F1, F5) — a worksheet that stands on a bench: the bench comes when it is shown (it is large) */
/*
  2026-12-24 (MOTION-ORDER M7) — while it comes, the shape of a laboratory stands in its place: seen after 200 ms, at least 300 ms, then the
  bench fades in. Bare (no box around it): hosts style the bench by `:has(> .wsb)` (worksheetBench.css, worldmap.css).
*/
const LAB_WAIT = 'lab:bench';
const WorksheetBench = lazyShaped(() => import('../bench/WorksheetBench').then((m) => m.WorksheetBench), LAB_WAIT, <Loading shape="lab" />);

export interface WorkspaceShellProps {
  readonly worksheet: Worksheet;
  readonly phase?: string;
  readonly mode: 'learn' | 'present' | 'preview';
  readonly learner?: Learner | null;
  readonly onClose?: () => void;
  readonly backLabel?: string;
  /** Reiter und Aufgabe aus dem Weg (Nauka → Arkusze); fehlt es, merkt sich das Fenster beides selbst. */
  readonly at?: RunAt;
  readonly onAt?: (at: RunAt) => void;
  /** 2026-12-24 (MAP-USE-ORDER §8.2) — a free workshop (`WorksheetRunProps.workshop`): the learner's state is read, never written. */
  readonly workshop?: boolean;
  /** 2026-12-26 — the place of the learner, for the teacher's desk (`WorksheetRunProps.onWhere`). */
  readonly onWhere?: OnWhere;
}

/** Der Arbeitsraum zu einem Arkusz: aus dem gespeicherten Dokument (die neuen Schlüssel liest nur `readWorkspace`). */
export function workspaceOf(lib: Pick<CogitaLibrary, 'docs'>, sheet: Worksheet): Workspace {
  /* 2026-12-13 (L4) — gemeinsames Material anderer Arkusze derselben Baza ("@arkusz#material") kommt dazu; ohne Verweise derselbe Raum. */
  const lookup = materialLookupFrom(() => lib.docs('worksheet'));
  if ('extended' in sheet) return withMaterials(sheet as Workspace, lookup);
  const doc = lib.docs('worksheet').find((d) => d.id === sheet.id);
  /* 2026-12-23 (WORKSHEET, WB-WORKSHEET-4) — a worksheet that uses a laboratory ("use": "@lab/…") is read written out with the world's kits */
  const kits = worldKitSource(lib.docs('kit').map((d) => ({ id: d.id, data: d.data as Record<string, unknown> })));
  const ws = doc === undefined ? readWorkspace(sheet.id, worksheetJson(sheet), kits) : readWorkspace(doc.id, doc.data, kits);
  return withMaterials(ws.ref === undefined && sheet.ref !== undefined ? { ...ws, ref: sheet.ref } : ws, lookup);
}

/** Welche Reiter etwas zu zeigen haben (die Aufgaben immer). */
export function tabsOf(ws: Workspace): WsTab[] {
  return WS_TABS.filter((tab) => {
    switch (tab) {
      case 'zlecenie': return briefOf(ws) !== null;
      case 'materialy': return resourcesOf(ws).length > 0;
      case 'metody': return ws.methods.length > 0;
      case 'notatnik': return ws.findings.length > 0;
      case 'wynik': return ws.deliverable !== null || ws.extended;
      default: return true;
    }
  });
}

const NONE: ReadonlyMap<string, Availability> = new Map();

/** 2026-12-13 (U) — die Zeichen der Reiter (aus der Sammlung der App): Auftrag, Aufgaben, Material, Methoden, Heft, Ergebnis. */
export const TAB_ICON: Readonly<Record<WsTab, IconName>> = { zlecenie: 'form', zadania: 'list', materialy: 'clip', metody: 'bulb', notatnik: 'compose', wynik: 'trophy' };

/**
 * 2026-12-13 (U) — der Speicher der Klappen (`openParts.ts`): beim Lernenden mit Konto je Gruppe eine kleine Stelle, ohne Konto im
 * Gerät, im Vortrag und in der Vorschau nur im Fenster.
 */
function useOpenStore(ws: string, library: string, learner: Learner | null, keep: boolean, mode: WorkspaceShellProps['mode']): OpenStore {
  const own = useRef(new Map<string, FlowPosition>());
  return useMemo(() => {
    if (keep && learner !== null) return positionStore(ws, (flow) => learner.progress.positions.get(flow), (pos) => { void learner.keepPosition(pos); });
    if (mode === 'learn') return positionStore(ws, deviceRead(library), deviceWrite(library));
    return positionStore(ws, (flow) => own.current.get(flow), (pos) => { own.current.set(pos.flow, mergePosition(own.current.get(pos.flow), pos)); });
  }, [ws, library, learner, keep, mode]);
}

/** A workshop writes nothing (MAP-USE-ORDER §8.2). */
const KEEP_NOTHING = (): void => undefined;

export function WorkspaceShell({ worksheet, phase, mode, learner = null, onClose, backLabel, at: routed, onAt, workshop: asWorkshop = false, onWhere }: WorkspaceShellProps) {
  const t = useT();
  const { lib, who, seat } = useCtx();
  /* In einer Bühne (Wybór nauki) oder auf der Leinwand der Zajęcia hat das Fenster schon sein „‹" — hier keines mehr. */
  const framed = useContext(InFullFrame);
  const ws = useMemo(() => workspaceOf(lib, worksheet), [lib, lib.revision, worksheet]); // eslint-disable-line react-hooks/exhaustive-deps
  const { plan, whole, cards } = useWorkspacePlan(ws, phase);
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  const [local, setLocal] = useState<FlowPosition | undefined>(undefined);
  const [reveal, setReveal] = useState(false);
  const target = recordsTo(mode, learner !== null);
  /* a workshop reads what the learner did (the solved tasks), but keeps nothing of it: no position, no answer, no stage */
  const workshop = asWorkshop && mode === 'learn';
  const reads = target === 'learner';
  const keep = reads && !workshop;
  const store = useOpenStore(ws.ref ?? ws.id, lib.libraryId, learner, keep, mode);
  const tabs = useMemo(() => tabsOf(ws), [ws]);
  /* Ohne Weg: der zuletzt offene Reiter (das erste Mal die Aufgaben). */
  const [localAt, setLocalAt] = useState<RunAt>(() => {
    const last = store.get();
    return last !== null && (tabs as readonly string[]).includes(last.key) && last.key !== 'zadania' ? { tab: last.key as WsTab, task: null } : HOME;
  });
  const position = reads ? learner!.progress.positions.get(WORKSPACE_POSITION(ws.id)) : local;
  const state = useMemo(() => readWorkspaceState(position), [position]);
  const write = useCallback((pos: FlowPosition) => {
    if (reads) void learner!.keepPosition(pos);
    else setLocal((had) => mergePosition(had, pos));
  }, [reads, learner]);
  /* 2026-12-26 — where every task stands (done / without help / without mistakes), and the whole */
  const standings = useMemo(() => (whole === null ? null : planStandings(whole, position, state.done)), [whole, position, state]);
  const at = routed ?? localAt;
  const told = useRef(onWhere);
  told.current = onWhere;
  const place = useMemo(() => {
    if (whole === null) return null;
    const p = workspaceProgress(whole, state);
    const required = requiredOf(whole);
    const done = required.filter((id) => p.done.has(id)).length;
    return { step: p.next ?? '', done: p.finished ? required.length : done, total: required.length, over: p.finished, left: p.finished ? [] : required.filter((id) => !p.done.has(id) && id !== p.next) };
  }, [whole, state]);
  useEffect(() => { if (place !== null) told.current?.({ step: place.step, done: place.done, total: place.total, state: place.over ? 'done' : 'here', left: place.left }); }, [place?.step, place?.done, place?.total, place?.over]); // eslint-disable-line react-hooks/exhaustive-deps
  /*
    2026-12-13 (L7) — die Stelle im Rollbereich je Ansicht: zurück aus einer Aufgabe steht die Karte/Liste wieder, wo sie war; eine neue
    Ansicht beginnt oben (im eigenen Rollbereich bei 0, im Fluss einer Seite mit dem Kopf des Raums sichtbar — nie mitten im Text).
  */
  const shell = useRef<HTMLDivElement | null>(null);
  const scroller = useRef<HTMLDivElement | null>(null);
  const scrolls = useRef(new Map<string, number>());
  const viewKey = `${routed?.tab ?? localAt.tab}/${(routed ?? localAt).tab === 'zadania' ? (routed ?? localAt).task ?? '' : ''}`;
  const lastView = useRef(viewKey);
  const ownScroll = (): boolean => { const el = scroller.current; return el !== null && el.scrollHeight > el.clientHeight + 1 && getComputedStyle(el).overflowY !== 'visible'; };
  const keepScroll = () => { const el = scroller.current; if (el !== null) scrolls.current.set(lastView.current, ownScroll() ? el.scrollTop : window.scrollY); };
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el === null || lastView.current === viewKey) return;
    lastView.current = viewKey;
    const had = scrolls.current.get(viewKey);
    if (ownScroll()) { el.scrollTop = had ?? 0; return; }
    if (had !== undefined) { window.scrollTo(0, had); return; }
    const top = shell.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) shell.current?.scrollIntoView({ block: 'start' });
  }, [viewKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const go = useCallback((next: RunAt) => {
    keepScroll();
    if (onAt !== undefined) onAt(next); else setLocalAt(next);
    store.put(undefined, next.tab, next.task ?? store.get()?.task ?? null);
    /* Eine geöffnete Aufgabe: ihre Phase ist beim nächsten Mal die aufgeklappte. */
    const ph = next.task === null ? undefined : ws.phases.find((p) => p.tasks.some((k) => k.id === next.task));
    if (ph !== undefined) store.put('zadania', `phase:${ph.id}`);
  }, [onAt, store, ws]);
  /* 2026-12-13 (T7) — wie vorbereitet je Aufgabe (nur im Lernen mit Konto). */
  const prepared = usePrepared(mode === 'learn' ? whole : null, cards, mode === 'learn' ? learner : null);
  const tab: WsTab = tabs.includes(at.tab) ? at.tab : 'zadania';
  /* 2026-12-13 (L1) — die Einführung: beim ersten Öffnen eines neuen Raums vor der Karte; gesehen = eine kleine Stelle (Gruppe "intro"). */
  const [introSeen, setIntroSeen] = useState(() => store.get('intro') !== null);
  const startIntro = () => { store.put('intro', 'seen'); setIntroSeen(true); };
  const back = onClose === undefined || framed ? null : <button type="button" className="wk-link-btn ws-back" onClick={onClose} data-wsp-back="">← {backLabel ?? t('cogitaLayers.back')}</button>;

  /*
    2026-12-24 (M7) — the placeholder after 200 ms; a sheet that declares its bench gets the laboratory's shape, bare as the bench will stand,
    and hands it on to the bench's own wait (`LAB_WAIT`) — it does not vanish in between.
  */
  if (plan === null || whole === null) {
    return ws.bench !== undefined
      ? <Swap ready={false} name={LAB_WAIT} placeholder={<Loading shape="lab" />} attrs={{ 'data-lab-swap': '' }} />
      : <div className="ws-run">{back}<Swap ready={false} name={LAB_WAIT} placeholder={<Loading />} /></div>;
  }

  const ignoreLocks = mode === 'present' || (mode === 'preview' && reveal);
  const progress = workspaceProgress(whole, state);
  const ctx: RunCtx = {
    whole, shown: plan, mode, learner: workshop ? null : learner, position, state, write: workshop ? KEEP_NOTHING : write, keep, ignoreLocks, cards,
    /* 2026-12-26 — a task done again from a free workshop is a try like any other: only the repeat is recorded, with these */
    ...(workshop ? { workshop: true, record: { learner, write } } : {}),
    openTask: (task) => go({ tab: 'zadania', task }), openTab: (next) => go({ tab: next, task: null }), toList: () => go({ tab: 'zadania', task: null })
  };
  const current = tab === 'zadania' && at.task !== null ? plan.tasks.find((p) => p.id === at.task) : undefined;
  const intro = hasIntro(ws);
  /* Nicht im Vortrag (der Leiter führt) und nicht, wenn nur eine Phase gezeigt wird. */
  const showIntro = intro && !introSeen && mode !== 'present' && phase === undefined && tab === 'zadania' && current === undefined;
  const resAvail = ignoreLocks ? NONE : resourceAvailability(ws, state.done);
  const previewBar = mode !== 'preview' ? null : (
    <div className="wsp-preview-bar" role="group" aria-label={t('cogitaWorkspace.preview.bar')} data-wsp-preview="">
      <span>{t('cogitaWorkspace.preview.bar')}</span>
      <button type="button" className="wk-btn wk-btn-line" aria-pressed={reveal} onClick={() => setReveal((x) => !x)} data-wsp-reveal="">{reveal ? t('cogitaWorkspace.preview.locks') : t('cogitaWorkspace.preview.reveal')}</button>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => { setLocal(undefined); setLocalAt(HOME); setIntroSeen(false); if (onAt !== undefined) onAt(HOME); }} data-wsp-reset="">{t('cogitaWorkspace.preview.reset')}</button>
    </div>
  );

  /* 2026-12-23 (WORKSHEET F1, F5) — A WORKSHEET ON A BENCH: the six tabs go while the bench stands — the brief on top of the task list,
     the tasks in the task line, materials and methods on the shelf, the notebook and the deliverable from it (WorksheetBench.tsx). A
     worksheet without a bench keeps this shell. */
  if (usesBench(ws, whole)) {
    return (
      <OpenStoreContext.Provider value={store}><BenchKeeper learner={reads ? learner : null} who={benchWho(who?.accountId ?? seat ?? '')} shown={mode !== 'learn'}>
        <WorksheetBench ctx={ctx} open={store} task={routed?.tab === 'zadania' ? routed.task : null} bar={previewBar} />
      </BenchKeeper></OpenStoreContext.Provider>
    );
  }

  return (
    <OpenStoreContext.Provider value={store}><BenchKeeper learner={keep ? learner : null} who={benchWho(who?.accountId ?? seat ?? '')} shown={mode !== 'learn'}>
      <div ref={shell} className="ws-run wsp-shell" data-worksheet-run={ws.id} data-worksheet-mode={mode} data-worksheet-finished={progress.finished || undefined}
        data-wsp-tab={tab} data-wsp-tabs={tabs.join(',')} data-wsp-extended={ws.extended || undefined} data-wsp-framed={framed || undefined}>
        {/* Was rollt; die Leiste der Reiter steht darunter — sie liegt nie über dem Inhalt (workspace.css). */}
        <div ref={scroller} className="wsp-scroll" data-wsp-scroll="">
          {current !== undefined
            ? <button type="button" className="wk-link-btn ws-back" onClick={ctx.toList}>← {ws.name}</button>
            : back}
          {previewBar}
          <div className="wsp-body">
            {showIntro && <IntroView ws={ws} seen={false} onStart={startIntro} />}
            {!showIntro && tab === 'zadania' && (current !== undefined
              ? <TaskRun key={current.id} ctx={ctx} task={current} />
              : <TaskList plan={plan} whole={whole} state={state} progress={progress} keep={keep} ignoreLocks={ignoreLocks} onOpen={ctx.openTask} prepared={prepared} standings={standings}
                last={store.get()?.task ?? null} after={<LabNext ctx={ctx} />} {...(tabs.includes('zlecenie') && ws.extended ? { onBrief: () => ctx.openTab('zlecenie') } : {})}
                {...(tabs.includes('wynik') ? { onResult: () => ctx.openTab('wynik') } : {})} />)}
            {tab === 'zlecenie' && (intro ? <IntroView ws={ws} seen onStart={() => { startIntro(); ctx.toList(); }} /> : <BriefView ws={ws} onStart={ctx.toList} />)}
            {!showIntro && tab === 'materialy' && <ResourcesTab plan={whole} state={state} avail={resAvail} onOpenTask={ctx.openTask} />}
            {tab === 'metody' && <MethodsTab plan={whole} cards={cards} learner={mode === 'learn' ? learner : null} onOpenTask={ctx.openTask} />}
            {tab === 'notatnik' && (assemblySections(ws).length === 0
              ? <Notebook plan={whole} state={state} onOpenTask={ctx.openTask} />
              : <Notebook plan={whole} state={state} onOpenTask={ctx.openTask} assembly={readAssembly(ws, state)}
                onPlace={(id, section) => write(positionAssembly(whole, position, placeCard(readAssembly(ws, state), section, id), Date.now(), ws.ref))} />)}
            {tab === 'wynik' && <DeliverableView ctx={ctx} />}
          </div>
        </div>
        {tabs.length > 1 && (
          <nav className="wsp-tabs" aria-label={t('cogitaWorkspace.tabs.label')} data-wsp-tabbar={tabs.length}>
            {tabs.map((x) => {
              const name = t(`cogitaWorkspace.tabs.${x}`);
              const on = x === tab;
              return (
                <button key={x} type="button" className="wsp-tab" aria-current={on ? 'page' : undefined} aria-label={on ? undefined : name} title={name}
                  onClick={() => go({ tab: x, task: null })} data-wsp-tab-btn={x}>
                  <Icon name={TAB_ICON[x]} className="wsp-tab-icon" />
                  {on && <span className="wsp-tab-label">{name}</span>}
                </button>
              );
            })}
          </nav>
        )}
      </div>
    </BenchKeeper></OpenStoreContext.Provider>
  );
}
