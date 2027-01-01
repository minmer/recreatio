/**
 * DAS SKRYPTORIUM ALS JSON (2026-10-23) — hinaus, herein, und die
 * Beschreibung daneben (siehe [[json-import-export]]).
 *
 * <code>
 *   { "format": "recreatio/scriptorium", "version": 1, "name": "…",
 *     "entries": [ { "id", "kind", "key", "data": { … } } ] }
 *   kind: "texttype" | "text" | "delivery" | "project"
 * </code>
 *
 * Dieselbe Maschine wie die Bibliothek (`library/libraryJson.ts`, `FormatSpec`):
 * an Ort und Stelle ändern, nur genannte Felder, Verweise als Kennung oder
 * `@schlüssel`, nichts wird gelöscht. Dazu zweierlei:
 *
 *   - ein Rodzaj tekstu trägt Felder (`fields`) wie ein Rodzaj in Nauka; ein
 *     Verweisfeld nennt seine Ziele (`to`) beim Namen eines Rodzaj in Nauka
 *     („Tajemnica") oder als `work`, `quote`, `person`, `text`;
 *   - ein Text eines Rodzaju trägt dessen Felder als weitere Schlüssel in
 *     `data`; ein Verweis darin darf ein Eintrag in Nauka BEIM NAMEN sein
 *     („Zwiastowanie") — gefunden unter den Einträgen der Rodzaje des Feldes.
 *
 * Quellen (Werke, Zitate, Personen) gehören in die Bibliothek: eine Datei mit
 * ihnen wird abgewiesen, mit dem Format, in das sie gehört.
 */

import { lookalikeLines, standLine } from '../library/importStand';
import { archiveDataGuide } from './archiveDataFormat';
import { belongsTable } from '../library/belongs';
import { indexWarnings, repeatsCore, repeatsCoreLine } from './archiveChecks';
import { mergeOpenPoints } from './openPoints';
import { countLines, readAmount, planLibraryImport, exportLibrary, kindsDoc, LIBRARY_FORMAT, markupDoc, bibleDoc, SCRIPTORIUM_FORMAT, type ExtraField, type FormatSpec, type ImportBase, type LibraryImportPlan } from '../library/libraryJson';
import { t } from '../core/i18n';
import { isUuid } from '../library/library';
import { ADDITION, ids, itemsOf, slug, str, WRITING_KINDS, type LibEntry, type Lookup } from '../library/libraryKinds';
import { CORE_KEYS, TEXT_TYPE_FIELD_TYPES, typeFieldsOf, type TypeField } from './textTypes';
import { isObject } from '../core/jsonKit';
import { sermonExample } from './sermons/formatExample';
import { archiveFormatGuide } from './sermons/archiveFormat';
import { markProposals, mergeProposals } from './sermons/proposals';
import { sermonDocProblems } from './sermons/docCheck';
import { inFull } from './sermons/passages/shortForm';
import type { PassageLook } from './sermons/passages/passageCheck';
import { anchorPassage, plainUnitsOfBody } from './work/workPassages';
import { applyFixes, onlyOps, previewGroups, readFixOps, titleOf as fixTitle, type FixResult, type PreviewGroup } from './importFix';
import type { NamePlace } from '../library/findName';
import { storePlace } from '../library/namePlaces';
import { undoItemsOf, type UndoItem } from './importUndo';

export { SCRIPTORIUM_FORMAT };
export const SCRIPTORIUM_VERSION = 1;

/** Was der Import über Nauka wissen kann — ohne sie bleiben Namen Namen (mit einer Warnung). */
interface ScriptoriumContext {
  /** Ein Rodzaj in Nauka: Kennung oder Name → seine Kennung. */
  readonly kindRef?: (token: string) => string | null;
  /** Ein Eintrag in Nauka beim Namen, unter den Einträgen dieser Rodzaje → seine Kennung. */
  readonly entryByName?: (name: string, kinds: readonly string[]) => string | null;
  /** 2026-11-15 — ein Eintrag von Nauka beim bleibenden Namen („@anna") oder Namen: Marken an Knoten, Regeln zu einem Eintrag. */
  readonly entryRef?: (token: string) => LibEntry | undefined;
  /** 2026-12-27 — a board of a base by its written name or id: its items and connections (without it: no base is open to ask). */
  readonly boards?: PassageLook;
  /** 2026-12-08 — ein gemeinsamer Import darf nur die Baza ändern (Abschnitt `knowledge`, keine `entries`). */
  readonly allowEmpty?: boolean;
  /** 2026-12-23 — the Scriptorium lies in a public area: a "quoted" text cannot come in (`sermons/docCheck.ts`). */
  readonly isPublic?: boolean;
  /** 2026-12-23 — this entry has a publication (never removed by an import, `importFix.ts`). */
  readonly published?: (id: string) => boolean;
  /** 2026-12-23 — checked against an empty state (check_import): removals are listed as "judged in the app". */
  readonly emptyBase?: boolean;
  /**
   * 2026-12-25 — the other places a name may point to (`library/findName.ts`): the neighbours of this store, the knowledge bases
   * of the lens, a planned section. This Scriptorium is always the first place. `complete` false: found nowhere = not checked.
   */
  readonly places?: () => readonly NamePlace[];
  readonly complete?: boolean;
}

const FIELD_KEY = /^[A-Za-z][A-Za-z0-9_]{0,40}$/;
/** Ziele eines Verweisfeldes, die keine Rodzaje in Nauka sind: die Quellen der Bibliothek und ein anderer Text. */
const PLAIN_TARGETS: ReadonlySet<string> = new Set(['work', 'quote', 'person', 'text']);

const SOURCES_NAMED: Readonly<Record<string, string>> = { work: 'scriptorium.json.sources.work', quote: 'scriptorium.json.sources.quote', person: 'scriptorium.json.sources.person' };

/** Die Grundgestalt (ohne Rodzaje tekstów eines Dokuments) — für den Export und die Beschreibung. */
const BASE_SPEC: FormatSpec = {
  format: SCRIPTORIUM_FORMAT,
  version: SCRIPTORIUM_VERSION,
  /* 2026-12-25 (order „Circles") — additions to things of a wider circle come with the import too. */
  kinds: [...WRITING_KINDS, ADDITION],
  saveOrder: ['texttype', 'unittemplate', 'worktemplate', 'station', 'project', 'node', 'text', 'delivery', 'rule', 'addition', 'importlog'],
  elsewhere: (kind) => SOURCES_NAMED[kind] !== undefined
    ? t('scriptorium.json.elsewhere.sources', { what: t(SOURCES_NAMED[kind]), format: LIBRARY_FORMAT })
    : kind === 'comment' ? t('scriptorium.json.elsewhere.comment')
    : kind === 'topic' ? t('scriptorium.json.elsewhere.topic')
    : null
};

/* -- Die Felder eines Rodzaj tekstu lesen -------------------------------------------------------- */

function readTypeFields(value: unknown, where: string, warn: (line: string) => void, ctx: ScriptoriumContext): unknown {
  const out: Record<string, unknown>[] = [];
  for (const [index, raw] of (Array.isArray(value) ? value : []).entries()) {
    if (!isObject(raw)) { warn(t('scriptorium.json.warn.notObject', { where, n: index + 1 })); continue; }
    const key = typeof raw.key === 'string' ? raw.key.trim() : '';
    if (!FIELD_KEY.test(key)) { warn(t('scriptorium.json.warn.badKey', { where, key })); continue; }
    if (CORE_KEYS.has(key)) { warn(t('scriptorium.json.warn.coreKey', { where, key })); continue; }
    /* 2026-12-25 — a field that repeats what every text has (audience, series, day …): kept, but said (`archiveChecks.ts`). */
    const core = repeatsCore(key, typeof raw.label === 'string' ? raw.label : '');
    if (core !== null) warn(repeatsCoreLine(where, key, core));
    if (out.some((f) => f.key === key)) { warn(t('scriptorium.json.warn.duplicate', { where, key })); continue; }
    const type = String(raw.type ?? 'line');
    if (!(TEXT_TYPE_FIELD_TYPES as readonly string[]).includes(type)) { warn(t('scriptorium.json.warn.badType', { where, key, type, types: TEXT_TYPE_FIELD_TYPES.join(', ') })); continue; }
    const field: Record<string, unknown> = { key, label: typeof raw.label === 'string' && raw.label.trim() !== '' ? raw.label.trim() : key, type };
    if (raw.multi === true) field.multi = true;
    if (typeof raw.says === 'string' && raw.says.trim() !== '') field.says = raw.says.trim();
    if (type === 'number' && typeof raw.unit === 'string' && raw.unit.trim() !== '') field.unit = raw.unit.trim();
    if (type === 'choice') {
      field.options = (Array.isArray(raw.options) ? raw.options : []).flatMap((o) => (typeof o === 'string' && o.trim() !== '' ? [{ value: o.trim(), label: o.trim() }]
        : isObject(o) && typeof o.value === 'string' && o.value.trim() !== '' ? [{ value: o.value.trim(), label: typeof o.label === 'string' && o.label.trim() !== '' ? o.label.trim() : o.value.trim() }] : []));
    }
    if (type === 'ref') {
      const to: string[] = [];
      for (const target of Array.isArray(raw.to) ? raw.to : typeof raw.to === 'string' ? [raw.to] : []) {
        const token = String(target).trim().replace(/^@/, '');
        if (token === '') continue;
        if (PLAIN_TARGETS.has(token)) { to.push(token); continue; }
        const id = ctx.kindRef?.(token) ?? (isUuid(token) ? token : null);
        if (id === null) { warn(t('scriptorium.json.warn.noKind', { where, key, token })); continue; }
        to.push(id);
      }
      if (to.length > 0) field.to = to;
      if (raw.locator === true) field.locator = true;
    }
    out.push(field);
  }
  return out;
}

/* -- Die Werte der Felder eines Rodzaj tekstu lesen -------------------------------------------- */

const yes = (v: unknown): boolean | null => {
  if (v === true || v === false) return v;
  const s = slug(String(v));
  return ['tak', 'yes', 'ja', 'true', '1'].includes(s) ? true : ['nie', 'no', 'nein', 'false', '0'].includes(s) ? false : null; // i18n-ignore — Werte aus Daten, jede Sprache
};

/** Wie ein Wert eines Feldes aus dem Dokument gelesen wird. */
function readerFor(field: TypeField, ctx: ScriptoriumContext): ExtraField['read'] {
  const one = (raw: unknown, where: string, x: Parameters<ExtraField['read']>[2]): unknown => {
    switch (field.type) {
      case 'number': {
        const n = readAmount(raw);
        if (n === null) { x.warn(t('scriptorium.json.warn.notNumber', { where, value: String(raw) })); return undefined; }
        return n;
      }
      case 'bool': {
        const b = yes(raw);
        if (b === null) { x.warn(t('scriptorium.json.warn.notBool', { where, value: String(raw) })); return undefined; }
        return b;
      }
      case 'date': {
        const s = String(raw).trim();
        if (!/^-?\d{1,4}(-\d{2}(-\d{2})?)?$/.test(s)) { x.warn(t('scriptorium.json.warn.notDate', { where, value: s })); return undefined; }
        return s;
      }
      case 'choice': {
        const s = String(raw).trim();
        const hit = field.options?.find((o) => o.value === s) ?? field.options?.find((o) => slug(o.label) === slug(s));
        if (hit === undefined) { x.warn(t('scriptorium.json.warn.unknownValue', { where, value: s })); return s; }
        return hit.value;
      }
      case 'ref': {
        const value = isObject(raw) && 'value' in raw ? raw.value : raw;
        const locator = isObject(raw) && typeof raw.locator === 'string' && raw.locator.trim() !== '' ? raw.locator.trim() : undefined;
        const token = typeof value === 'string' ? value.trim() : '';
        if (token === '') return undefined;
        /* Kennung oder @schlüssel — sonst ein Eintrag in Nauka beim Namen. */
        const id = isUuid(token) || token.startsWith('@') || ctx.entryByName === undefined
          ? x.resolve(token, where)
          : ctx.entryByName(token, (field.to ?? []).filter((one) => !PLAIN_TARGETS.has(one))) ?? x.resolve(token, where);
        if (id === null) return undefined;
        return field.locator === true && locator !== undefined ? { value: id, locator } : id;
      }
      case 'list':
        return Array.isArray(raw) ? raw.map((s) => String(s).trim()).filter(Boolean) : String(raw).split('\n').map((s) => s.trim()).filter(Boolean);
      default:
        return typeof raw === 'string' ? raw : typeof raw === 'number' ? String(raw) : JSON.stringify(raw);
    }
  };
  return (value, where, x) => {
    if (field.multi && field.type !== 'list') {
      const list = (Array.isArray(value) ? value : [value]).map((v) => one(v, where, x)).filter((v) => v !== undefined);
      return list;
    }
    return one(Array.isArray(value) && field.type !== 'list' ? value[0] : value, where, x);
  };
}

/* -- Die Gestalt für EIN Dokument ---------------------------------------------------------------- */

/**
 * Das Format für ein Dokument: die Rodzaje tekstów darin (beim Schlüssel oder
 * der Kennung) und die schon da sind — ein Text darin bekommt die Felder seines
 * Rodzaju.
 */
export function scriptoriumSpec(doc: unknown, base: ImportBase, ctx: ScriptoriumContext = {}): FormatSpec {
  const list: unknown[] = Array.isArray(doc) ? doc : isObject(doc) && Array.isArray(doc.entries) ? doc.entries : [];
  const inDoc = new Map<string, unknown>();
  for (const raw of list) {
    if (!isObject(raw) || raw.kind !== 'texttype' || !isObject(raw.data)) continue;
    if (typeof raw.key === 'string' && raw.key.trim() !== '') inDoc.set(raw.key.trim().replace(/^@/, '').toLowerCase(), raw.data.fields);
    if (typeof raw.id === 'string' && raw.id.trim() !== '') inDoc.set(raw.id.trim().toLowerCase(), raw.data.fields);
  }
  const fieldsOf = (token: string, resolve: (token: string) => string | null): readonly TypeField[] => {
    const bare = token.trim().replace(/^@/, '').toLowerCase();
    /* Ein Rodzaj aus demselben Dokument: seine Felder, wie sie dort stehen (gelesen wie beim Import). */
    if (inDoc.has(bare)) return typeFieldsOf(readTypeFields(inDoc.get(bare), '', () => undefined, ctx));
    const id = resolve(token);
    const entry: LibEntry | undefined = id === null ? undefined : base.get(id);
    return entry !== undefined && entry.kind === 'texttype' ? typeFieldsOf(entry.data.fields) : [];
  };
  return {
    ...BASE_SPEC,
    readFields: (value, where, warn) => readTypeFields(value, where, warn, ctx),
    extraFields: (kind, data, resolve) => {
      if (kind !== 'text') return [];
      const token = typeof data.textType === 'string' ? data.textType : Array.isArray(data.textType) && typeof data.textType[0] === 'string' ? data.textType[0] : '';
      if (token === '') return [];
      return fieldsOf(token, resolve).map((field) => ({ key: field.key, read: readerFor(field, ctx) }));
    }
  };
}

/** 2026-12-06 — eine Änderung, die ein Import an einem Werk macht (für das Protokoll `importlog`). */
export interface ImportChange {
  readonly id: string;
  readonly kind: string;
  readonly title: string;
  readonly change: 'new' | 'changed' | 'removed' | 'moved' | 'merged';
  readonly fields: readonly string[];
  /** Das Werk, zu dem es gehört (Kennung des Projekts), wenn bekannt. */
  readonly project?: string;
}

export interface ScriptoriumImportPlan extends LibraryImportPlan {
  /** Kennungen, die gelöscht werden ({"key": …, "remove": true}) — 2026-12-23: in den Kosz (`trash.ts`), nie gleich gelöscht. */
  readonly remove: readonly string[];
  readonly changes: readonly ImportChange[];
  /** 2026-12-23 — the preview in groups: new, changed, removed (with consequences), moved, replaced lists (`importFix.ts`). */
  readonly groups?: readonly PreviewGroup[];
  /** 2026-12-23 — every removal by name (check_import `removals`). */
  readonly removalLines?: readonly string[];
  /** 2026-12-23 — a duplicate merged into its original: duplicate id → original id. */
  readonly mergedInto?: ReadonlyMap<string, string>;
  readonly fix?: FixResult;
}

/**
 * 2026-12-06 — DER TEXT GEHÖRT ZU SEINEM KNOTEN: ein Knoten im Dokument darf seinen Text gleich mitbringen
 * (`"text": { "body": "…", "plan": […] }` statt eines Verweises). Daraus wird ein Text des Werks — der schon
 * verbundene, wenn es ihn gibt (seine Kennung bleibt, frühere Fassungen bleiben vergleichbar), sonst ein neuer mit
 * dem Schlüssel `<knoten>-text` — und der Knoten zeigt auf ihn. So steht jeder Text einmal, am untersten Knoten.
 */
function liftTexts(doc: unknown, base: ImportBase): unknown {
  const root = isObject(doc) ? doc : {};
  const list: unknown[] = Array.isArray(doc) ? doc : Array.isArray(root.entries) ? root.entries : [];
  const out: unknown[] = [];
  for (const raw of list) {
    if (!isObject(raw) || raw.kind !== 'node' || !isObject(raw.data) || !isObject(raw.data.text)) { out.push(raw); continue; }
    const key = typeof raw.key === 'string' ? raw.key.trim().replace(/^@/, '') : '';
    const known = (typeof raw.id === 'string' ? (base.own ?? base.get).call(base, raw.id) : undefined) ?? (key === '' ? undefined : (base.ownByKey ?? base.byKey).call(base, key));
    const linked = known === undefined ? undefined : ids(known.data, 'text')[0];
    const textKey = key === '' ? undefined : `${key}-text`;
    const given = raw.data.text as Record<string, unknown>;
    const project = raw.data.project ?? (known === undefined ? undefined : ids(known.data, 'project')[0]);
    const text: Record<string, unknown> = {
      kind: 'text',
      ...(linked !== undefined ? { id: linked } : textKey !== undefined ? { key: textKey } : {}),
      data: { ...(project === undefined ? {} : { project }), ...(typeof raw.data.title === 'string' && given.title === undefined && linked === undefined ? { title: raw.data.title } : {}), ...given }
    };
    const ref = linked ?? (textKey !== undefined ? `@${textKey}` : undefined);
    out.push(text);
    out.push({ ...raw, data: { ...raw.data, ...(ref === undefined ? {} : { text: ref }) } });
  }
  return Array.isArray(doc) ? out : { ...root, entries: out };
}

/* -- 2026-12-06: Abschnitte im Import ------------------------------------------------------------------- */

/** Wie ein Knoten im Dokument heisst (Kennung oder Schlüssel), klein geschrieben. */
const nodeToken = (raw: Record<string, unknown>): string =>
  (typeof raw.id === 'string' && raw.id.trim() !== '' ? raw.id.trim() : typeof raw.key === 'string' ? raw.key.trim().replace(/^@/u, '') : '').toLowerCase();

/** Abschnitte mit `"remove": true` aus einem Knoten des Dokuments nehmen und merken. */
function stripPassageRemovals(raw: unknown, removed: Map<string, Set<string>>): unknown {
  if (!isObject(raw) || raw.kind !== 'node' || !isObject(raw.data) || !Array.isArray(raw.data.passages)) return raw;
  const list = raw.data.passages as unknown[];
  if (!list.some((p) => isObject(p) && p.remove === true)) return raw;
  const token = nodeToken(raw);
  const gone = removed.get(token) ?? new Set<string>();
  const keep = list.filter((p) => {
    if (!isObject(p) || p.remove !== true) return true;
    if (typeof p.id === 'string' && p.id.trim() !== '') gone.add(p.id.trim());
    return false;
  });
  removed.set(token, gone);
  return { ...raw, data: { ...raw.data, passages: keep } };
}

const VERDICT_FIELDS = ['verdict', 'verdictNote', 'verdictAt', 'verdictSig'] as const;
const PROPOSAL_FIELDS = ['proposal', 'proposalNote', 'proposalAt'] as const;
const sameWords = (a: unknown, b: unknown): boolean =>
  typeof a === 'string' && typeof b === 'string' && a.replace(/\s+/gu, ' ').trim() !== '' && a.replace(/\s+/gu, ' ').trim() === b.replace(/\s+/gu, ' ').trim();

/**
 * DIE ABSCHNITTE EINES KNOTENS IM IMPORT (2026-12-06): die KI schreibt Abschnitte mit dem Text (Wortlaut `at`, Art,
 * Verweise, was er sagt) und darf einen VORSCHLAG machen (`proposal`, `proposalNote`, `proposalAt`) — das URTEIL
 * (`verdict*`) setzt nur der Autor in der App. Ein Abschnitt behält seine Kennung: zuerst nach Kennung, dann nach
 * gleichem Wortlaut `at` zugeordnet; neue bekommen eine. Was das Dokument nicht nennt, bleibt (wie das Gespräch);
 * `"remove": true` löscht — einen Abschnitt mit Urteil nie. Ein Urteil des Autors geht nie verloren.
 */
function mergePassages(plan: LibraryImportPlan, base: ImportBase, removed: ReadonlyMap<string, ReadonlySet<string>>): string[] {
  const warnings: string[] = [];
  const now = new Date().toISOString();
  for (const draft of plan.drafts) {
    if (draft.kind !== 'node') continue;
    const data = draft.data as Record<string, unknown>;
    const beforeData = draft.existing ? base.get(draft.id)?.data ?? {} : {};
    const before = itemsOf(beforeData, 'passages');
    const incoming = itemsOf(data, 'passages');
    const gone = new Set([...(removed.get(draft.id.toLowerCase()) ?? []), ...(removed.get((draft.key ?? '').toLowerCase()) ?? [])]);
    if (before.length === 0 && incoming.length === 0) continue;
    const title = str(beforeData, 'title') || str(data, 'title');
    const used = new Set<Record<string, unknown>>();
    let verdictTried = false;
    const out: Record<string, unknown>[] = [];
    for (const one of incoming) {
      const match = before.find((b) => !used.has(b) && b.id === one.id) ?? before.find((b) => !used.has(b) && sameWords(b.at, one.at));
      if (match !== undefined) used.add(match);
      const merged: Record<string, unknown> = { ...one, ...(match === undefined ? {} : { id: match.id }) };
      for (const k of VERDICT_FIELDS) {
        if (one[k] !== undefined && (match === undefined || JSON.stringify(one[k]) !== JSON.stringify(match[k]))) verdictTried = true;
        if (match === undefined || match[k] === undefined) delete merged[k]; else merged[k] = match[k];
      }
      /* Ein Vorschlag ohne Zeit bekommt die des Imports — so sieht man, dass er nach dem letzten Urteil kam. */
      if (merged.proposal === undefined) {
        if (match !== undefined) for (const k of PROPOSAL_FIELDS) if (match[k] !== undefined) merged[k] = match[k];
      } else if (typeof one.proposalAt !== 'string') {
        const same = match !== undefined && merged.proposal === match.proposal && (merged.proposalNote ?? '') === (match.proposalNote ?? '');
        merged.proposalAt = same && typeof match.proposalAt === 'string' ? match.proposalAt : now;
      }
      out.push(merged);
    }
    for (const b of before) {
      if (used.has(b)) continue;
      const id = str(b, 'id');
      if (gone.has(id)) {
        if (str(b, 'verdict') !== '') { warnings.push(t('scriptorium.json.warn.passageKeepVerdict', { title, passage: (str(b, 'at') || str(b, 'says') || id).slice(0, 60) })); out.push(b); }
        continue;
      }
      out.push(b);
    }
    /* Kennungen einmalig (eine neue, die zufällig einer alten gleicht, bekommt eine eigene). */
    const taken = new Set<string>();
    for (const p of out) {
      let id = typeof p.id === 'string' && p.id.trim() !== '' ? p.id : 'a1';
      for (let n = 1; taken.has(id); n += 1) id = `a${n}`;
      p.id = id;
      taken.add(id);
    }
    if (verdictTried) warnings.push(t('scriptorium.json.warn.passageVerdict', { title }));
    if (out.length === 0) delete data.passages; else data.passages = out;
  }
  return warnings;
}

/** Ein Abschnitt des Textes, der im (neuen) Text seines Knotens nicht steht — eine Warnung in der Vorschau. */
function detachedWarnings(drafts: readonly LibraryImportPlan['drafts'][number][], base: ImportBase): string[] {
  const out: string[] = [];
  for (const draft of drafts) {
    if (draft.kind !== 'node') continue;
    const passages = itemsOf(draft.data, 'passages').filter((p) => str(p, 'plan') !== 'yes' && str(p, 'at').trim() !== '');
    if (passages.length === 0) continue;
    const textId = ids(draft.data, 'text')[0];
    if (textId === undefined) continue;
    const textDraft = drafts.find((d) => d.id === textId);
    const before = base.get(draft.id)?.data ?? {};
    /* Nur, was der Import berührt: die Abschnitte oder den Text dieses Knotens. */
    if (textDraft === undefined && JSON.stringify(before.passages ?? null) === JSON.stringify(draft.data.passages ?? null)) continue;
    const body = str(textDraft?.data ?? base.get(textId)?.data ?? {}, 'body');
    const units = plainUnitsOfBody(body);
    for (const p of passages) {
      if (anchorPassage(str(p, 'at'), units) !== null) continue;
      out.push(t('scriptorium.json.warn.passageDetached', { title: str(draft.data, 'title'), passage: str(p, 'at').slice(0, 60) }));
    }
  }
  return out;
}

/** Herein: was ein Dokument für dieses Skryptorium bedeuten würde. */
/** Nur der Autor setzt sie (in der App), nie ein Import: Urteil, Wörter, gelesen, und die Marke „von der KI, nicht geprüft". */
const AUTHOR_ONLY = ['review', 'acceptedSig', 'wordForms', 'readAt', 'readSig', 'aiUnchecked', 'aiFields'] as const;
/** Was nie als Verbesserung der KI zählt: Gespräch, Text, Stand, Abschnitte, was nur der Autor setzt, die Zugehörigkeit. */
const NOT_AI_CONTENT: ReadonlySet<string> = new Set(['thread', 'text', 'status', 'passages', 'project', /* 2026-12-20 — ihre Punkte tragen die Marke selbst (`sermons/proposals.ts`) */ 'materials', ...AUTHOR_ONLY]);

/** 2026-12-13 — die Felder einer Beschreibung, die ein Import ändert (für die Marke „von der KI verbessert, nicht geprüft"). */
export function aiImproved(before: Readonly<Record<string, unknown>>, after: Readonly<Record<string, unknown>>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => !k.startsWith('_') && !NOT_AI_CONTENT.has(k) && JSON.stringify(emptyAsNull(before[k])) !== JSON.stringify(emptyAsNull(after[k])));
}
const emptyAsNull = (v: unknown): unknown => (v === undefined || v === '' || (Array.isArray(v) && v.length === 0) ? null : v);

export function planScriptoriumImport(doc: unknown, base: ImportBase, ctx: ScriptoriumContext = {}): ScriptoriumImportPlan | { error: string } {
  /* 2026-11-15 — ein Verweis eines Werks auf Nauka („@anna" an einem Knoten) geht durch die Linse, wenn das Skryptorium ihn nicht kennt. */
  const wide: ImportBase = ctx.entryRef === undefined ? base : {
    get: (id) => base.get(id),
    byKey: (key) => base.byKey(key) ?? ctx.entryRef!(key),
    /* 2026-12-06 — geändert wird nur, was in DIESEM Skryptorium liegt (`ImportBase.own`). */
    ...(base.own === undefined ? {} : { own: (id: string) => base.own!(id) }),
    ...(base.ownByKey === undefined ? {} : { ownByKey: (key: string) => base.ownByKey!(key) })
  };
  /* 2026-12-25 — a name finds its target in exactly one place, or says so (`library/findName.ts`). */
  if (ctx.places !== undefined) {
    const others = ctx.places;
    const here = storePlace({ libraryId: (base as Partial<{ libraryId: string }>).libraryId ?? '', own: (id) => (base.own !== undefined ? base.own(id) : base.get(id)), ownByKey: (key) => (base.ownByKey !== undefined ? base.ownByKey(key) : base.byKey(key)) }, t('libraryData.missing.here'));
    (wide as { places?: () => readonly NamePlace[] }).places = () => [here, ...others().filter((p) => p.id !== here.id || here.id === '')];
    (wide as { complete?: boolean }).complete = ctx.complete !== false;
  }
  /*
   * 2026-12-06 — {"kind": "node", "key": …, "remove": true}: löschen. 2026-12-23 — EVERY KIND OF THE ARCHIVE, AND ITEMS, AND MERGES
   * (`importFix.ts`): the operations leave the document here; what they do is decided after the plain plan (safeguards that need the
   * whole import: a text keeps its deliveries unless they are removed or moved too). Removed entries go to the trash (`trash.ts`).
   */
  const rootDoc = isObject(doc) ? doc : {};
  const rawList: unknown[] = Array.isArray(doc) ? doc : Array.isArray(rootDoc.entries) ? rootDoc.entries : [];
  const ops = readFixOps(rawList);
  const kept = ops.kept.filter((raw) => !onlyOps(raw, ops.requests));
  /* 2026-12-06 — ein Abschnitt mit `"remove": true` wird gelöscht (nur ohne Urteil des Autors), nicht als Feld gelesen. */
  const removedPassages = new Map<string, Set<string>>();
  /* 2026-12-27 — "@tab/x#l1" of a passage is written in full first (`passages/shortForm.ts`). */
  const cleaned = kept.map((raw) => inFull(stripPassageRemovals(raw, removedPassages)));
  const lifted = liftTexts(Array.isArray(doc) ? cleaned : { ...rootDoc, entries: cleaned }, base);
  /* 2026-12-23 — boards, notes, blocks, strands, pictures, places of service: errors stop the import (sermons/docCheck.ts) — also
   * for texts written inside a node, so after they are lifted out. */
  const liftedEntries = Array.isArray(lifted) ? lifted : (lifted as { entries?: unknown }).entries;
  const sermonProblems = sermonDocProblems(Array.isArray(liftedEntries) ? liftedEntries : kept, base as ImportBase & { all?: () => readonly LibEntry[] }, { isPublic: ctx.isPublic, boards: ctx.boards });
  if (sermonProblems.errors.length > 0) return { error: sermonProblems.errors.join('\n') };
  /* Ein Dokument, das nur löscht, ist ein Import ohne Einträge. */
  const onlyRemoves = kept.length === 0 && (rawList.length > 0 || (ctx.allowEmpty === true && (Array.isArray(doc) || Array.isArray(rootDoc.entries))));
  const first: LibraryImportPlan | { error: string } = onlyRemoves
    ? { drafts: [], created: 0, updated: 0, unchanged: 0, lines: [], warnings: [] }
    : planLibraryImport(lifted, wide, scriptoriumSpec(lifted, wide, ctx));
  if ('error' in first) return first;
  let planned: LibraryImportPlan = first;
  const counted = first.lines.length === 0 ? 0 : countLines(first.drafts, first, BASE_SPEC.kinds).length;
  /* 2026-12-23 — `"<field>$": "replace"`: the given list as read, before what is stored is merged in (`importFix.ts`). */
  const incoming = new Map<string, Map<string, Record<string, unknown>[]>>();
  for (const draft of planned.drafts) {
    const op = ops.requests.items.get(draft.id.toLowerCase()) ?? ops.requests.items.get((draft.key ?? '').toLowerCase());
    if (op === undefined || op.replace.size === 0) continue;
    incoming.set(draft.id, new Map([...op.replace].map((field) => [field, itemsOf(draft.data, field).map((i) => ({ ...i }))])));
  }
  /*
   * 2026-11-16 — DAS GESPRÄCH ÜBER EINEN KNOTEN WIRD ERGÄNZT, NICHT ERSETZT: eine KI schickt ihre Antworten (und darf
   * die Notizen des Autors weglassen); was schon dasteht, bleibt — dieselbe Kennung ersetzt die Notiz.
   */
  for (const draft of planned.drafts) {
    if (draft.kind !== 'node' || !draft.existing) continue;
    const before = itemsOf(base.get(draft.id)?.data ?? {}, 'thread');
    const incoming = itemsOf(draft.data, 'thread');
    if (before.length === 0) continue;
    const ids = new Set(incoming.map((n) => n.id));
    const merged = [...before.filter((n) => !ids.has(n.id)), ...incoming];
    if (merged.length > 0) (draft.data as Record<string, unknown>).thread = merged;
  }
  const passageWarnings = mergePassages(planned, base, removedPassages);
  /* 2026-12-20 — Materialien, Paralleles, Berichtigungen eines Kazanie: was schon dasteht, bleibt; Neues ist ein Vorschlag. */
  mergeProposals(planned.drafts, base);
  /* 2026-12-23 — merges, removed items, replaced lists, removed entries with their safeguards, moved deliveries (`importFix.ts`). */
  const fix = applyFixes(planned, base as ImportBase & { all?: () => readonly LibEntry[] }, ops.requests, incoming, { published: ctx.published, emptyBase: ctx.emptyBase });
  planned = { ...planned, drafts: fix.drafts, updated: planned.updated + fix.added };
  /* 2026-12-25 — open points: an import adds them, never answers, reopens or removes an answered one (`openPoints.ts`). */
  mergeOpenPoints(planned.drafts, (id) => base.get(id));
  /* 2026-12-23 — a board or a picture changes key by key: `mergeObjectField` in libraryJson. */
  /*
   * 2026-12-06 — ANGENOMMENES IST GESCHÜTZT. Was der Autor angenommen hat (ein Knoten oder das Ganze mit „review":
   * "accepted"), ändert kein Import mehr: seine Beschreibung bleibt, wie sie angenommen wurde. Offen bleiben nur das
   * Gespräch (`thread` — die KI antwortet), der Text (`text` — er entsteht nach der Annahme des Plans) und der
   * Arbeitsstand (`status`). Das Urteil selbst (`review`, `acceptedSig`) setzt nur der Autor in der App, nie ein Import.
   * Wer ein angenommenes Stück ändern will, öffnet es wieder („Do poprawy").
   */
  /* 2026-12-06 — `passages` wie der Text: die KI schreibt die Abschnitte mit dem Text (Urteile bleiben dem Autor, `mergePassages`). */
  const OPEN_FIELDS: ReadonlySet<string> = new Set(['thread', 'text', 'status', 'passages']);
  const protectWarnings: string[] = [];
  const keep: typeof planned.drafts[number][] = [];
  for (const draft of planned.drafts) {
    if (draft.kind !== 'node' && draft.kind !== 'project') {
      if (!draft.existing || JSON.stringify(base.get(draft.id)?.data ?? {}) !== JSON.stringify(draft.data)) keep.push(draft);
      continue;
    }
    const before: Record<string, unknown> = draft.existing ? { ...(base.get(draft.id)?.data ?? {}) } : {};
    const data = draft.data as Record<string, unknown>;
    /* Nur der Autor: das Urteil, die Wörter, und ob er gelesen hat (`readAt`/`readSig`, 2026-12-06). */
    for (const k of AUTHOR_ONLY) { if (before[k] === undefined) delete data[k]; else data[k] = before[k]; }
    if (draft.existing && str(before, 'review') === 'accepted') {
      const touched = [...new Set([...Object.keys(before), ...Object.keys(data)])]
        .filter((k) => !k.startsWith('_') && !OPEN_FIELDS.has(k) && JSON.stringify(before[k] ?? null) !== JSON.stringify(data[k] ?? null));
      for (const k of touched) { if (before[k] === undefined) delete data[k]; else data[k] = before[k]; }
      if (touched.length > 0) protectWarnings.push(t('scriptorium.json.warn.accepted', { title: str(before, 'title') || str(before, 'name'), fields: touched.join(', ') }));
    }
    /* 2026-12-13 — was die KI an einer schon bestehenden Beschreibung ändert, trägt die Marke „von der KI verbessert, nicht geprüft". */
    if (draft.existing) {
      const improved = aiImproved(before, data);
      if (improved.length > 0) {
        const had = str(before, 'aiUnchecked') === 'yes' ? str(before, 'aiFields').split(',').map((f) => f.trim()).filter((f) => f !== '') : [];
        data.aiUnchecked = 'yes';
        data.aiFields = [...new Set([...had, ...improved])].join(', ');
      }
    }
    if (draft.existing && JSON.stringify(before) === JSON.stringify(data)) continue;
    keep.push(draft);
  }
  /* 2026-12-20 — was an einem Kazanie neu ist, prüft der Autor, bevor es öffentlich wird. */
  markProposals(keep, base as ImportBase & { backlinks?: (id: string) => readonly LibEntry[] });
  const dropped = planned.drafts.length - keep.length;
  planned = { ...planned, drafts: keep, updated: planned.updated - dropped, unchanged: planned.unchanged + dropped, warnings: [...planned.warnings, ...protectWarnings, ...passageWarnings, ...detachedWarnings(keep, base), ...indexWarnings(keep, (base as ImportBase & { all?: () => readonly LibEntry[] }).all?.() ?? [])] };
  /* counted anew: what turned out to be as it was is not "changed" */
  if (counted > 0) planned = { ...planned, lines: [...countLines(keep, planned, BASE_SPEC.kinds), ...planned.lines.slice(counted)] };
  /* 2026-12-25 — where everything will stand, and new texts that look like stored ones (`library/importStand.ts`). */
  {
    const withAll = base as ImportBase & { all?: () => readonly LibEntry[] };
    const stand = standLine(keep, withAll);
    planned = { ...planned, lines: stand === null ? planned.lines : [...planned.lines, stand], warnings: [...planned.warnings, ...lookalikeLines(keep, withAll)] };
  }
  /* 2026-12-06 — was sich ändert, Feld für Feld: für das Protokoll und für die Ansicht der Stufen. */
  const projectOf = (kind: string, data: Readonly<Record<string, unknown>>, id: string): string | undefined =>
    kind === 'project' ? id : ids(data, 'project')[0];
  const changes: ImportChange[] = planned.drafts.map((d) => {
    const before = base.get(d.id)?.data ?? {};
    const keys = [...new Set([...Object.keys(before), ...Object.keys(d.data)])].filter((k) => !k.startsWith('_') && k !== 'aiUnchecked' && k !== 'aiFields');
    const fields = d.existing ? keys.filter((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(d.data[k] ?? null)) : Object.keys(d.data).filter((k) => !k.startsWith('_'));
    const project = projectOf(d.kind, d.data, d.id);
    /* 2026-12-23 — a delivery attached to another text is "moved" (`importFix.ts`). */
    const moved = fix.moves.some((m) => m.id === d.id);
    return { id: d.id, kind: d.kind, /* 2026-12-06 — ein Mensch liest es: der Titel, der Name, der Wortlaut einer Regel — nie der technische Schlüssel. */ title: d.kind === 'rule' ? str(d.data, 'rule').slice(0, 120) : String(d.data.title ?? d.data.name ?? '') || fixTitle(d.kind, d.data), change: moved ? 'moved' as const : d.existing ? 'changed' as const : 'new' as const, fields, ...(project === undefined ? {} : { project }) };
  });
  const remove = fix.remove;
  for (const r of fix.removals) {
    const stored = base.get(r.id);
    const project = stored === undefined ? undefined : projectOf(r.kind, stored.data, r.id);
    changes.push({ id: r.id, kind: r.kind, title: r.title, change: r.mergedInto === undefined ? 'removed' : 'merged', fields: [], ...(project === undefined ? {} : { project }) });
  }
  const nothing = planned.drafts.length === 0 && remove.length === 0;
  return {
    ...planned,
    lines: [
      ...planned.lines,
      ...(remove.length === 0 ? [] : [t('scriptorium.json.removing', { count: remove.length })]),
      ...fix.lines,
      /* 2026-12-23 — the same document a second time changes nothing — and says so. */
      ...(nothing && rawList.length > 0 ? [t('scriptoriumFix.line.nothing')] : [])
    ],
    warnings: [...planned.warnings, ...fix.warnings, ...sermonProblems.warnings],
    remove,
    changes,
    groups: previewGroups(changes, fix),
    removalLines: fix.removalLines,
    mergedInto: fix.mergedInto,
    fix
  };
}

/**
 * Das Protokoll eines Imports je Werk (Art `importlog`) — was neu ist, was sich geändert hat, was gelöscht wurde.
 * 2026-12-23 — WITH `undo` (`importUndo.ts`): every record of one import carries the same `importId` and the old values of its part;
 * what belongs to no work goes into one more record without a project. A part too large for one entry is split into several records.
 */
export function importLogs(changes: readonly ImportChange[], at: string, undo?: { readonly importId: string; readonly items: readonly UndoItem[] }): { kind: string; data: Record<string, unknown> }[] {
  const NONE = '';
  const projectOf = new Map(changes.map((c) => [c.id, c.project ?? NONE]));
  const byProject = new Map<string, { changes: ImportChange[]; undo: UndoItem[] }>();
  const slot = (p: string) => { let s = byProject.get(p); if (s === undefined) { s = { changes: [], undo: [] }; byProject.set(p, s); } return s; };
  for (const c of changes) {
    if (c.kind === 'importlog') continue;
    if (c.project === undefined && undo === undefined) continue;
    slot(c.project ?? NONE).changes.push(c);
  }
  for (const item of undo?.items ?? []) slot(projectOf.get(item.id) ?? NONE).undo.push(item);
  const out: { kind: string; data: Record<string, unknown> }[] = [];
  /* about 2.5 MB of old values per record (an entry may hold 4 MB sealed) */
  const BUDGET = 2_500_000;
  /* the record without a work first: the newest record of a work stays the last one written (`useWork` shows it) */
  for (const [project, part] of [...byProject].sort(([a], [b]) => (a === NONE ? 0 : 1) - (b === NONE ? 0 : 1))) {
    const lines = part.changes.map((c) => ({ id: c.id, kind: c.kind, title: c.title.slice(0, 120), change: c.change, ...(c.fields.length === 0 ? {} : { fields: c.fields.join(', ') }) }));
    const chunks: UndoItem[][] = [[]];
    let size = 0;
    for (const item of part.undo) {
      const n = JSON.stringify(item).length;
      if (size + n > BUDGET && chunks[chunks.length - 1]!.length > 0) { chunks.push([]); size = 0; }
      chunks[chunks.length - 1]!.push(item);
      size += n;
    }
    chunks.forEach((chunk, i) => out.push({
      kind: 'importlog',
      data: {
        ...(project === NONE ? {} : { project }), at,
        ...(i === 0 ? { changes: lines } : {}),
        ...(undo === undefined ? {} : { importId: undo.importId, undo: chunk })
      }
    }));
  }
  return out;
}

/** 2026-12-23 — what undoing this plan needs (`importUndo.ts`): old values from the store, fingerprints of what the plan writes. */
export function planUndoItems(plan: ScriptoriumImportPlan, get: (id: string) => LibEntry | undefined, trashOf: ReadonlyMap<string, string>): UndoItem[] {
  return undoItemsOf(plan.drafts, plan.remove, get, (e) => fixTitle(e.kind, e.data), trashOf, new Set(plan.mergedInto?.keys() ?? []));
}

/** Hinaus — mit `look` stehen im Zapis die Schlüssel. Nur die Arten des Skryptorium. */
export const exportScriptorium = (name: string, entries: readonly LibEntry[], look?: Lookup): Record<string, unknown> =>
  exportLibrary(name, entries, look, BASE_SPEC);

/** Die Gestalt ohne Dokument — für ein Formular, das einen Eintrag aus einer Antwort füllt (`patchFromDoc`). */
export const SCRIPTORIUM_SPEC: FormatSpec = BASE_SPEC;

/* -- Die Beschreibung --------------------------------------------------------------------------- */

/** Das Beispiel der Beschreibung — Werte in der Sprache der Anwendung, Schlüssel wie im Format. */
const textWithType = () => ({
  format: SCRIPTORIUM_FORMAT,
  version: SCRIPTORIUM_VERSION,
  name: t('scriptorium.json.example.name'),
  entries: [
    {
      kind: 'texttype', key: 'kazanie-maryjne',
      data: {
        name: t('scriptorium.json.example.typeName'),
        fields: [
          { key: 'tajemnica', label: t('scriptorium.json.example.mystery'), type: 'ref', to: [t('scriptorium.json.example.mystery')] },
          { key: 'obszar', label: t('scriptorium.json.example.area'), type: 'ref', to: [t('scriptorium.json.example.area')] },
          { key: 'fragment', label: t('scriptorium.json.example.fragment'), type: 'ref', to: ['work'], locator: true }
        ]
      }
    },
    {
      kind: 'text', key: 'zwiastowanie-modlitwa',
      data: {
        textType: '@kazanie-maryjne', title: t('scriptorium.json.example.title'), date: '2026-03-25', occasion: t('scriptorium.json.example.occasion'),
        tajemnica: t('scriptorium.json.example.annunciation'), obszar: t('scriptorium.json.example.prayer'), fragment: { value: '@bt', locator: t('scriptorium.json.example.locator') },
        plan: [{ id: 'p1', text: t('scriptorium.json.example.p1') }, { id: 'p2', text: t('scriptorium.json.example.p2'), kind: 'question' }],
        body: t('scriptorium.json.example.body')
      }
    }
  ]
});

/**
 * 2026-10-30 — am Ende „Jak aplikacja używa tych danych": Editor, Wygłoszenia am Plan, Seiten, LaTeX, Bazy
 * wiedzy, Programme der Schule, Dostęp dla AI — nur, was der Code tut.
 */
export function scriptoriumDescription(): string {
  return t('scriptorium.json.description', {
    format: SCRIPTORIUM_FORMAT, version: SCRIPTORIUM_VERSION, library: LIBRARY_FORMAT, kinds: kindsDoc(WRITING_KINDS),
    types: TEXT_TYPE_FIELD_TYPES.join(', '), coreKeys: [...CORE_KEYS.keys()].join(', '),
    example: JSON.stringify(textWithType(), null, 2), markup: markupDoc(), bible: bibleDoc()
  }) + `\n\n${t('sermons.format.guide', { example: JSON.stringify(sermonExample(), null, 2) })}` + `\n\n${archiveFormatGuide()}` + `\n\n${archiveDataGuide()}` + `\n\n${t('scriptoriumFix.guide')}` + `\n\n${belongsTable()}`;
}
