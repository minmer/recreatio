/**
 * 2026-10-24 — TEXT HINEIN, AUCH MIT SEINEM WERK.
 *
 * Zwei Wege, dieselben Teile:
 * <code>
 *   am Werk („Tekst źródła")      die Teile zu einem Werk, das es gibt          previewPortions / writePortions
 *   in den Źródła („Dzieło z tekstem")  ein Werk (Buch, Artykuł …), seine Autoren
 *                                 und sein Text — in EINEM Dokument            planWorkWithText
 * </code>
 * Das Werk ist ein Eintrag der Bibliothek wie jeder andere: es geht durch denselben Import
 * (`planLibraryImport` — Autoren, Zeitschrift, Verweise per `@schlüssel`; ein Werk mit
 * bekanntem Schlüssel wird ergänzt, nicht verdoppelt). Danach kommt der Text an genau dieses
 * Werk, in die gewählte Bibliothek (auch eine andere, private). Erst das Werk, dann die Teile,
 * dann das Verzeichnis: was misslingt, lässt nichts Halbes zurück, das auf Fehlendes zeigt.
 */

import { newId } from '../core/ids';
import { t } from '../core/i18n';
import { kindsDoc, LIBRARY_FORMAT, LIBRARY_VERSION, planLibraryImport, type ImportBase, type LibraryImportPlan } from './libraryJson';
import { kindOf, MUSIC_TYPES, WORK_TYPES, workTitle, type LibEntry, type LibKind } from './libraryKinds';
import type { LibraryStore } from './libraryStore';
import { SCHEMES, workScheme, type SchemeId } from './locations';
import {
  mathAsk, PART_KIND, partData, placeInManifest, portionDocs, readManifest, readPart,
  SOURCE_FORMAT, sourceTextUse, SOURCE_VERSION, sourceTextDescription, TEXT_KIND, type TexCheck, type TextManifest
} from './sourceText';
import { manifestWithout, partsNeeded, planTextChanges, type StoredPart, type TextChangePlan, type TextHome } from './textEdit';
import { checkQuote } from './quoteCheck';
import { saveTogether } from './libraryStore';
import { WorkspaceError } from '../core/session';
import { isObject } from '../core/jsonKit';

interface ImportSay {
  readonly lines: string[];
  readonly warnings: string[];
}

/* -- Die Teile zu einem Werk ------------------------------------------------------------------- */

/** 2026-12-10 — was der Planer über gespeicherte Teile wissen darf: die geladenen dieses Textes und die Texte anderer Werke. */
export interface StoredTexts {
  readonly part?: (key: string) => StoredPart | undefined;
  readonly other?: (workRef: string) => TextHome | undefined;
  /** 2026-12-10 — die Zitate dieses Werks: weicht eines vom neuen Text ab, sagt die Vorschau es. */
  readonly quotes?: readonly QuoteOfWork[];
  /** 2026-12-31 — what else is to be said about the plan (`figures/importPictures.ts`: its pictures). */
  readonly also?: (plan: TextChangePlan) => { readonly lines: readonly string[]; readonly warnings: readonly string[] };
}

export interface QuoteOfWork { readonly title: string; readonly text: string; readonly locator: string }

/**
 * 2026-12-10 — ZITATE GEGEN DEN NEUEN TEXT: jedes Zitat des Werks, dessen Stelle in einem geschriebenen Teil liegt, wird mit dessen
 * neuen Blöcken verglichen (`quoteCheck.ts`); was nicht gleich ist, wird eine Warnung — gespeichert wird trotzdem (das Zitat ist,
 * was der Zitierende schrieb; der Text, was dasteht).
 */
export function quoteWarnings(plan: TextChangePlan, quotes: readonly QuoteOfWork[]): string[] {
  if (plan.manifest === null || quotes.length === 0) return [];
  const after = readManifest(plan.manifest);
  const out: string[] = [];
  for (const q of quotes) {
    if (q.text.trim() === '' || q.locator.trim() === '') continue;
    const at = placeInManifest(after, q.locator);
    if (at.status !== 'found' || at.part === undefined) continue;
    const write = plan.writes.find((w) => w.key === at.part!.key);
    if (write === undefined) continue;
    const v = checkQuote(q.text, write.plan.blocks, q.locator, write.plan.scheme, write.plan.edition);
    if (v.state === 'same') continue;
    out.push(t(`librarySource.quoteCheck.warn.${v.state}`, { title: q.title, locator: q.locator, key: write.key, found: v.found ?? '', percent: Math.round(v.similarity * 100) }));
  }
  return out;
}

/**
 * Was das Dokument ändern würde — vor dem Speichern, ohne etwas zu speichern. 2026-11-01 — `tex`: der Prüfer der
 * Wzory (KaTeX), sobald er geladen ist; bis dahin sagt die Vorschau, dass sie die Wzory noch nicht gesetzt hat.
 * 2026-12-10 — `doc` ist das Dokument, wie es kam (ein Teil, `portions` oder eine Liste); Korrekturen an gespeicherten
 * Teilen (`textEdit.ts`) brauchen deren Blöcke (`stored`).
 */
export function previewPortions(work: LibEntry, manifest: TextManifest | undefined, doc: unknown, tex?: TexCheck, stored: StoredTexts = {}): ImportSay | { error: string } {
  const plan = planTextChanges(doc, {
    here: { work, ...(manifest === undefined ? {} : { manifest }), part: stored.part ?? (() => undefined) },
    ...(stored.other === undefined ? {} : { other: stored.other }),
    ...(tex === undefined ? {} : { tex })
  });
  if ('error' in plan) return plan;
  const lines = [...plan.lines];
  if (plan.writes.length === 0 && plan.removes.length === 0 && !lines.some((l) => l !== '')) return { error: plan.warnings[0] ?? t('librarySource.preview.nothing') };
  if (plan.unchecked > 0) lines.push(t('librarySource.preview.typesetting', { n: plan.unchecked }));
  const more = stored.also?.(plan) ?? { lines: [], warnings: [] };
  return { lines: [...lines, ...more.lines], warnings: [...plan.warnings, ...quoteWarnings(plan, stored.quotes ?? []), ...more.warnings] };
}

/** Die Teile eines Textes, die ein Dokument braucht, aus ihrem Speicher (nach Schlüssel). */
export async function loadParts(store: LibraryStore, manifest: TextManifest | undefined, keys: readonly string[]): Promise<Map<string, StoredPart>> {
  const out = new Map<string, StoredPart>();
  const wanted = (manifest?.parts ?? []).filter((p) => keys.includes(p.key));
  if (wanted.length === 0) return out;
  const loaded = await store.heavyMany(wanted.map((p) => p.id));
  wanted.forEach((m, i) => {
    const entry = loaded[i];
    if (entry === null || entry === undefined) return;
    const part = readPart(entry.data);
    out.set(m.key, { id: m.id, key: m.key, label: part.label, order: part.order, blocks: part.blocks });
  });
  return out;
}

/** Was ein Dokument an gespeicherten Teilen braucht (dieser Text; `all`: jeder Teil). */
export function keysNeeded(doc: unknown, manifest: TextManifest | undefined): string[] {
  const needs = partsNeeded(doc, manifest);
  return needs.all ? (manifest?.parts ?? []).map((p) => p.key) : [...needs.keys];
}

/** Ein anderer Text, aus dem Teile kommen (`take` mit `work`): wo er liegt und ob man dort schreiben darf. */
export interface OtherText {
  readonly store: LibraryStore;
  readonly work: LibEntry;
  readonly text: LibEntry;
  readonly writable: boolean;
}

/**
 * DIE TEILE SCHREIBEN — in `target` (die Bibliothek des Textes). 2026-12-10 — alles, was das Dokument ändert (ersetzen,
 * korrigieren, zusammensetzen, umbenennen, entfernen, aus einem anderen Werk holen), wird erst ganz geplant (`textEdit.ts`),
 * dann gespeichert: Teile und Verzeichnis in wenigen Zapisy, das Entfernen und Umziehen im letzten — zusammen mit dem anderen
 * Text in EINER Transaktion (`saveTogether`). Ein Fehler im Plan speichert nichts. Bekommt das Werk dabei seine Regel der
 * Stellen und schreibt man in seiner Bibliothek (`workStore`), steht sie danach dort.
 */
export async function writePortions(opts: {
  readonly target: LibraryStore;
  readonly work: LibEntry;
  readonly doc: unknown;
  readonly stage: (what: string) => void;
  readonly workStore?: LibraryStore;
  readonly tex?: TexCheck;
  readonly otherText?: (workRef: string) => OtherText | undefined;
}): Promise<ImportSay> {
  const { target, work, doc, stage, workStore, tex, otherText } = opts;
  const current = target.ownTexts(work.id)[0];
  const manifest = current === undefined ? undefined : readManifest(current.data);
  const textId = current?.id ?? newId();
  stage(t('librarySource.change.loading'));
  const here = await loadParts(target, manifest, keysNeeded(doc, manifest));
  /* Die anderen Texte, aus denen Teile kommen: je Werk geladen, was genannt ist. */
  const others = new Map<string, { home: TextHome; source: OtherText; manifest: TextManifest }>();
  const wanted = new Map<string, string[]>();
  for (const { work: ref, key } of partsNeeded(doc, manifest).other) wanted.set(ref, [...(wanted.get(ref) ?? []), key]);
  for (const [ref, keys] of wanted) {
    const source = otherText?.(ref);
    if (source === undefined) continue;
    const m = readManifest(source.text.data);
    const parts = await loadParts(source.store, m, keys);
    others.set(ref, { source, manifest: m, home: { work: source.work, textId: source.text.id, manifest: m, part: (k) => parts.get(k), writable: source.writable } });
  }
  const plan = planTextChanges(doc, {
    here: { work, textId, ...(manifest === undefined ? {} : { manifest }), part: (k) => here.get(k), writable: true },
    other: (ref) => others.get(ref)?.home,
    ...(tex === undefined ? {} : { tex }),
    newId
  });
  if ('error' in plan) throw new WorkspaceError(plan.error);
  if (plan.manifest === null && plan.moves.length === 0) return { lines: [...plan.lines, t('librarySource.write.nothing')], warnings: [...plan.warnings] };

  /* Die Teile in Zapisy zu höchstens FLUSH_PARTS / FLUSH_BYTES; jeder mit dem Verzeichnis, wie es nach ihm steht. */
  const FLUSH_PARTS = 400;
  const FLUSH_BYTES = 6 * 1024 * 1024;
  const final = plan.manifest ?? {};
  const finalParts = Array.isArray(final.parts) ? final.parts as { id: string }[] : [];
  const beforeIds = new Set((manifest?.parts ?? []).map((p) => p.id));
  const removedIds = new Set(plan.removes.map((r) => r.id));
  const batches: { id: string; kind: string; data: Record<string, unknown> }[][] = [[]];
  let bytes = 0;
  for (const w of plan.writes) {
    const input = { id: w.id, kind: PART_KIND, data: partData(textId, work.id, w.plan) };
    const size = JSON.stringify(input.data).length;
    const open = batches[batches.length - 1]!;
    if (open.length > 0 && (open.length >= FLUSH_PARTS || bytes + size >= FLUSH_BYTES)) { batches.push([]); bytes = 0; }
    batches[batches.length - 1]!.push(input);
    bytes += size;
  }
  const done = new Set<string>();
  for (const [i, batch] of batches.entries()) {
    const last = i === batches.length - 1;
    for (const x of batch) done.add(x.id);
    stage(t('librarySource.write.saving', { n: i + 1, total: batches.length }));
    const manifestNow = last ? final : {
      ...final,
      parts: [...finalParts.filter((p) => beforeIds.has(p.id) || done.has(p.id)), ...(manifest?.parts ?? []).filter((p) => removedIds.has(p.id))]
    };
    const remove = last ? [...plan.removes.map((r) => r.id), ...(plan.emptied && current !== undefined ? [textId] : [])] : [];
    const inputs = [...batch, ...(last && plan.emptied ? [] : [{ id: textId, kind: TEXT_KIND, data: manifestNow }])];
    if (!last || plan.moves.length === 0) { await target.saveAll(inputs, undefined, remove); continue; }
    /* Mit dem Umziehen: beide Texte in einer Transaktion. */
    const prepared = [await target.prepareSave(inputs, remove)];
    for (const move of plan.moves) {
      const other = [...others.values()].find((o) => o.home === move.home);
      if (other === undefined) continue;
      const keys = new Set(move.parts.map((p) => p.key));
      const left = other.manifest.parts.filter((p) => !keys.has(p.key));
      const otherInputs = left.length === 0 ? [] : [{ id: other.source.text.id, kind: TEXT_KIND, data: manifestWithout(other.manifest, keys, other.source.work.id) }];
      const otherRemove = [...move.parts.map((p) => p.id), ...(left.length === 0 ? [other.source.text.id] : [])];
      if (other.source.store === target) throw new WorkspaceError(t('librarySource.change.moveSameLibrary'));
      prepared.push(await other.source.store.prepareSave(otherInputs, otherRemove));
    }
    await saveTogether(prepared);
  }
  const schemeOfPlan = plan.writes.find((w) => w.plan.setScheme !== undefined)?.plan.setScheme;
  const warnings = [...plan.warnings];
  if (schemeOfPlan !== undefined && typeof work.data.scheme !== 'string' && workStore?.own(work.id) !== undefined) {
    await workStore.save({ id: work.id, kind: 'work', ...(work.key === undefined ? {} : { key: work.key }), data: { ...work.data, scheme: schemeOfPlan } }).catch(() => {
      warnings.push(t('librarySource.write.schemeFailed'));
    });
  }
  return { lines: [...plan.lines], warnings };
}

/* -- Ein Werk mit seinem Text ------------------------------------------------------------------ */

interface WorkWithTextPlan {
  /** Werk, Autoren, Zeitschrift … — wie der Import der Bibliothek sie schreiben würde. */
  readonly library: LibraryImportPlan;
  /** Das Werk, an das der Text kommt (neu, ergänzt oder unverändert). */
  readonly work: LibEntry;
  readonly workIsNew: boolean;
  /** Das Dokument mit seinem Text (`undefined`: nur das Werk). */
  readonly doc?: unknown;
  readonly lines: readonly string[];
  readonly warnings: readonly string[];
}

/** Ein Werk als Objekt: `{ key, data: {…} }` (wie im Import der Bibliothek) oder flach `{ key, workType, title, … }`. */
function workEntryOf(raw: Record<string, unknown>): Record<string, unknown> {
  const { key, id, kind: _kind, data, ...flat } = raw;
  return {
    kind: 'work',
    ...(typeof id === 'string' && id.trim() !== '' ? { id: id.trim() } : {}),
    ...(typeof key === 'string' && key.trim() !== '' ? { key: key.trim().replace(/^@/, '') } : {}),
    data: isObject(data) ? data : flat
  };
}

/**
 * DAS DOKUMENT PRÜFEN: das Werk (neu oder bekannt), was es nennt (`entries`: Personen, eine
 * Zeitschrift, ein Sammelband), und die Teile seines Textes. `textManifest`: was die Bibliothek
 * des Textes zu diesem Werk schon hat (ein bekanntes Werk kann schon Teile haben).
 */
export function planWorkWithText(
  raw: unknown, base: ImportBase, textManifest: (workId: string) => TextManifest | undefined = () => undefined, tex?: TexCheck, also?: StoredTexts['also']
): WorkWithTextPlan | { error: string } {
  if (!isObject(raw) || raw.format !== SOURCE_FORMAT) return { error: t('librarySource.withWork.expected', { format: SOURCE_FORMAT }) };
  if (raw.version !== SOURCE_VERSION) return { error: t('librarySource.import.unknownVersion', { version: String(raw.version), known: SOURCE_VERSION }) };

  let work: LibEntry | undefined;
  let library: LibraryImportPlan = { drafts: [], created: 0, updated: 0, unchanged: 0, lines: [], warnings: [] };
  const extra = Array.isArray(raw.entries) ? raw.entries : [];

  if (isObject(raw.work)) {
    const entry = workEntryOf(raw.work);
    const id = typeof entry.id === 'string' ? entry.id : newId();
    /* Die Regel der Stellen gleich ans neue Werk, wenn sie nicht aus seinem Rodzaj folgt. */
    const data = { ...(entry.data as Record<string, unknown>) };
    if (typeof raw.scheme === 'string' && SCHEMES.some((x) => x.id === raw.scheme) && data.scheme === undefined && workScheme(data) !== raw.scheme) data.scheme = raw.scheme;
    const planned = planLibraryImport({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, entries: [...extra, { ...entry, id, data }] }, base);
    if ('error' in planned) return planned;
    library = planned;
    const draft = planned.drafts.find((d) => d.kind === 'work' && (d.id === id || (typeof entry.key === 'string' && d.key?.toLowerCase() === entry.key.toLowerCase())));
    const known = typeof entry.key === 'string' ? base.byKey(entry.key) : base.get(id);
    work = draft !== undefined ? { id: draft.id, kind: 'work', ...(draft.key === undefined ? {} : { key: draft.key }), data: draft.data }
      : known !== undefined && known.kind === 'work' ? known : undefined;
    if (work === undefined) return { error: t('librarySource.withWork.workInvalid') };
  } else if (typeof raw.work === 'string' && raw.work.trim() !== '') {
    const ref = raw.work.trim().replace(/^@/, '');
    work = base.get(ref) ?? base.byKey(ref);
    if (work === undefined || work.kind !== 'work') return { error: t('librarySource.withWork.workUnknown', { work: raw.work }) };
    if (extra.length > 0) {
      const planned = planLibraryImport({ format: LIBRARY_FORMAT, version: LIBRARY_VERSION, entries: extra }, base);
      if ('error' in planned) return planned;
      library = planned;
    }
  } else {
    return { error: t('librarySource.withWork.workMissing') };
  }

  const docs = portionDocs(raw);
  const hasText = docs.some((d) => isObject(d) && (Array.isArray(d.blocks) || isObject(d.portion)));
  const text = hasText ? previewPortions(work, textManifest(work.id), raw, tex, also === undefined ? {} : { also }) : { lines: [], warnings: [t('librarySource.withWork.noText')] };
  if ('error' in text) return text;

  const title = workTitle(work.data);
  const isNew = base.get(work.id) === undefined;
  return {
    library,
    work,
    workIsNew: isNew,
    ...(hasText ? { doc: raw } : {}),
    lines: [
      t(isNew ? 'librarySource.withWork.newWork' : library.drafts.some((d) => d.id === work!.id) ? 'librarySource.withWork.fillWork' : 'librarySource.withWork.work', { title, key: work.key === undefined ? '' : ` [@${work.key}]` }),
      ...(library.drafts.filter((d) => d.id !== work!.id).length > 0 ? [t('librarySource.withWork.besides', { list: library.drafts.filter((d) => d.id !== work!.id).map((d) => t(d.existing ? 'librarySource.withWork.otherChanged' : 'librarySource.withWork.other', { kind: kindOf(d.kind)?.label ?? d.kind, title: String(d.data.title ?? d.data.surname ?? d.data.name ?? d.key ?? '') })).join(', ') })] : []),
      ...text.lines
    ],
    warnings: [...library.warnings, ...text.warnings]
  };
}

/* -- Beschreibung und Polecenie -------------------------------------------------------------------- */

/** Ein vollständiges Beispiel: ein Artykuł in einer Zeitschrift, mit Autor und Text in zwei Teilen. */
export const WORK_WITH_TEXT_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: SOURCE_FORMAT,
  version: SOURCE_VERSION,
  work: {
    key: 'kowalski2020',
    data: { workType: 'article', title: 'Miłość, która pyta', subtitle: 'O J 21,15-17', authors: ['@kowalski'], container: '@przeglad', year: '2020', volume: '12', issue: '2', pages: '45–60', language: 'pl' } // i18n-ignore
  },
  entries: [
    { kind: 'person', key: 'kowalski', data: { personType: 'person', givenNames: 'Jan', surname: 'Kowalski' } },
    { kind: 'work', key: 'przeglad', data: { workType: 'periodical', title: 'Przegląd Biblijny' } } // i18n-ignore
  ],
  scheme: 'pages',
  edition: { language: 'pl', pdfPageOffset: -44 },
  portions: [
    {
      portion: { key: 'wstep', label: 'Wstęp', order: 1 }, // i18n-ignore
      blocks: [
        { type: 'page', page: '45', pdf: 1 },
        { type: 'heading', level: 1, text: 'Miłość, która pyta' }, // i18n-ignore
        { type: 'paragraph', text: 'Trzykrotne pytanie Jezusa odpowiada trzykrotnemu zaparciu się Piotra.{{note 1}} Nie jest przesłuchaniem, lecz uzdrowieniem {{page 46 pdf 2}} pamięci.' }, // i18n-ignore
        { type: 'note', id: '1', text: 'Por. J 18,15-27.' } // i18n-ignore
      ]
    },
    {
      portion: { key: 'rozdz-1', label: '1. Słowa pytania', order: 2 }, // i18n-ignore
      blocks: [
        { type: 'heading', level: 2, text: '1. Słowa pytania' }, // i18n-ignore
        { type: 'paragraph', text: 'W dwóch pierwszych pytaniach pada czasownik agapao, w trzecim — phileo.' } // i18n-ignore
      ]
    }
  ]
};

/** 2026-10-26 — ein Werk mit Text hat keine Felder der Musik; ihre Beispiele gehören nicht hierher. */
const TEXT_TYPES: readonly string[] = WORK_TYPES.filter((t) => !MUSIC_TYPES.has(t.value)).map((t) => t.value);
const forText = (def: LibKind): LibKind => ({
  kind: def.kind, label: def.label, plural: def.plural, says: def.says, keyed: def.keyed, title: def.title, sort: def.sort, example: def.example,
  fields: def.fields.filter((f) => f.quiet !== true).filter((f) => f.when === undefined || TEXT_TYPES.some((workType) => f.when!({ workType })))
});

/**
 * Wie man ein Werk MIT seinem Text als ein Dokument schreibt — für Mensch und KI. 2026-10-30 — am Ende „Jak
 * aplikacja używa tych danych" einmal für beides: das Werk (ein Eintrag der Bibliothek) und der Text
 * (`SOURCE_TEXT_USE`; der Abschnitt des Textformats selbst bleibt darum weg).
 */
export function workWithTextDescription(scheme?: SchemeId): string {
  const work = forText(kindOf('work')!);
  const person = forText(kindOf('person')!);
  return `${t('librarySource.withWork.head', { format: SOURCE_FORMAT, version: SOURCE_VERSION })}
${kindsDoc([work, person])}

${sourceTextDescription(scheme, { usage: false }).replace(/^# .*\n/, `${t('librarySource.withWork.textHead')}\n`)}
${t('librarySource.withWork.exampleHead')}
${JSON.stringify(WORK_WITH_TEXT_EXAMPLE, null, 2)}

${t('librarySource.withWork.use')}
${sourceTextUse()}
`;
}

/** Der Auftrag für die eigene KI: Werk + Text aus einer Datei (PDF, Scan). */
export function workWithTextPrompt(): string {
  return `${t('librarySource.withWork.prompt')}
${mathAsk()}

${workWithTextDescription()}`;
}
