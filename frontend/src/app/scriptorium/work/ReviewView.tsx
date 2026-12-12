/**
 * DIE DURCHSICHT (2026-12-06) — der tägliche Schirm eines Werks (`przeglad`, auch die alten Adressen `poziomy[/<knoten>]`).
 *
 * Oben EIN Satz und wer dran ist (`workTurn.ts`): der Autor („Teil II: 3 von 5 warten auf deine Entscheidung") oder die
 * KI („Warten auf die KI: …") — dann mit der fertigen Bitte zum Kopieren. Darunter (2026-12-13) die offenen Fragen und
 * die Entscheidungen des Bereichs in EINEM eigenen Abschnitt (`ReviewQuestions.tsx`), dann die Karte des gewählten
 * Knotens selbst und die Karten seiner Teile in der Reihenfolge des Dokuments, jede ganz lesbar, mit EINER festen Reihe
 * Entscheidungen; Wartendes offen, Entschiedenes eine Zeile; „von der KI verbessert, nicht geprüft" als Marke. EIN Balken
 * „4 von 5 entschieden". Ist die Ebene fertig: was jetzt die KI tut, mit der Bitte. Links (breit) bzw. aufklappbar
 * (Telefon) der Baum mit einem Zeichen je Knoten. Unten zugeklappt: was der letzte Import geändert hat, und der Import
 * der Antwort der KI.
 *
 * Tasten (ausserhalb von Feldern): A annehmen · R überarbeiten · N nicht zufrieden · X streichen · C Kommentar ·
 * J/K nächste/vorige Karte · Enter auf/zu.
 *
 * <code>
 *   #/workspace/scriptorium/&lt;id&gt;/&lt;projekt&gt;[/przeglad[/&lt;knoten&gt; | /~]]   (~: das Ganze)
 * </code>
 */

import { useEffect, useMemo, useState, type ReactElement } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { str } from '../../library/libraryKinds';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { AiMark, CardShell, NodeBody, WholeBody, WholeEditor } from './ReviewCard';
import { QuestionsBox } from './ReviewQuestions';
import { ImportChanges } from './ImportChanges';
import { KnowledgeBox } from './KnowledgeBox';
import { LevelImport } from './LevelView';
import { StateMark } from './OverviewView';
import { ShapePick } from './ShapePick';
import { ancestors, linear, pathOf, readAiMark, readReview, type WorkNode } from './workModel';
import { NODE_STATES, type NodeState } from './workProgress';
import type { Stand } from './workStand';
import { CHECKED, decide, decidePatch, focusScope, markAi, nodeStatus, scopeItems, turnOf, wholeStatus, type Turn, type Verdict } from './workTurn';
import { PathPick, pathKeyOf, type WorkCtx } from './WorkView';

/** Die Adresse des Ganzen als Bereich. */
export const WHOLE_SCOPE = '~';
/** Die Karte des Ganzen in der Schlange. */
const WHOLE_ID = 'whole';

/** Was eine Taste tut (ausserhalb von Feldern) — rein, damit die Prüfung die Tastendrücke zählen kann. */
export type KeyAction = { readonly verdict: Verdict } | { readonly move: 1 | -1 } | { readonly toggle: true } | null;
export function keyAction(key: string): KeyAction {
  switch (key.toLowerCase()) {
    case 'a': return { verdict: 'accepted' };
    case 'r': return { verdict: 'revise' };
    case 'n': return { verdict: 'again' };
    case 'x': return { verdict: 'remove' };
    case 'c': return { verdict: 'comment' };
    case 'j': return { move: 1 };
    case 'k': return { move: -1 };
    case 'enter': return { toggle: true };
    default: return null;
  }
}

/** Die nächste wartende Karte nach `from` (sonst die erste wartende, sonst keine). */
export function nextWaiting(queue: readonly { id: string; waiting: boolean }[], from: string): string | null {
  const at = queue.findIndex((q) => q.id === from);
  const after = queue.slice(at + 1).find((q) => q.waiting && q.id !== from);
  return after?.id ?? queue.find((q) => q.waiting && q.id !== from)?.id ?? null;
}

const inField = (el: EventTarget | null): boolean => {
  const e = el as HTMLElement | null;
  if (e === null || typeof e.tagName !== 'string') return false;
  return e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.tagName === 'SELECT' || e.isContentEditable;
};

const wideScreen = (): boolean => typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia('(min-width: 960px)').matches;

export function ReviewView({ ctx, selected, stand }: { ctx: WorkCtx; selected: string | null; stand: Stand }) {
  const t = useT();
  const { work, store } = ctx;
  const { model } = work;
  const pathKey = pathKeyOf(ctx);
  const rev = store.revision;
  /* Ohne Knoten in der Adresse: wo der Autor zuerst gebraucht wird — einmal beim Öffnen, damit der Schirm nach der letzten Entscheidung nicht wegspringt. */
  const [initial] = useState(() => focusScope(model, store, pathKey));
  const scopeId = selected === WHOLE_SCOPE ? null : selected !== null && model.nodes.has(selected) ? selected : selected === null ? initial : null;
  const scope = scopeId === null ? undefined : model.nodes.get(scopeId);
  const numbers = useMemo(() => new Map(linear(model, pathOf(model, pathKey)).map((p) => [p.node.id, p.number])),
    [model, pathKey]);
  const items = useMemo(() => scopeItems(model, store, scopeId, pathKey),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, store, rev, scopeId, pathKey]);
  const turn = useMemo(() => turnOf(model, store, scopeId, pathKey, t),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [model, store, rev, scopeId, pathKey, t]);
  /* Wo der Autor sonst gebraucht wird (wenn nicht hier). */
  const elsewhere = useMemo(() => {
    if (turn.owner === 'author') return null;
    const f = focusScope(model, store, pathKey);
    if (f === scopeId) return null;
    const there = turnOf(model, store, f, pathKey, t);
    return there.owner === 'author' ? { id: f, turn: there } : null;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [turn, model, store, rev, scopeId, pathKey, t]);

  const whole = wholeStatus(model);
  const showWhole = scopeId === null;
  const wholeWaiting = showWhole && whole === 'waiting';
  /*
   * 2026-12-13 — der gewählte Knoten selbst steht OBEN als Karte (wie seine Teile, mit seiner Beschreibung), darunter
   * seine Teile in der Reihenfolge des Dokuments. Wartendes ist offen, Entschiedenes zu.
   */
  const leaf = scope !== undefined && items.length === 0;
  const selfWaiting = scope !== undefined && (nodeStatus(scope, store) === 'waiting' || (leaf && turn.kind === 'decideSelf'));
  const order = useMemo(() => [
    ...(showWhole ? [{ id: WHOLE_ID, waiting: wholeWaiting }] : []),
    ...(scope !== undefined ? [{ id: scope.id, waiting: selfWaiting }] : []),
    ...items.map((q) => ({ id: q.node.id, waiting: q.status === 'waiting' }))
  ], [showWhole, wholeWaiting, scope, selfWaiting, items]);
  const shown = useMemo(() => new Set(order.map((o) => o.id)), [order]);

  const [expanded, setExpanded] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [focus, setFocus] = useState<string | null>(null);
  const [compose, setCompose] = useState<{ id: string; what: 'revise' | 'comment' } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [treeOpen, setTreeOpen] = useState(wideScreen);
  const [editWhole, setEditWhole] = useState(false);
  const focusId = focus !== null && order.some((o) => o.id === focus) ? focus : order.find((o) => o.waiting)?.id ?? order[0]?.id ?? null;
  const isOpen = (id: string, waiting: boolean) => expanded.get(id) ?? (waiting || (leaf && id === scope?.id) || (id === WHOLE_ID && showWhole && items.length === 0));

  /* Die Karte im Blick halten. */
  useEffect(() => {
    if (focusId === null || typeof document === 'undefined') return;
    document.getElementById(`rv-card-${focusId}`)?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
  }, [focusId]);

  const run = async (id: string, verdict: Verdict, note = '') => {
    if (ctx.readOnly) return;
    setBusy(id);
    try {
      if (id === WHOLE_ID) ctx.setProject(decidePatch(ctx.project.data, verdict, note));
      else {
        const node = model.nodes.get(id);
        if (node !== undefined) await decide(store, node, verdict, note);
      }
      setCompose(null);
      if (verdict !== 'comment') {
        /* Entschieden: zuklappen, zur nächsten wartenden. */
        const next = nextWaiting(order, id);
        const m = new Map(expanded).set(id, false);
        if (next !== null) m.set(next, true);
        setExpanded(m);
        setFocus(next ?? id);
      }
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workReview.saveFailed'), { kind: 'error' });
    } finally {
      setBusy(null);
    }
  };

  /* 2026-12-13 — „von der KI verbessert, nicht geprüft": von Hand setzen oder als geprüft löschen. */
  const aiMark = async (id: string, on: boolean) => {
    if (ctx.readOnly) return;
    setBusy(id);
    try {
      if (id === WHOLE_ID) ctx.setProject(on ? { aiUnchecked: 'yes' } : CHECKED);
      else {
        const node = model.nodes.get(id);
        if (node !== undefined) await markAi(store, node, on);
      }
    } catch (e) {
      toast(e instanceof WorkspaceError ? e.message : t('workReview.saveFailed'), { kind: 'error' });
    } finally {
      setBusy(null);
    }
  };
  const aiOf = (id: string): readonly string[] | null => {
    const m = id === WHOLE_ID ? readAiMark(ctx.project.data) : model.nodes.get(id);
    return m === undefined || !m.aiUnchecked ? null : m.aiFields;
  };
  const show = (id: string) => {
    setFocus(id);
    setExpanded(new Map(expanded).set(id, true));
    if (typeof document !== 'undefined') document.getElementById(`rv-card-${id}`)?.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
  };

  const reviewOf = (id: string) => (id === WHOLE_ID ? readReview(ctx.project.data) : model.nodes.get(id)?.review ?? '');

  /* Tasten. */
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || inField(e.target)) return;
      const action = keyAction(e.key);
      if (action === null || focusId === null) return;
      if ('move' in action) {
        const at = order.findIndex((o) => o.id === focusId);
        const next = order[Math.min(order.length - 1, Math.max(0, at + action.move))];
        if (next !== undefined) setFocus(next.id);
      } else if ('toggle' in action) {
        const o = order.find((x) => x.id === focusId);
        setExpanded(new Map(expanded).set(focusId, !isOpen(focusId, o?.waiting ?? false)));
      } else {
        if (ctx.readOnly) return;
        const v = action.verdict;
        if (v === 'comment' || (v === 'revise' && reviewOf(focusId) !== 'revise')) {
          setExpanded(new Map(expanded).set(focusId, true));
          setCompose({ id: focusId, what: v === 'comment' ? 'comment' : 'revise' });
        } else void run(focusId, v);
      }
      e.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  });

  const stateOf = (id: string): NodeState => (id === WHOLE_ID ? stand.progress.whole.state : stand.progress.nodes.get(id)?.state ?? 'notStarted');
  const card = (id: string, waiting: boolean, number: string, title: string, body: ReactElement, links: Parameters<typeof CardShell>[0]['links'], onEdit?: () => void) => (
    <CardShell key={id} ctx={ctx} id={id} number={number} title={title} state={stateOf(id)} review={reviewOf(id)}
      expanded={isOpen(id, waiting)} focused={focusId === id} busy={busy === id}
      compose={compose?.id === id ? compose.what : null}
      onToggle={() => setExpanded(new Map(expanded).set(id, !isOpen(id, waiting)))}
      onFocus={() => setFocus(id)}
      onCompose={(what) => setCompose(what === null ? null : { id, what })}
      onDecide={(v, note) => void run(id, v, note)}
      links={links} {...(onEdit === undefined ? {} : { onEdit })}
      ai={aiOf(id)} onAiMark={(on) => void aiMark(id, on)}>
      {body}
    </CardShell>
  );
  const nodeCard = (n: WorkNode, waiting: boolean) => card(n.id, waiting, numbers.get(n.id) ?? '', n.title, <NodeBody ctx={ctx} node={n} />, {
    ...(n.children.length > 0 && n.id !== scopeId ? { into: ctx.href('przeglad', n.id), intoCount: n.children.length } : {}),
    ...(stand.progress.nodes.get(n.id)?.hasText === true ? { read: ctx.href('czytanie', n.id) } : {}),
    edit: ctx.href('struktura', n.id)
  });

  const levelDone = turn.total > 0 && turn.decided === turn.total && (turn.kind === 'proposeBelow' || turn.kind === 'write' || turn.kind === 'deeper' || turn.kind === 'done');
  const trail = scope === undefined ? [] : [...ancestors(model, scope)].reverse();

  return (
    <div className={treeOpen ? 'rv is-tree' : 'rv'}>
      <KnowledgeBox ctx={ctx} />
      <TurnBox ctx={ctx} turn={turn} />
      {elsewhere !== null && (
        <p className="rv-elsewhere">
          <a href={ctx.href('przeglad', elsewhere.id ?? WHOLE_SCOPE)}>{elsewhere.turn.sentence}</a>
        </p>
      )}

      <div className="rv-layout">
        <aside className="rv-side" aria-label={t('workReview.tree.label')}>
          <button type="button" className="wk-link-btn rv-tree-toggle" aria-expanded={treeOpen} onClick={() => setTreeOpen(!treeOpen)}>
            <Icon name="list" />{t(treeOpen ? 'workReview.tree.hide' : 'workReview.tree.show')}
          </button>
          {treeOpen && <TreeNav ctx={ctx} stand={stand} numbers={numbers} current={scopeId} />}
        </aside>

        <section className="rv-main" aria-label={t('workReview.queue.label')}>
          <div className="rv-top">
            <nav className="rv-crumbs" aria-label={t('workReview.crumbs')}>
              <a href={ctx.href('przeglad', WHOLE_SCOPE)}>{t('workReview.crumbWhole')}</a>
              {trail.map((n) => <span key={n.id}> › <a href={ctx.href('przeglad', n.id)}>{`${numbers.get(n.id) ?? ''} ${n.title || t('workReview.untitled')}`.trim()}</a></span>)}
              {scope !== undefined && <span> › <strong>{`${numbers.get(scope.id) ?? ''} ${scope.title || t('workReview.untitled')}`.trim()}</strong></span>}
            </nav>
            <PathPick ctx={ctx} all={false} />
          </div>

          {turn.total > 0 && (
            <div className="rv-progress">
              <progress value={turn.decided} max={turn.total} aria-label={t('workReview.progress', { decided: turn.decided, total: turn.total })} />
              <span>{t('workReview.progress', { decided: turn.decided, total: turn.total })}</span>
            </div>
          )}

          <QuestionsBox ctx={ctx} scopeId={scopeId} wholeId={WHOLE_ID} shown={shown} onShow={show} />

          <div className="rv-queue">
            {showWhole && card(WHOLE_ID, wholeWaiting, '', str(ctx.project.data, 'title') || t('workReview.untitled'), editWhole ? <WholeEditor ctx={ctx} /> : <WholeBody ctx={ctx} data={ctx.project.data} />, {}, () => setEditWhole(!editWhole))}
            {scope !== undefined && nodeCard(scope, selfWaiting)}
            {items.map((q) => nodeCard(q.node, q.status === 'waiting'))}
          </div>

          {model.nodes.size === 0 && !ctx.readOnly && (
            <section className="rv-empty-work">
              <p className="wk-note">{t('workReview.emptyWork')}</p>
              <ShapePick ctx={ctx} />
            </section>
          )}

          {levelDone && <div className="rv-end"><TurnBox ctx={ctx} turn={turn} end /></div>}

          {!ctx.readOnly && (
            <p className="rv-keys">{t('workReview.keys')}</p>
          )}

          <ImportChanges ctx={ctx} />
          {!ctx.readOnly && (
            <div className="rv-import">
              <LevelImport ctx={ctx} node={scope} summary={t('workReview.importTitle')} />
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

/* -- Wer dran ist, mit der Bitte an die KI ------------------------------------------------------------------ */

function TurnBox({ ctx, turn, end = false }: { ctx: WorkCtx; turn: Turn; end?: boolean }) {
  const t = useT();
  return (
    <section className={`rv-turn is-${turn.owner}${end ? ' is-end' : ''}`} aria-label={t('workReview.turnLabel')} role={end ? undefined : 'status'}>
      {!end && <span className={`rv-owner is-${turn.owner}`}>{t(`workReview.owner.${turn.owner}`)}</span>}
      <p className="rv-sentence">{turn.sentence}</p>
      {turn.owner === 'author' && turn.kind === 'read' && (
        <a className="wk-btn" href={ctx.href('czytanie', ...(turn.items[0] === undefined ? [] : [turn.items[0]]))}>{t('workReview.toRead')}</a>
      )}
      {turn.owner === 'ai' && turn.request !== '' && <RequestBox text={turn.request} />}
    </section>
  );
}

/** Die Bitte an die KI: Kopieren (Zwischenablage, sonst ein Feld zum Markieren) und Ansehen. */
export function RequestBox({ text }: { text: string }) {
  const t = useT();
  const [state, setState] = useState<'idle' | 'copied' | 'manual'>('idle');
  const copy = () => {
    const clip = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
    if (clip === undefined) { setState('manual'); return; }
    clip.writeText(text).then(() => setState('copied'), () => setState('manual'));
  };
  return (
    <div className="rv-ask">
      <div className="rv-ask-row">
        <button type="button" className="wk-btn" onClick={copy}><Icon name="copy" />{t('workReview.request.copy')}</button>
        {state === 'copied' && <span className="rv-ask-done" role="status">{t('workReview.request.copied')}</span>}
      </div>
      {state === 'manual' ? (
        <label className="wk-field rv-ask-manual">
          <span>{t('workReview.request.manual')}</span>
          <textarea readOnly rows={10} value={text} autoFocus onFocus={(e) => e.currentTarget.select()} />
        </label>
      ) : (
        <details className="rv-ask-show">
          <summary>{t('workReview.request.show')}</summary>
          <pre className="rv-ask-text">{text}</pre>
        </details>
      )}
    </div>
  );
}

/* -- Der Baum ------------------------------------------------------------------------------------------------ */

const SIBLINGS = 60;

function TreeNav({ ctx, stand, numbers, current }: { ctx: WorkCtx; stand: Stand; numbers: ReadonlyMap<string, string>; current: string | null }) {
  const t = useT();
  const { model } = ctx.work;
  /* Aufgeklappt: der Weg zum jetzigen Bereich und die oberste Ebene. */
  const way = useMemo(() => {
    const s = new Set<string>();
    const at = current === null ? undefined : model.nodes.get(current);
    if (at !== undefined) { s.add(at.id); for (const a of ancestors(model, at)) s.add(a.id); }
    return s;
  }, [model, current]);
  const [open, setOpen] = useState<ReadonlyMap<string, boolean>>(new Map());
  const [more, setMore] = useState<ReadonlyMap<string, number>>(new Map());
  const list = (nodes: readonly WorkNode[], parent: string): ReactElement | null => {
    if (nodes.length === 0) return null;
    const limit = more.get(parent) ?? SIBLINGS;
    return (
      <ul className={parent === '' ? 'rv-tree' : 'rv-tree rv-sub'}>
        {nodes.slice(0, limit).map((n) => {
          const state = stand.progress.nodes.get(n.id)?.state ?? 'notStarted';
          const has = n.children.length > 0;
          const on = has && (open.get(n.id) ?? way.has(n.id));
          return (
            <li key={n.id}>
              <div className={n.id === current ? 'rv-tree-row is-current' : 'rv-tree-row'}>
                {has ? (
                  <button type="button" className={on ? 'ov-toggle is-open' : 'ov-toggle'} aria-expanded={on}
                    aria-label={t(on ? 'workReview.tree.close' : 'workReview.tree.open', { title: n.title || t('workReview.untitled') })}
                    onClick={() => setOpen(new Map(open).set(n.id, !on))}>
                    <Icon name="chevron" />
                  </button>
                ) : <span className="ov-toggle-gap" />}
                <StateMark state={state} t={t} />
                {n.aiUnchecked && <AiMark fields={n.aiFields} t={t} compact />}
                <a href={ctx.href('przeglad', n.id)} aria-current={n.id === current ? 'page' : undefined} title={t(`workOverview.state.${state}`)}>
                  <span className="work-num">{numbers.get(n.id) ?? ''}</span> {n.title || t('workReview.untitled')}
                </a>
              </div>
              {on && list(n.children, n.id)}
            </li>
          );
        })}
        {nodes.length > limit && (
          <li><button type="button" className="wk-link-btn" onClick={() => setMore(new Map(more).set(parent, limit + SIBLINGS * 5))}>{t('workReview.tree.more', { count: nodes.length - limit })}</button></li>
        )}
      </ul>
    );
  };
  const present = NODE_STATES.filter((s) => stand.progress.counts[s] > 0);
  return (
    <div className="rv-tree-wrap">
      <a className={current === null ? 'rv-tree-whole is-current' : 'rv-tree-whole'} href={ctx.href('przeglad', WHOLE_SCOPE)}>
        <StateMark state={stand.progress.whole.state} t={t} /> {str(ctx.project.data, 'title') || t('workReview.untitled')}
      </a>
      {list(model.roots, '')}
      {present.length > 0 && (
        <ul className="rv-legend" aria-label={t('workReview.tree.legend')}>
          {present.map((s) => <li key={s}><StateMark state={s} t={t} /> {t(`workOverview.state.${s}`)}</li>)}
        </ul>
      )}
    </div>
  );
}
