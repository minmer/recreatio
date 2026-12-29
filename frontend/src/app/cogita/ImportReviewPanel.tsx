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
 *
 * 2026-12-26 (documentation/COGITA-ORDER.md, C) — THIS FILE KEEPS WHAT IS KNOWN AND DECIDED ABOUT A DOCUMENT; what is drawn stands in
 * `importPage/WhatItDoes.tsx` (new · changed · deleted · stays), for the import page and for the schema's own import alike. "Accept all"
 * is gone: plain changes are on, what takes something away or turns it waits for a choice, and nothing is taken over while one is open.
 */

import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';

import { WorkspaceError } from '../core/session';
import { useT, withLang } from '../core/i18n';
import type { JsonPreview } from '../ui/JsonPanel';
import { calcAroundOf, calcImportNotes, type CalcImportNotes } from './calc/calcCheck';
import { ImportBlocked, structurePreview, type ImportPlan } from './json';
import { changeSummary, importSession, settled, type Decisions, type ImportChange, type ImportSession } from './importReview';
import { importGroups, readyToTake, withTied, type ImportGroups } from './importPage/importSteps';
import { WhatItDoes } from './importPage/WhatItDoes';
import { importTexts, loadImportTexts, type ReviewTexts } from './importTexts';
import type { CogitaLibrary } from './store';
import type { LayerMedia } from './layers/layerChecks';
import { MessageList } from '../ui/MessageList';
import { textsHeld } from '../pages/motion/text/textSources';
import { readTextsOf, readTextsOfBase } from './readTexts';
import { CogitaContext } from './ui';
import { nearOf } from './worlds/near';
import { crossCheckFor, crossUses, incomingLinksFor, incomingText, withWorlds, type CrossCheck } from './worldsImport';
import { checksReferences, hiddenInPlan } from '../refs/guard';
import { loadedStores } from '../library/libraryStore';
import { DOC_KINDS } from './kinds';

/** 2026-11-05 (Prompt 24) — was die Prüfung gegen andere Bazy für ein Dokument fand (je Stand der Baza einmal gerechnet). */
interface CrossFound {
  readonly revision: number;
  readonly check: CrossCheck | null;
  /** Die Rückfrage zu den Löschungen: was andere Bazy darauf zeigen lassen (leer: nichts). */
  readonly incoming: string;
}

/** 2026-12-26 — everything the review knows about one document right now: what it does, what is decided, what stops it. */
export interface ReviewState {
  readonly session: ImportSession;
  readonly plan: ImportPlan;
  readonly changes: readonly ImportChange[];
  readonly now: Decisions;
  readonly groups: ImportGroups;
  readonly take: ReturnType<typeof readyToTake>;
  /** What stops the import as it is decided now (`importProblems`), and edited values that cannot be read. */
  readonly blocked: readonly string[];
  readonly invalid: readonly string[];
  /** The plan with only what is accepted (`null`: it does not come about). */
  readonly decided: ImportPlan | null;
  /** About the calculator and other worlds: beside the plan's own warnings. */
  readonly alsoWarn: readonly string[];
  readonly advice: readonly string[];
  /** The links into other worlds are still being tried. */
  readonly checkingWorlds: boolean;
  /** What other worlds point at of the things this file deletes ('' — nothing). */
  readonly incoming: string;
  /** What texts point at: `null` while that is still being counted. */
  readonly texts: ReviewTexts | null;
}

/** How many things a base has of its own: entries, documents, kinds. */
const sizeOf = (lib: CogitaLibrary): number =>
  lib.entities().filter((e) => lib.isOwn(e.id)).length + DOC_KINDS.reduce((n, k) => n + lib.docs(k).filter((d) => lib.isOwn(d.id)).length, 0);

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
  /** 2026-12-26 — what the review knows about a document (the import page draws its steps from it). */
  state: (doc: unknown) => ReviewState | { error: string };
  choose: (doc: unknown, ids: readonly string[], on: boolean) => void;
  edit: (doc: unknown, id: string, text: string | null) => void;
  /** Libraries of texts were opened: count again. */
  textsOpened: () => void;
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
  /* 2026-12-26 (4d) — a world that was divided: what the worlds hold that took a part of it (`homeChecks.ts`: a tower is not made here a second time). */
  const went = JSON.stringify(lib.settingsEntry()?.data.movedTo ?? []);
  useEffect(() => {
    const ids = (JSON.parse(went) as { readonly id?: unknown }[]).map((x) => x?.id).filter((x): x is string => typeof x === 'string');
    if (me === null || ids.length === 0) return undefined;
    let alive = true;
    void Promise.all(ids.map((id) => nearOf({ me }, id).catch(() => null))).then(() => { if (alive) { kept.current = null; setCrossTick((n) => n + 1); } });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [went, me]);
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
    return { lines: [...changeSummary(changes), ...(extra && changes.length > 0 ? structurePreview(lib, plan, 80, changed) : [])], warnings: [...plan.warnings, ...hiddenOf(doc, plan), ...calcOf(doc).warnings, ...crossLines] };
  };
  /* 2026-12-29 — a public base and what this file would let it point at that not everybody can read (`refs/guard.ts`): said here in one line; refused on saving only for the new kinds of the Lexicon. */
  const hiddenRefs = useRef(new WeakMap<object, { revision: number; lines: readonly string[] }>());
  const hiddenOf = (doc: unknown, plan: ImportPlan): readonly string[] => {
    if (typeof doc !== 'object' || doc === null || !checksReferences(lib.libraryId)) return [];
    const had = hiddenRefs.current.get(doc);
    if (had !== undefined && had.revision === lib.revision) return had.lines;
    const one = { revision: lib.revision, lines: [] as readonly string[] };
    hiddenRefs.current.set(doc, one);
    void hiddenInPlan(lib.libraryId, [...plan.entities, ...plan.docs], (id) => lib.entry(id)?.data, (token) => lib.store.byKey(token)?.id, loadedStores()).then((said) => {
      one.lines = [...said.refused, ...(said.warning === '' ? [] : [said.warning])];
      if (one.lines.length > 0) setCrossTick((n) => n + 1);
    }, () => undefined);
    return one.lines;
  };
  /* 2026-12-26 — worked out once per document, state of the base and decision (a large file: 50 ms each time it is asked). */
  const kept = useRef<{ changes: readonly ImportChange[]; decisions: Decisions | null; media: LayerMedia | undefined; at: Pick<ReviewState, 'now' | 'groups' | 'take' | 'blocked' | 'invalid' | 'decided'> } | null>(null);
  const state = (doc: unknown): ReviewState | { error: string } => {
    const one = session(doc);
    const plan = one.plan();
    if ('error' in plan) return plan;
    askTexts(doc, plan);
    askPointing(plan);
    const changes = one.changes();
    const decisions = decisionsFor(doc);
    if (kept.current === null || kept.current.changes !== changes || kept.current.decisions !== decisions || kept.current.media !== mediaNow.current) {
      const now = settled(changes, decisions);
      const groups = importGroups(changes, sizeOf(lib));
      const decided = one.decide(now);
      kept.current = { changes, decisions, media: mediaNow.current, at: { now, groups, take: readyToTake(groups, now), blocked: 'error' in decided ? [decided.error] : decided.blocked, invalid: 'error' in decided ? [] : decided.invalid, decided: 'error' in decided ? null : decided.plan } };
    }
    const cross = crossOf(doc, plan);
    const calc = calcOf(doc);
    return {
      session: one, plan, changes, ...kept.current.at, texts: importTexts(), advice: calc.advice,
      alsoWarn: [...hiddenOf(doc, plan), ...calc.warnings, ...(cross?.check?.warnings ?? [])], incoming: cross?.incoming ?? '',
      checkingWorlds: cross === null && me !== null && (crossUses(lib, plan).length > 0 || (plan.removals ?? []).length > 0)
    };
  };
  /* 2026-12-25 (package 2) — what is chosen here is chosen by hand (`chosen`): a new count of texts never changes it. */
  const choose = (doc: unknown, ids: readonly string[], on: boolean): void => {
    const at = state(doc);
    if ('error' in at) return;
    const all = withTied(at.changes, ids);
    const accepted = new Set(at.now.accepted);
    for (const id of all) if (on) accepted.add(id); else accepted.delete(id);
    setReview({ doc, decisions: { accepted, edited: at.now.edited, chosen: new Set([...(at.now.chosen ?? []), ...all]) } });
  };
  const edit = (doc: unknown, id: string, text: string | null): void => {
    const at = state(doc);
    if ('error' in at) return;
    const edited = new Map(at.now.edited);
    if (text === null) edited.delete(id); else edited.set(id, text);
    const all = text === null ? [] : withTied(at.changes, [id]);
    setReview({ doc, decisions: { accepted: new Set([...at.now.accepted, ...all]), edited, chosen: new Set([...(at.now.chosen ?? []), ...all]) } });
  };
  const textsOpened = (): void => setTextsTick((n) => n + 1);
  const options = (doc: unknown): ReactNode => {
    const at = state(doc);
    if ('error' in at) return null;
    return (
      <>
        {at.advice.length > 0 && <div className="cg-muted" data-import-advice={at.advice.length}><MessageList lines={at.advice} /></div>}
        <WhatItDoes lib={lib} at={at} withBlocked onChoose={(ids, on) => choose(doc, ids, on)} onEdit={(id, text) => edit(doc, id, text)} onTextsOpened={textsOpened} />
      </>
    );
  };
  const decide = (doc: unknown): ImportPlan => {
    /* 2026-12-26 — nothing is taken over while something still waits for a choice (the page's button waits too; the schema's import asks here). */
    const changes = session(doc).changes();
    const waiting = readyToTake(importGroups(changes, 0), settled(changes, decisionsFor(doc))).open;
    if (waiting > 0) throw new WorkspaceError(t('cogitaImport.take.waits', { count: waiting }));
    const decided = session(doc).decide(decisionsFor(doc));
    if ('error' in decided) throw new WorkspaceError(decided.error);
    if (decided.invalid.length > 0) throw new WorkspaceError(t('cogitaData.reviewPanel.fixEdited', { list: decided.invalid.join('; ') }));
    if (decided.blocked.length > 0) throw new ImportBlocked(decided.blocked);
    /* 2026-11-05 (Prompt 24) — gefundene andere Bazy gehen im selben Zapis in die Ustawienia ("worlds"). */
    const add = typeof doc === 'object' && doc !== null ? crossDone.current.get(doc)?.check?.add ?? [] : [];
    return withWorlds(lib, { ...decided.plan, warnings: [...decided.plan.warnings, ...decided.kept] }, add);
  };
  return { preview, options, decide, plan: (doc) => session(doc).plan(), state, choose, edit, textsOpened };
}
