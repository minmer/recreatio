/**
 * 2026-10-25 — DIE DURCHSICHT EINES IMPORTS (`importReview.ts`): unter dem Plan jede Änderung an dem,
 * was es schon gibt — Feld für Feld, vorher und nachher, anzunehmen oder nicht, und mit einem Wert, der
 * sich vor dem Speichern ändern lässt —, und das Neue, angenommen vorgeschlagen. Gespeichert wird nur,
 * was angenommen ist. Gleich, ob das Dokument von der eigenen KI kommt oder von Hand geschrieben ist.
 *
 * 2026-11-03 — EIN PLAN JE DOKUMENT (`importSession`): die Vorschau, die Durchsicht und das Speichern sehen dieselben
 * Kennungen für das Neue. Vorher plante das Speichern neu — mit neuen Kennungen —, die Annahmen trafen nichts mehr,
 * und alles Neue fiel still weg. Was den Zapis blockiert, steht hier, bevor jemand speichert.
 *
 * 2026-12-25 (package 2) — A WORLD OVER THE OLD ONE: each removal says how many texts point at it („17 texts point here",
 * `importTexts.ts`, joint 2); one that only the whole world asks for starts unticked. Under the list the line of joint 3 names
 * the Scriptoria that were not looked at; opening them counts again.
 */

import { useContext, useRef, useState, type ReactNode } from 'react';

import { WorkspaceError } from '../core/session';
import { useT, withLang } from '../core/i18n';
import type { JsonPreview } from '../ui/JsonPanel';
import { calcAroundOf, calcImportNotes, type CalcImportNotes } from './calc/calcCheck';
import { ImportBlocked, structurePreview, type ImportPlan } from './json';
import { changeSummary, editedValue, editText, importSession, settled, type Decisions, type ImportChange, type ImportSession } from './importReview';
import { importTexts, loadImportTexts, type ReviewTexts } from './importTexts';
import { Missing } from '../ui/Missing';
import type { CogitaLibrary } from './store';
import type { LayerMedia } from './layers/layerChecks';
import { TexText } from '../ui/tex/Tex';
import { MessageList } from '../ui/MessageList';
import { textsHeld } from '../pages/motion/text/textSources';
import { readTextsOf, readTextsOfBase } from './readTexts';
import { CogitaContext } from './ui';
import { crossCheckFor, crossUses, incomingLinksFor, incomingText, withWorlds, type CrossCheck } from './worldsImport';
import { KitReviewSection } from './KitReviewSection';

/** 2026-11-05 (Prompt 24) — was die Prüfung gegen andere Bazy für ein Dokument fand (je Stand der Baza einmal gerechnet). */
interface CrossFound {
  readonly revision: number;
  readonly check: CrossCheck | null;
  /** Die Rückfrage zu den Löschungen: was andere Bazy darauf zeigen lassen (leer: nichts). */
  readonly incoming: string;
}

/**
 * Die Durchsicht für ein JSON-Fach: `preview` sagt, was der Import tut (gezählt an dem, was sich wirklich ändert),
 * `options` zeichnet die Durchsicht unter den Plan, `decide` gibt beim Speichern DENSELBEN Plan mit nur dem
 * Angenommenen — oder sagt, was ihn blockiert. Was angenommen ist, gilt für genau dieses Dokument.
 */
export function useImportReview(lib: CogitaLibrary, media?: LayerMedia): {
  preview: (doc: unknown, extra?: boolean) => JsonPreview | { error: string };
  options: (doc: unknown) => ReactNode;
  decide: (doc: unknown) => ImportPlan;
  /** 2026-12-11 — der Plan des Dokuments, wie vorgeschlagen (dieselben Kennungen): was er an Dateien braucht. */
  plan: (doc: unknown) => ImportPlan | { error: string };
} {
  const t = useT();
  /* 2026-12-11 (Schichten, P5) — die Dateien eines Pakets, die schon gewählt sind: ein Medium mit Datei dort fehlt nicht (`layer.mediaMissing`). */
  const mediaNow = useRef(media);
  mediaNow.current = media;
  const [review, setReview] = useState<{ doc: unknown; decisions: Decisions } | null>(null);
  /*
    2026-11-05 (Prompt 24) — VERWEISE IN ANDERE BAZY: nach der Vorschau einmal je Dokument und Stand der Baza gegen jene geprüft
    (geöffnet mit dem Konto); was gefunden wurde, kommt als Hinweis dazu, gefundene Bazy gehen beim Speichern in "worlds".
  */
  const me = useContext(CogitaContext)?.me ?? null;
  const crossDone = useRef(new WeakMap<object, CrossFound>());
  const crossStarted = useRef(new WeakMap<object, number>());
  const [, setCrossTick] = useState(0);
  const crossOf = (doc: unknown, plan: ImportPlan): CrossFound | null => {
    if (me === null || typeof doc !== 'object' || doc === null) return null;
    const had = crossDone.current.get(doc);
    if (had !== undefined && had.revision === lib.revision) return had;
    const gone = new Set((plan.removals ?? []).map((r) => r.id));
    if (crossUses(lib, plan).length === 0 && gone.size === 0) return { revision: lib.revision, check: null, incoming: '' };
    if (crossStarted.current.get(doc) !== lib.revision) {
      const revision = lib.revision;
      crossStarted.current.set(doc, revision);
      void Promise.all([crossCheckFor(me, lib, plan).catch(() => null), incomingLinksFor(me, lib, gone).catch(() => [])]).then(([check, incoming]) => {
        crossDone.current.set(doc, { revision, check, incoming: incomingText(incoming) });
        setCrossTick((n) => n + 1);
      });
    }
    return null;
  };
  const sessions = useRef<{ lib: CogitaLibrary; map: WeakMap<object, ImportSession> } | null>(null);
  /* 2026-12-25 (package 2) — what texts point at (joint 2, `importTexts.ts`): every plan counts them once they are loaded. */
  const session = (doc: unknown): ImportSession => {
    if (typeof doc !== 'object' || doc === null) return importSession(lib, doc, () => mediaNow.current, importTexts);
    if (sessions.current === null || sessions.current.lib !== lib) sessions.current = { lib, map: new WeakMap() };
    let one = sessions.current.map.get(doc);
    if (one === undefined) { one = importSession(lib, doc, () => mediaNow.current, importTexts); sessions.current.map.set(doc, one); }
    return one;
  };
  /*
    2026-12-25 (package 2) — A WORLD OVER THE OLD ONE: as soon as a plan deletes anything, the texts that point at it are counted
    (joint 2 is loaded then, not before). A library opened from the line of joint 3 makes them be counted again.
  */
  const [, setTextsTick] = useState(0);
  const askPointing = (plan: ImportPlan): void => {
    if ((plan.removals ?? []).length === 0 || importTexts() !== null) return;
    void loadImportTexts().then(() => setTextsTick((n) => n + 1));
  };
  const decisionsFor = (doc: unknown): Decisions | null => (review !== null && review.doc === doc ? review.decisions : null);
  /* 2026-12-21 — the texts of the document's text labs, out of the Library, once per document and state: then the plan is made again
     (`textsHeld`). Read from the plan: there the names of works are already those the questions will carry. */
  const textsAsked = useRef(new WeakMap<object, number>());
  const askTexts = (doc: unknown, plan: ImportPlan): void => {
    if (typeof doc !== 'object' || doc === null || textsAsked.current.get(doc) === lib.revision) return;
    textsAsked.current.set(doc, lib.revision);
    const before = textsHeld();
    const planned = [...plan.entities.map((e) => e.data.drawing), ...plan.docs.filter((d) => d.kind === 'graphic').map((d) => d.data.drawing)];
    void Promise.all([readTextsOf(lib.markupLook, planned), readTextsOfBase(lib)]).then(() => { if (textsHeld() !== before) setCrossTick((n) => n + 1); });
  };
  /*
    2026-12-23 (CALC) — WHAT THE CHECK SAYS ABOUT THE CALCULATOR (`calcImportNotes`), as `check_import` says it, against this base: its
    warnings stand with the plan's; its advice (one line for the number questions that say nothing) stands quietly under them, never a
    warning and never blocking. In the language of this dialog; once per document, base, state and language.
  */
  const calcSeen = useRef(new WeakMap<object, { lib: CogitaLibrary; revision: number; lang: string; notes: CalcImportNotes }>());
  const calcOf = (doc: unknown): CalcImportNotes => {
    const make = (): CalcImportNotes => withLang(t.lang, () => calcImportNotes(doc, calcAroundOf(lib)));
    if (typeof doc !== 'object' || doc === null) return make();
    const had = calcSeen.current.get(doc);
    if (had !== undefined && had.lib === lib && had.revision === lib.revision && had.lang === t.lang) return had.notes;
    const notes = make();
    calcSeen.current.set(doc, { lib, revision: lib.revision, lang: t.lang, notes });
    return notes;
  };
  const preview = (doc: unknown, extra = true): JsonPreview | { error: string } => {
    const one = session(doc);
    const plan = one.plan();
    if ('error' in plan) return plan;
    askTexts(doc, plan);
    askPointing(plan);
    const changes = one.changes();
    const changed = new Set(changes.filter((c) => !c.isNew).map((c) => c.targetId));
    const cross = crossOf(doc, plan);
    const crossLines = cross === null ? (me !== null && (crossUses(lib, plan).length > 0 || (plan.removals ?? []).length > 0) ? [t('cogitaData.reviewPanel.checkingWorlds')] : [])
      : [...(cross.check?.warnings ?? []), ...(cross.incoming === '' ? [] : [cross.incoming])];
    return { lines: [...changeSummary(changes), ...(extra && changes.length > 0 ? structurePreview(lib, plan, 80, changed) : [])], warnings: [...plan.warnings, ...calcOf(doc).warnings, ...crossLines] };
  };
  const options = (doc: unknown): ReactNode => {
    const advice = calcOf(doc).advice;
    return (
      <>
        {advice.length > 0 && <div className="cg-muted" data-import-advice={advice.length}><MessageList lines={advice} /></div>}
        <ImportReview lib={lib} session={session(doc)} decisions={decisionsFor(doc)} onDecisions={(decisions) => setReview({ doc, decisions })}
          incoming={typeof doc === 'object' && doc !== null ? crossDone.current.get(doc)?.incoming ?? '' : ''}
          texts={importTexts()} onTextsOpened={() => setTextsTick((n) => n + 1)} />
      </>
    );
  };
  const decide = (doc: unknown): ImportPlan => {
    const decided = session(doc).decide(decisionsFor(doc));
    if ('error' in decided) throw new WorkspaceError(decided.error);
    if (decided.invalid.length > 0) throw new WorkspaceError(t('cogitaData.reviewPanel.fixEdited', { list: decided.invalid.join('; ') }));
    if (decided.blocked.length > 0) throw new ImportBlocked(decided.blocked);
    /* 2026-11-05 (Prompt 24) — gefundene andere Bazy gehen im selben Zapis in die Ustawienia ("worlds"). */
    const add = typeof doc === 'object' && doc !== null ? crossDone.current.get(doc)?.check?.add ?? [] : [];
    return withWorlds(lib, { ...decided.plan, warnings: [...decided.plan.warnings, ...decided.kept] }, add);
  };
  return { preview, options, decide, plan: (doc) => session(doc).plan() };
}

function ImportReview({ lib, session, decisions, onDecisions, incoming, texts, onTextsOpened }: {
  lib: CogitaLibrary; session: ImportSession; decisions: Decisions | null; onDecisions: (d: Decisions) => void; incoming: string;
  /** 2026-12-25 (package 2) — what texts point at: `null` while joint 2 loads. */
  texts: ReviewTexts | null; onTextsOpened: () => void;
}) {
  const t = useT();
  const changes = session.changes();
  /* 2026-12-25 (package 2) — a removal not chosen by hand follows its default, also after the texts were counted again. */
  const now = settled(changes, decisions);
  const fresh = changes.filter((c) => c.isNew);
  const edits = changes.filter((c) => !c.isNew && c.remove !== true);
  /* 2026-11-03 — die Löschungen des Dokuments: jede beim Namen, abwählbar. */
  const gone = changes.filter((c) => c.remove === true);
  /* 2026-11-03 — was den Zapis so, wie er jetzt angekreuzt ist, blockieren würde — bevor jemand auf „Zapisz" drückt. */
  const decided = session.decide(now);
  const blocked = 'error' in decided ? [] : decided.blocked;
  const plan = session.plan();
  if (changes.length === 0) return null;

  /* 2026-12-25 (package 2) — what is ticked or unticked here is chosen by hand (`chosen`): a new count of texts never changes it. */
  const set = (ids: readonly string[], on: boolean) => {
    const accepted = new Set(now.accepted);
    for (const id of ids) if (on) accepted.add(id); else accepted.delete(id);
    onDecisions({ accepted, edited: now.edited, chosen: new Set([...(now.chosen ?? []), ...ids]) });
  };
  const edit = (id: string, text: string | null) => {
    const edited = new Map(now.edited);
    if (text === null) edited.delete(id); else edited.set(id, text);
    const accepted = new Set(now.accepted);
    if (text !== null) accepted.add(id);
    onDecisions({ ...now, accepted, edited });
  };
  /* 2026-12-25 (package 2) — the Scriptoria the count of texts did not look at (joint 3); after opening them it counts again. */
  const notOpen = texts === null ? [] : texts.missing.map((s) => ({ name: s.name, libraryId: s.libraryId }));
  const keptForTexts = gone.filter((c) => c.kept === true && !now.accepted.has(c.id)).length;
  const freshOn = fresh.filter((c) => now.accepted.has(c.id)).length;
  const goneOn = gone.filter((c) => now.accepted.has(c.id)).length;
  const editsOn = edits.filter((c) => now.accepted.has(c.id)).length;

  /* Änderungen nach dem, was sie ändern. */
  const groups = new Map<string, ImportChange[]>();
  for (const c of edits) groups.set(`${c.target}:${c.targetId}`, [...(groups.get(`${c.target}:${c.targetId}`) ?? []), c]);

  return (
    <div className="cg-review" data-import-review="">
      <p className="wk-json-h">{t('cogitaData.reviewPanel.title')}</p>
      <p className="cg-muted" data-review-summary="">
        {t('cogitaData.reviewPanel.summary', {
          fresh: t('cogitaData.reviewPanel.freshCount', { count: freshOn }), total: fresh.length,
          edits: edits.length > 0 ? t('cogitaData.reviewPanel.summaryEdits', { edits: t('cogitaData.reviewPanel.editsCount', { count: editsOn }), total: edits.length }) : '',
          gone: gone.length > 0 ? t('cogitaData.reviewPanel.summaryGone', { on: goneOn, total: gone.length }) : ''
        })}
        {edits.length > 0 && ` ${t('cogitaData.reviewPanel.editsNeedAccept')}`}
        {` ${t('cogitaData.reviewPanel.allOrNothing')}`}
      </p>
      {blocked.length > 0 && (
        <div className="wk-error" role="alert" data-review-blocked={blocked.length}>
          <p>{t('cogitaData.reviewPanel.blocked')}</p>
          {/* 2026-11-22 (A3) — alle, gleiche zusammen (statt der ersten 20). */}
          <MessageList lines={blocked} />
        </div>
      )}
      {/* 2026-12-22 (KITS, K10/K14/K15) — the kits of the workbench tried: trials, every tool, laboratories with a changed kit. */}
      {!('error' in plan) && <KitReviewSection lib={lib} plan={plan} />}

      {edits.length > 0 && (
        <section className="cg-review-part" aria-label={t('cogitaData.reviewPanel.edits')}>
          <div className="cg-row">
            <strong>{t('cogitaData.reviewPanel.editsHead', { count: edits.length })}</strong>
            <button type="button" className="wk-link-btn" onClick={() => set(edits.map((c) => c.id), true)}>{t('cogitaData.reviewPanel.acceptAll')}</button>
            <button type="button" className="wk-link-btn" onClick={() => set(edits.map((c) => c.id), false)}>{t('cogitaData.reviewPanel.rejectAll')}</button>
          </div>
          {[...groups.values()].map((list) => (
            <div key={`${list[0]!.target}:${list[0]!.targetId}`} className="cg-review-item" data-review-target={list[0]!.targetId}>
              <p className="cg-review-title"><TexText text={list[0]!.title} /></p>
              <ul className="cg-review-fields">
                {list.map((c) => <ChangeRow key={c.id} change={c} on={now.accepted.has(c.id)} edited={now.edited.get(c.id)} onToggle={(on) => set([c.id], on)} onEdit={(text) => edit(c.id, text)} />)}
              </ul>
            </div>
          ))}
        </section>
      )}

      {gone.length > 0 && (
        <section className="cg-review-part" aria-label={t('cogitaData.reviewPanel.gone')} data-review-removals={gone.length}>
          <div className="cg-row">
            <strong>{t('cogitaData.reviewPanel.goneHead', { count: gone.length })}</strong>
            <button type="button" className="wk-link-btn" onClick={() => set(gone.map((c) => c.id), true)}>{t('common.all')}</button>
            <button type="button" className="wk-link-btn" onClick={() => set(gone.map((c) => c.id), false)}>{t('cogitaData.reviewPanel.noneOf')}</button>
          </div>
          <p className="cg-muted">{t('cogitaData.reviewPanel.goneNote')}</p>
          {keptForTexts > 0 && <p className="cg-muted" data-review-texts-kept={keptForTexts}>{t('cogitaData.reviewPanel.textsKeep', { count: keptForTexts })}</p>}
          <Missing stores={notOpen} onOpen={async () => { if (texts !== null) await texts.open(); onTextsOpened(); }} />
          {incoming !== '' && <p className="wk-note" data-review-incoming="">{incoming}</p>}
          <ul className="cg-review-new">
            {gone.map((c) => (
              <li key={c.id} {...(c.texts === undefined ? {} : { 'data-review-texts': c.texts })}>
                <label className="pe-check">
                  <input type="checkbox" checked={now.accepted.has(c.id)} onChange={(e) => set([c.id], e.target.checked)} data-review-remove={c.targetId} />
                  <span><TexText text={c.title} /><span className="cg-muted"> — {c.afterText}</span></span>
                </label>
              </li>
            ))}
          </ul>
        </section>
      )}

      {fresh.length > 0 && (
        <section className="cg-review-part" aria-label={t('cogitaData.reviewPanel.fresh')}>
          <div className="cg-row">
            <strong>{t('cogitaData.reviewPanel.freshHead', { count: fresh.length })}</strong>
            <button type="button" className="wk-link-btn" onClick={() => set(fresh.map((c) => c.id), true)}>{t('common.all')}</button>
            <button type="button" className="wk-link-btn" onClick={() => set(fresh.map((c) => c.id), false)}>{t('cogitaData.reviewPanel.noneOf')}</button>
          </div>
          <details open={fresh.length <= 30 || undefined}>
            <summary>{t('cogitaData.reviewPanel.marked', { marked: t('cogitaData.reviewPanel.markedCount', { count: freshOn }), total: fresh.length })}</summary>
            <ul className="cg-review-new">
              {fresh.map((c) => (
                <li key={c.id}>
                  <label className="pe-check">
                    <input type="checkbox" checked={now.accepted.has(c.id)} onChange={(e) => set([c.id], e.target.checked)} data-review-new={c.targetId} />
                    <span><TexText text={c.title} />{c.afterText !== '' && <span className="cg-muted"> — {c.afterText}</span>}</span>
                  </label>
                </li>
              ))}
            </ul>
          </details>
        </section>
      )}
    </div>
  );
}

/** Eine Änderung: annehmen oder nicht, vorher und nachher, und der vorgeschlagene Wert zum Ändern. */
function ChangeRow({ change, on, edited, onToggle, onEdit }: { change: ImportChange; on: boolean; edited: string | undefined; onToggle: (on: boolean) => void; onEdit: (text: string | null) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState('');
  const problem = edited === undefined ? null : (() => { const read = editedValue(change, edited); return 'error' in read ? read.error : null; })();
  return (
    <li className="cg-review-field" data-review-change={change.id}>
      <label className="pe-check">
        <input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} aria-label={t('cogitaData.reviewPanel.acceptOne', { name: change.fieldLabel ?? change.title })} />
        <span><strong>{change.fieldLabel ?? t('cogitaData.reviewPanel.whole')}</strong>{change.target === 'kind' && change.afterText !== '' && <> — {change.afterText}</>}</span>
      </label>
      {change.target !== 'kind' && (
        <div className="cg-review-values">
          <p><span className="cg-muted">{t('cogitaData.reviewPanel.before')} </span>{change.beforeText}</p>
          <p><span className="cg-muted">{edited === undefined ? t('cogitaData.reviewPanel.after') : t('cogitaData.reviewPanel.afterEdited')} </span>{edited === undefined ? change.afterText : edited}</p>
          {problem !== null && <p className="wk-error">{problem}</p>}
        </div>
      )}
      {change.edit !== null && !open && (
        <div className="cg-row">
          <button type="button" className="wk-link-btn" onClick={() => { setDraft(edited ?? editText(change)); setOpen(true); }}>{t('cogitaData.reviewPanel.editProposal')}</button>
          {edited !== undefined && <button type="button" className="wk-link-btn" onClick={() => onEdit(null)}>{t('cogitaData.reviewPanel.backToProposal')}</button>}
        </div>
      )}
      {open && (
        <div className="cg-review-edit">
          <textarea rows={change.edit === 'json' ? 6 : change.edit === 'blocks' ? 5 : 2} value={draft} onChange={(e) => setDraft(e.target.value)} aria-label={t('cogitaData.reviewPanel.editedValue', { name: change.fieldLabel ?? '' })} spellCheck={change.edit !== 'json'} />
          {change.edit === 'blocks' && <p className="wk-hint">{t('cogitaData.reviewPanel.paragraphsHint')}</p>}
          <div className="cg-row">
            <button type="button" className="wk-btn wk-btn-line" onClick={() => { onEdit(draft); setOpen(false); }}>{t('common.done')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
    </li>
  );
}
