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

import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useT } from '../../../core/i18n';
import { InFullFrame } from '../../../ui/FullFrame';
import { Icon, type IconName } from '../../../ui/icons';
import { Loading } from '../../../ui/Loading';
import { mergePosition, type FlowPosition, type Learner } from '../../learn';
import { worksheetJson, type Worksheet } from '../../layers/layers';
import type { CogitaLibrary } from '../../store';
import { useCtx } from '../../ui';
import { briefOf, readWorkspace, resourcesOf, type Workspace } from '../../workspace/workspace';
import { resourceAvailability, type Availability } from '../../workspace/workspaceGraph';
import { readWorkspaceState, workspaceProgress, WORKSPACE_POSITION } from '../../workspace/workspaceState';
import { assemblySections } from '../../workspace/workspaceGraph';
import { placeCard, positionAssembly, readAssembly } from '../../workspace/workspaceEvidence';
import { useWorkspacePlan } from '../useSheet';
import { BriefView } from './BriefView';
import { DeliverableView } from './DeliverableView';
import { MethodsTab } from './MethodsTab';
import { Notebook } from './Notebook';
import { ResourcesTab } from './ResourcesTab';
import { TaskList } from './TaskList';
import { OpenStoreContext } from './Fold';
import { deviceRead, deviceWrite, positionStore, type OpenStore } from './openParts';
import { usePrepared } from './TeachPath';
import { TaskRun, type RunCtx } from './TaskRun';
import { HOME, recordsTo, WS_TABS, type RunAt, type WsTab } from './taskRunModel';
import './workspace.css';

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
}

/** Der Arbeitsraum zu einem Arkusz: aus dem gespeicherten Dokument (die neuen Schlüssel liest nur `readWorkspace`). */
export function workspaceOf(lib: Pick<CogitaLibrary, 'docs'>, sheet: Worksheet): Workspace {
  if ('extended' in sheet) return sheet as Workspace;
  const doc = lib.docs('worksheet').find((d) => d.id === sheet.id);
  const ws = doc === undefined ? readWorkspace(sheet.id, worksheetJson(sheet)) : readWorkspace(doc.id, doc.data);
  return ws.ref === undefined && sheet.ref !== undefined ? { ...ws, ref: sheet.ref } : ws;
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

export function WorkspaceShell({ worksheet, phase, mode, learner = null, onClose, backLabel, at: routed, onAt }: WorkspaceShellProps) {
  const t = useT();
  const { lib } = useCtx();
  /* In einer Bühne (Wybór nauki) oder auf der Leinwand der Zajęcia hat das Fenster schon sein „‹" — hier keines mehr. */
  const framed = useContext(InFullFrame);
  const ws = useMemo(() => workspaceOf(lib, worksheet), [lib, lib.revision, worksheet]); // eslint-disable-line react-hooks/exhaustive-deps
  const { plan, whole, cards } = useWorkspacePlan(ws, phase);
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  const [local, setLocal] = useState<FlowPosition | undefined>(undefined);
  const [reveal, setReveal] = useState(false);
  const target = recordsTo(mode, learner !== null);
  const keep = target === 'learner';
  const store = useOpenStore(ws.ref ?? ws.id, lib.libraryId, learner, keep, mode);
  const tabs = useMemo(() => tabsOf(ws), [ws]);
  /* Ohne Weg: der zuletzt offene Reiter (das erste Mal die Aufgaben). */
  const [localAt, setLocalAt] = useState<RunAt>(() => {
    const last = store.get();
    return last !== null && (tabs as readonly string[]).includes(last.key) && last.key !== 'zadania' ? { tab: last.key as WsTab, task: null } : HOME;
  });
  const position = keep ? learner!.progress.positions.get(WORKSPACE_POSITION(ws.id)) : local;
  const state = useMemo(() => readWorkspaceState(position), [position]);
  const write = useCallback((pos: FlowPosition) => {
    if (keep) void learner!.keepPosition(pos);
    else setLocal((had) => mergePosition(had, pos));
  }, [keep, learner]);
  const at = routed ?? localAt;
  const go = useCallback((next: RunAt) => {
    if (onAt !== undefined) onAt(next); else setLocalAt(next);
    store.put(undefined, next.tab, next.task ?? store.get()?.task ?? null);
    /* Eine geöffnete Aufgabe: ihre Phase ist beim nächsten Mal die aufgeklappte. */
    const ph = next.task === null ? undefined : ws.phases.find((p) => p.tasks.some((k) => k.id === next.task));
    if (ph !== undefined) store.put('zadania', `phase:${ph.id}`);
  }, [onAt, store, ws]);
  /* 2026-12-13 (T7) — wie vorbereitet je Aufgabe (nur im Lernen mit Konto). */
  const prepared = usePrepared(mode === 'learn' ? whole : null, cards, mode === 'learn' ? learner : null);
  const tab: WsTab = tabs.includes(at.tab) ? at.tab : 'zadania';
  const back = onClose === undefined || framed ? null : <button type="button" className="wk-link-btn ws-back" onClick={onClose} data-wsp-back="">← {backLabel ?? t('cogitaLayers.back')}</button>;

  if (plan === null || whole === null) return <div className="ws-run">{back}<Loading /></div>;

  const ignoreLocks = mode === 'present' || (mode === 'preview' && reveal);
  const progress = workspaceProgress(whole, state);
  const ctx: RunCtx = {
    whole, shown: plan, mode, learner, position, state, write, keep, ignoreLocks, cards,
    openTask: (task) => go({ tab: 'zadania', task }), openTab: (next) => go({ tab: next, task: null }), toList: () => go({ tab: 'zadania', task: null })
  };
  const current = tab === 'zadania' && at.task !== null ? plan.tasks.find((p) => p.id === at.task) : undefined;
  const resAvail = ignoreLocks ? NONE : resourceAvailability(ws, state.done);

  return (
    <OpenStoreContext.Provider value={store}>
      <div className="ws-run wsp-shell" data-worksheet-run={ws.id} data-worksheet-mode={mode} data-worksheet-finished={progress.finished || undefined}
        data-wsp-tab={tab} data-wsp-tabs={tabs.join(',')} data-wsp-extended={ws.extended || undefined} data-wsp-framed={framed || undefined}>
        {/* Was rollt; die Leiste der Reiter steht darunter — sie liegt nie über dem Inhalt (workspace.css). */}
        <div className="wsp-scroll" data-wsp-scroll="">
          {current !== undefined
            ? <button type="button" className="wk-link-btn ws-back" onClick={ctx.toList}>← {ws.name}</button>
            : back}
          {mode === 'preview' && (
            <div className="wsp-preview-bar" role="group" aria-label={t('cogitaWorkspace.preview.bar')} data-wsp-preview="">
              <span>{t('cogitaWorkspace.preview.bar')}</span>
              <button type="button" className="wk-btn wk-btn-line" aria-pressed={reveal} onClick={() => setReveal((x) => !x)} data-wsp-reveal="">{reveal ? t('cogitaWorkspace.preview.locks') : t('cogitaWorkspace.preview.reveal')}</button>
              <button type="button" className="wk-btn wk-btn-line" onClick={() => { setLocal(undefined); setLocalAt(HOME); if (onAt !== undefined) onAt(HOME); }} data-wsp-reset="">{t('cogitaWorkspace.preview.reset')}</button>
            </div>
          )}
          <div className="wsp-body">
            {tab === 'zadania' && (current !== undefined
              ? <TaskRun key={current.id} ctx={ctx} task={current} />
              : <TaskList plan={plan} whole={whole} state={state} progress={progress} keep={keep} ignoreLocks={ignoreLocks} onOpen={ctx.openTask} prepared={prepared}
                last={store.get()?.task ?? null} {...(tabs.includes('zlecenie') && ws.extended ? { onBrief: () => ctx.openTab('zlecenie') } : {})} />)}
            {tab === 'zlecenie' && <BriefView ws={ws} onStart={ctx.toList} />}
            {tab === 'materialy' && <ResourcesTab plan={whole} state={state} avail={resAvail} onOpenTask={ctx.openTask} />}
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
    </OpenStoreContext.Provider>
  );
}
