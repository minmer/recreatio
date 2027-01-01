/**
 * EINEN ABSCHNITT MARKIEREN ODER BEARBEITEN (2026-12-06) — Art, Wortlaut (der Anker), was er aussagt, Verweise (Quelle
 * der Bibliothek mit Stelle, ein Teil des Werks, ein Eintrag des Wissens), „braucht eine Quelle", das Urteil des
 * Autors mit Notiz und der Vorschlag einer KI (übernehmen / verwerfen). Gespeichert wird am Knoten, nur das Feld
 * `passages` (wie ReviewBox) — unbekannte Felder eines Abschnitts bleiben stehen.
 *
 * Ein Urteil gilt für die Gestalt, mit der es gefällt wurde: `verdictSig = passageSig(p)` in diesem Augenblick;
 * ändert sich der Wortlaut oder ein Verweis danach, zeigt die Prüfung es als „seit der Prüfung geändert".
 */

import { useMemo, useState } from 'react';

import { newId } from '../../core/ids';
import { fmtDate, useT, type T } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { RefPicker } from '../../library/LibraryPick';
import { PickButton } from '../../library/pick/PickButton';
import { entryTitle, itemsOf } from '../../library/libraryKinds';
import { ask, toast } from '../../ui/dialogs';
import { entityLabel, EntityPick } from './EntityPick';
import { linear, pathOf, patchNode, type WorkNode } from './workModel';
import { analysePassages, passageSig, VERDICTS, type CheckState, type PassageAnalysis, type Passage, type PassageColor, type PassageKind, type PassageRef, type RefTo, type Verdict } from './workPassages';
import { sourceEntry } from './SourcePane';
import { pathKeyOf, type WorkCtx } from './WorkView';

type Mutable<X> = { -readonly [K in keyof X]: X[K] };
export type EditPassage = Mutable<Passage>;
type Raw = Record<string, unknown>;

export const newPassageId = (): string => `ps${newId().replace(/-/g, '').slice(-8)}`;

/** Eine leere Vorlage für einen neuen Abschnitt. */
export const blankPassage = (kind: string, at = '', plan = false): EditPassage => ({
  id: newPassageId(), kind, at, plan, says: '', refs: [], needsSource: false,
  verdict: '', verdictNote: '', verdictAt: '', verdictSig: '', proposal: '', proposalNote: '', proposalAt: ''
});

/** Länger als das: als „Anfang … Ende" verankert (so bleibt der Anker kurz und übersteht Änderungen in der Mitte). */
const LONG = 160;
const ENDS = 6;

/** Der Anker aus einer Auswahl: der Wortlaut, oder lang „Anfang … Ende". */
export function anchorFromSelection(text: string): string {
  const s = text.replace(/\s+/gu, ' ').trim();
  if (s.length <= LONG) return s;
  const words = s.split(' ');
  if (words.length <= ENDS * 2 + 1) return s;
  return `${words.slice(0, ENDS).join(' ')} … ${words.slice(-ENDS).join(' ')}`;
}

/** Wie ein Abschnitt gespeichert steht — auf seinen alten Daten (unbekannte Felder bleiben), Leeres fällt weg. */
export function storedPassage(raw: Raw | undefined, p: Passage): Raw {
  const out: Raw = { ...(raw ?? {}) };
  const put = (k: string, v: unknown) => {
    if (v === '' || v === false || v === undefined || (Array.isArray(v) && v.length === 0)) delete out[k];
    else out[k] = v;
  };
  put('id', p.id);
  put('kind', p.kind);
  put('at', p.plan ? '' : p.at);
  put('plan', p.plan ? 'yes' : '');
  put('says', p.says);
  put('refs', p.refs.map((r) => ({ to: r.to, target: r.target, ...(r.place === '' ? {} : { place: r.place }), ...(r.note === '' ? {} : { note: r.note }) })));
  put('needsSource', p.needsSource ? 'yes' : '');
  put('verdict', p.verdict);
  put('verdictNote', p.verdict === '' ? '' : p.verdictNote);
  put('verdictAt', p.verdict === '' ? '' : p.verdictAt);
  put('verdictSig', p.verdict === '' ? '' : p.verdictSig);
  put('proposal', p.proposal);
  put('proposalNote', p.proposal === '' ? '' : p.proposalNote);
  put('proposalAt', p.proposal === '' ? '' : p.proposalAt);
  return out;
}

/** Das Urteil des Autors — mit Zeit und der Gestalt in diesem Augenblick. Leer: kein Urteil. */
export const withVerdict = (p: Passage, verdict: Verdict | '', note: string, now = new Date()): EditPassage => (verdict === ''
  ? { ...p, verdict: '', verdictNote: '', verdictAt: '', verdictSig: '' }
  : { ...p, verdict, verdictNote: note.trim(), verdictAt: now.toISOString(), verdictSig: passageSig(p) });

/** Den Vorschlag der KI übernehmen: er wird das Urteil des Autors (und ist damit erledigt). */
export const acceptProposal = (p: Passage, now = new Date()): EditPassage => ({
  ...withVerdict(p, p.proposal, p.proposalNote !== '' ? p.proposalNote : p.verdictNote, now), proposal: '', proposalNote: '', proposalAt: ''
});

/** Den Vorschlag verwerfen — das Urteil bleibt, wie es war. */
export const rejectProposal = (p: Passage): EditPassage => ({ ...p, proposal: '', proposalNote: '', proposalAt: '' });

/**
 * Die Abschnitte eines Knotens ändern und speichern — nur `passages`. `change` bekommt die gespeicherten Rohdaten.
 * Ein Abschnitt ersetzt den mit derselben Kennung (oder kommt dazu); `null` löscht ihn.
 */
export async function savePassage(ctx: WorkCtx, nodeId: string, p: Passage, t: T, remove = false): Promise<boolean> {
  const entry = ctx.store.get(nodeId);
  if (entry === undefined || ctx.readOnly) return false;
  const list = itemsOf(entry.data, 'passages');
  const at = list.findIndex((r) => r.id === p.id);
  const next = remove ? list.filter((r) => r.id !== p.id)
    : at < 0 ? [...list, storedPassage(undefined, p)] : list.map((r, i) => (i === at ? storedPassage(r, p) : r));
  try {
    await ctx.store.save(patchNode(entry, { passages: next }));
    return true;
  } catch (e) {
    toast(e instanceof WorkspaceError ? e.message : t('workSources.panel.saveFailed'), { kind: 'error' });
    return false;
  }
}

/**
 * Die Abschnitte des Werks — aus dem Werk, wenn `useWork` sie schon rechnet, sonst hier (einmal je Stand des Speichers).
 */
export function usePassages(ctx: WorkCtx): PassageAnalysis {
  const given = (ctx.work as { readonly passages?: PassageAnalysis }).passages;
  const { model, knowledge } = ctx.work;
  const revision = ctx.store.revision;
  return useMemo(() => given ?? analysePassages(model, ctx.store, knowledge),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [given, model, ctx.store, revision, knowledge]);
}

/** Die Farbe einer Art (für Zeichen und Beispiele). */
export const colorOf = (kind: PassageKind | undefined): PassageColor => kind?.color ?? 'gray';

/** Das Zeichen einer Art am Rand: ihr `mark`, sonst ihr erster Buchstabe. */
export const markOf = (kind: PassageKind | undefined, key: string): string => kind?.mark || (kind?.name ?? key).slice(0, 1).toUpperCase() || '·';

/** Die Art als kleines Zeichen in ihrer Farbe. */
export function KindChip({ kind, keyName, t }: { kind: PassageKind | undefined; keyName: string; t: T }) {
  return (
    <span className={`pk-chip pk-c-${colorOf(kind)}`} title={kind?.says || undefined}>
      <span className="pk-chip-mark" aria-hidden="true">{markOf(kind, keyName)}</span>
      {kind?.name ?? (keyName === '' ? t('workSources.kind.none') : keyName)}
    </span>
  );
}

/** Was eine Art verlangt — kurz, für den Hinweis im Editor. */
export function kindRules(kind: PassageKind, t: T): string[] {
  const out: string[] = [];
  if (kind.source === 'required') out.push(t('workSources.kind.needsSource'));
  if (kind.sourcePlace) out.push(t('workSources.kind.needsPlace'));
  if (kind.sourceFullText) out.push(t('workSources.kind.needsFullText'));
  if (kind.part === 'required') out.push(t('workSources.kind.needsPart'));
  if (kind.partEarlier) out.push(t('workSources.kind.partEarlier'));
  if (kind.entry === 'required') out.push(t('workSources.kind.needsEntry'));
  if (kind.entryEarlier) out.push(t('workSources.kind.entryEarlier'));
  if (kind.maxRefs !== null) out.push(t('workSources.kind.maxRefs', { count: kind.maxRefs }));
  if (kind.forbid.includes('quote')) out.push(t('workSources.kind.forbidQuote'));
  if (kind.forbid.includes('cite')) out.push(t('workSources.kind.forbidCite'));
  return out;
}

/** Wie das Ziel eines Verweises heisst (lesbar), oder `null`, wenn es nicht aufgeht. */
export function refLabel(ctx: WorkCtx, r: PassageRef, numberOf: (id: string) => string | undefined): string | null {
  if (r.to === 'source') {
    const e = sourceEntry(ctx.store, r.target);
    return e === undefined ? null : entryTitle(e, ctx.store);
  }
  if (r.to === 'part') {
    const n = ctx.work.model.nodes.get(r.target);
    if (n === undefined) return null;
    const num = numberOf(n.id);
    return `${num === undefined ? '' : `${num} `}${n.title}`; // i18n-ignore — Nummer und Titel
  }
  return entityLabel(r.target.replace(/^@/u, ''), ctx.work.knowledge, ctx.lens);
}

/** Der Zustand der Prüfung (auch offen, seit der Prüfung geändert). */
export const stateLabel = (c: CheckState, t: T): string => t(`workSources.state.${c}`);

export function verdictLabel(v: Verdict | '', t: T): string {
  return v === '' ? t('workSources.state.open') : t(`workSources.state.${v}`);
}

export function PassagePanel({ ctx, node, passage, onDone }: {
  ctx: WorkCtx;
  node: WorkNode;
  /** Der Abschnitt — ein neuer (noch nicht gespeichert) oder ein bestehender. */
  passage: Passage;
  onDone: () => void;
}) {
  const t = useT();
  const { model } = ctx.work;
  const [p, setP] = useState<EditPassage>({ ...passage });
  const [busy, setBusy] = useState(false);
  const [adding, setAdding] = useState<RefTo | null>(null);
  const ro = ctx.readOnly || node.virtual;
  const isNew = !node.passages.some((x) => x.id === passage.id);
  const placed = useMemo(() => linear(model, pathOf(model, pathKeyOf(ctx))), [model, ctx]);
  const numberOf = (id: string) => placed.find((x) => x.node.id === id)?.number;
  const kind = model.passageKinds.find((k) => k.key === p.kind);
  const set = (patch: Partial<EditPassage>) => setP((was) => ({ ...was, ...patch }));
  const setRef = (i: number, patch: Partial<PassageRef>) => set({ refs: p.refs.map((r, j) => (j === i ? { ...r, ...patch } : r)) });
  const addRef = (to: RefTo, target: string, place = '') => { set({ refs: [...p.refs, { to, target, place, note: '' }] }); setAdding(null); };

  const save = async (next: Passage = p) => {
    setBusy(true);
    try { if (await savePassage(ctx, node.id, next, t)) onDone(); } finally { setBusy(false); }
  };
  const remove = async () => {
    if (!(await ask({ title: t('workSources.panel.removeAsk'), confirm: t('common.delete'), danger: true }))) return;
    setBusy(true);
    try { if (await savePassage(ctx, node.id, p, t, true)) onDone(); } finally { setBusy(false); }
  };
  const when = (iso: string) => (iso === '' ? '' : fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang));

  return (
    <form className="ws-panel wk-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <h3 className="wk-h3">{isNew ? t('workSources.panel.newTitle') : t('workSources.panel.editTitle')}</h3>
      <div className="lib-fields">
        <label className="wk-field">
          <span>{t('libraryKinds.passageItem.kind.label')}</span>
          {model.passageKinds.length > 0 ? (
            <select value={p.kind} disabled={ro} onChange={(e) => set({ kind: e.target.value })}>
              <option value="">{t('workSources.kind.none')}</option>
              {model.passageKinds.map((k) => <option key={k.key} value={k.key}>{k.mark === '' ? k.name : `${k.mark} · ${k.name}`}</option>)}
            </select>
          ) : <input value={p.kind} disabled={ro} onChange={(e) => set({ kind: e.target.value })} placeholder={t('workSources.kind.keyPlaceholder')} />}
        </label>
        <label className="pe-check"><input type="checkbox" checked={p.plan} disabled={ro} onChange={(e) => set({ plan: e.target.checked })} /><span>{t('workSources.panel.plan')}</span></label>
        <label className="pe-check"><input type="checkbox" checked={p.needsSource} disabled={ro} onChange={(e) => set({ needsSource: e.target.checked })} /><span>{t('libraryKinds.passageItem.needsSource.label')}</span></label>
      </div>
      {kind !== undefined && (
        <p className="lib-meta ws-kind-hint">
          <KindChip kind={kind} keyName={kind.key} t={t} /> {kind.says}
          {kindRules(kind, t).length > 0 && <> — {kindRules(kind, t).join(' · ')}</>}
        </p>
      )}
      {model.passageKinds.length === 0 && <p className="lib-meta">{t('workSources.panel.noKinds')} <a href={ctx.href('ustawienia')}>{t('workSources.panel.toSettings')}</a></p>}
      {!p.plan && (
        <label className="wk-field">
          <span>{t('workSources.panel.at')}</span>
          <textarea rows={3} value={p.at} disabled={ro} onChange={(e) => set({ at: e.target.value })} />
          <small className="lib-meta">{t('workSources.panel.atHint')}</small>
        </label>
      )}
      <label className="wk-field">
        <span>{p.plan ? t('workSources.panel.saysPlan') : t('libraryKinds.passageItem.says.label')}</span>
        <textarea rows={2} value={p.says} disabled={ro} onChange={(e) => set({ says: e.target.value })} />
      </label>

      <fieldset className="ws-refs">
        <legend>{t('libraryKinds.passageItem.refs.label')}</legend>
        {p.refs.length === 0 && <p className="wk-empty">{t('workSources.panel.noRefs')}</p>}
        <ul className="ws-ref-list">
          {p.refs.map((r, i) => {
            const label = refLabel(ctx, r, numberOf);
            return (
              <li key={`${r.to}-${r.target}-${i}`} className={`ws-ref is-${r.to}${label === null ? ' is-missing' : ''}`}>
                <span className="ws-ref-to">{t(`workSources.refTo.${r.to}`)}</span>
                <span className="ws-ref-target">{label ?? t('workSources.panel.unresolved', { target: r.target })}</span>
                {r.to !== 'entry' && (
                  <input value={r.place} disabled={ro} aria-label={r.to === 'source' ? t('workSources.panel.place') : t('workSources.panel.partPlace')}
                    placeholder={r.to === 'source' ? t('workSources.panel.place') : t('workSources.panel.partPlace')} onChange={(e) => setRef(i, { place: e.target.value })} />
                )}
                <input value={r.note} disabled={ro} aria-label={t('libraryKinds.passageRefItem.note.label')} placeholder={t('libraryKinds.passageRefItem.note.label')} onChange={(e) => setRef(i, { note: e.target.value })} />
                {!ro && <button type="button" className="wk-link-btn wk-danger" aria-label={t('common.delete')} onClick={() => set({ refs: p.refs.filter((_, j) => j !== i) })}>×</button>}
              </li>
            );
          })}
        </ul>
        {!ro && (
          <div className="wk-actions ws-ref-add">
            {(['source', 'part', 'entry'] as const).filter((to) => kind === undefined || kind[to] !== 'none').map((to) => (
              <button key={to} type="button" className={`wk-btn wk-btn-small wk-btn-line${adding === to ? ' is-on' : ''}`} aria-pressed={adding === to} onClick={() => setAdding(adding === to ? null : to)}>
                {t(`workSources.panel.add.${to}`)}
              </button>
            ))}
          </div>
        )}
        {adding === 'source' && <><RefPicker store={ctx.store} kinds={['work', 'quote']} value={[]} multiple={false} canMake={false} onChange={(next) => { if (next[0] !== undefined) addRef('source', next[0]); }} /><PickButton kinds={['work', 'quote']} onSource={(id, place) => addRef('source', id, place)} /></>}
        {adding === 'part' && (
          <label className="wk-field">
            <span>{t('workSources.panel.add.part')}</span>
            <select value="" onChange={(e) => { if (e.target.value !== '') addRef('part', e.target.value); }}>
              <option value="">{t('workSources.panel.pickPart')}</option>
              {placed.filter((x) => x.node.id !== node.id).map((x) => <option key={x.node.id} value={x.node.id}>{x.number} {x.node.title || t('work.untitled')}</option>)}
            </select>
          </label>
        )}
        {adding === 'entry' && <EntityPick lens={ctx.lens} knowledge={ctx.work.knowledge} onPick={(id) => addRef('entry', id)} />}
      </fieldset>

      {!p.plan && (
        <fieldset className="ws-verdict">
          <legend>{t('workSources.panel.verdict')}</legend>
          <VerdictButtons value={p.verdict} disabled={ro} onPick={(v) => setP(withVerdict(p, v === p.verdict ? '' : v, p.verdictNote))} t={t} />
          {p.verdict !== '' && (
            <label className="wk-field">
              <span>{t('libraryKinds.passageItem.verdictNote.label')}</span>
              <textarea rows={2} value={p.verdictNote} disabled={ro} onChange={(e) => set({ verdictNote: e.target.value })} />
            </label>
          )}
          {p.verdictAt !== '' && <p className="lib-meta">{t('workSources.panel.verdictAt', { at: when(p.verdictAt) })}</p>}
          {p.proposal !== '' && <ProposalBox p={p} ro={ro} onAccept={() => setP(acceptProposal(p))} onReject={() => setP(rejectProposal(p))} t={t} />}
        </fieldset>
      )}

      <div className="wk-actions">
        {!ro && <button type="submit" className="wk-btn" disabled={busy || (p.kind === '' && model.passageKinds.length > 0) || (!p.plan && p.at.trim() === '')}>{t('common.save')}</button>}
        <button type="button" className="wk-btn wk-btn-line" onClick={onDone}>{t('common.cancel')}</button>
        {!ro && !isNew && <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={() => void remove()}>{t('common.delete')}</button>}
      </div>
    </form>
  );
}

/** Die vier Urteile als Knöpfe. */
export function VerdictButtons({ value, disabled, onPick, t }: { value: Verdict | ''; disabled: boolean; onPick: (v: Verdict) => void; t: T }) {
  return (
    <div className="ws-verdicts" role="group" aria-label={t('workSources.panel.verdict')}>
      {VERDICTS.map((v) => (
        <button key={v} type="button" disabled={disabled} aria-pressed={value === v} className={`ws-verdict-btn is-${v}${value === v ? ' is-on' : ''}`} onClick={() => onPick(v)}>
          {t(`workSources.state.${v}`)}
        </button>
      ))}
    </div>
  );
}

/** Der Vorschlag einer KI mit ihrem Grund — übernehmen oder verwerfen. */
export function ProposalBox({ p, ro, onAccept, onReject, t }: { p: Passage; ro: boolean; onAccept: () => void; onReject: () => void; t: T }) {
  return (
    <div className="ws-proposal">
      <p><span className="review-note-by">{t('workSources.proposal.by')}</span> <span className={`ws-state is-${p.proposal}`}>{verdictLabel(p.proposal, t)}</span>
        {p.proposalAt !== '' && <span className="lib-meta"> · {fmtDate(new Date(p.proposalAt), { day: 'numeric', month: 'short' }, t.lang)}</span>}</p>
      {p.proposalNote !== '' && <p className="ws-proposal-why">{p.proposalNote}</p>}
      {!ro && (
        <div className="wk-actions">
          <button type="button" className="wk-btn wk-btn-small" onClick={onAccept}>{t('workSources.proposal.accept')}</button>
          <button type="button" className="wk-btn wk-btn-small wk-btn-line" onClick={onReject}>{t('workSources.proposal.reject')}</button>
        </div>
      )}
    </div>
  );
}
