/**
 * 2026-12-10 — EINEN GESPEICHERTEN TEXT ÄNDERN, durch denselben Import (`recreatio/source-text` v1).
 *
 * Ein Dokument trägt je Teil genau EINE Art Inhalt (oder keine):
 * <code>
 *   "blocks": […]                         der Teil ganz (neu oder ersetzt) — wie bisher
 *   "edits": [{n, block} | {n, delete} | {after, blocks} | {into, blocks}]
 *                                         Korrekturen an den gespeicherten Blöcken (n = Nummer wie in read_text/export_text)
 *   "take": [{key, work?, first?, last?, rev?, move?}]
 *                                         der Teil zusammengesetzt aus gespeicherten Teilen (Teilen, Zusammenlegen, aus einem anderen Werk)
 *   "remove": true                        der Teil fällt weg
 *   (nichts)                              die Blöcke bleiben; Name, Reihenfolge, Schlüssel ("oldKey") ändern sich
 * </code>
 * Am Dokument: `"base"` (Stand des ganzen Textes, `textRev`) und `"replace": [{find, with, parts?, count?}]` (Ersetzen im ganzen
 * Text, nur mit `base`). Am Teil: `"rev"` (Stand dieses Teils, `partRev`) — Pflicht für `edits` und `remove`: wer nach einem
 * älteren Stand korrigiert, wird abgewiesen, nichts geht verloren.
 *
 * Alles wird gegen den Stand VOR dem Import gerechnet (ein Teil kann sich selbst teilen), dann geht jeder neue Inhalt durch
 * `planSourceImport` wie ein gewöhnlicher Teil — dieselben Prüfungen, dieselben Warnungen. Rein: kein Speicher, kein Netz
 * (Vorschau, Import, MCP `check_import` im Dienst).
 */

import { t } from '../core/i18n';
import { isObject } from '../core/jsonKit';
import { workTitle, type LibEntry } from './libraryKinds';
import { schemeOf } from './locations';
import {
  nestBlocks, nextManifest, overlapFindings, pageRangeLabel, planSourceImport, readManifest, samePart,
  type OverlapFinding, type SourceBlock, type SourcePlan, type TexCheck, type TextManifest
} from './sourceText';

/* -- Stand: ein Fingerabdruck je Teil und je Text --------------------------------------------------- */

/** 64 Bit aus zwei 32-Bit-Mischungen (cyrb53-artig) — synchron, im Browser, in Node und in Jint gleich. */
export function hash64(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
}

/** Der Stand eines Teils: Name, Reihenfolge und Blöcke, wie gespeichert. Ändert sich ein Zeichen, ändert er sich. */
export const partRev = (p: { readonly label: string; readonly order: number; readonly blocks: readonly SourceBlock[] }): string =>
  hash64(JSON.stringify([p.label, p.order, p.blocks]));

/** Der Stand eines ganzen Textes: aus den Ständen seiner Teile (Reihenfolge der Aufzählung egal). */
export const textRev = (parts: readonly { readonly key: string; readonly rev: string }[]): string =>
  hash64(parts.map((p) => `${p.key}\u0000${p.rev}`).sort().join('\n'));

/* -- Was der Planer vom Speicher braucht ------------------------------------------------------------ */

export interface StoredPart {
  readonly id: string;
  readonly key: string;
  readonly label: string;
  readonly order: number;
  readonly blocks: readonly SourceBlock[];
}

/** Ein Text, wie er gespeichert ist: das Werk, sein Verzeichnis und die schon geladenen Teile (nach Schlüssel). */
export interface TextHome {
  readonly work: LibEntry;
  readonly textId?: string;
  readonly manifest?: TextManifest;
  readonly part: (key: string) => StoredPart | undefined;
  /** Darf hier geschrieben werden (für `take` mit `move`)? */
  readonly writable?: boolean;
}

export interface ChangeContext {
  readonly here: TextHome;
  /** Der Text eines anderen Werks (`"@schlüssel"` oder Kennung) — für `take` mit `work`. */
  readonly other?: (workRef: string) => TextHome | undefined;
  readonly tex?: TexCheck;
  readonly newId?: () => string;
}

/* -- Das Dokument lesen ------------------------------------------------------------------------------- */

interface Take { readonly key: string; readonly work?: string; readonly rev?: string; readonly first?: number; readonly last?: number; readonly move: boolean }
type Edit =
  | { readonly op: 'set'; readonly n: number; readonly block: Record<string, unknown>; readonly was?: string }
  | { readonly op: 'delete'; readonly n: number; readonly was?: string }
  | { readonly op: 'after' | 'into'; readonly n: number; readonly blocks: readonly unknown[] };
interface Item {
  readonly at: string;
  readonly key: string;
  readonly oldKey?: string;
  readonly label?: string;
  readonly order?: number;
  readonly rev?: string;
  readonly remove: boolean;
  readonly blocks?: readonly unknown[];
  readonly edits?: readonly Edit[];
  readonly take?: readonly Take[];
}
interface Replace { readonly find: string; readonly with: string; readonly parts?: readonly string[]; readonly count?: number }
interface ChangeDoc {
  readonly root: Record<string, unknown>;
  readonly items: readonly Item[];
  readonly base?: string;
  readonly replace: readonly Replace[];
}

const str = (v: unknown): string => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const int = (v: unknown): number | undefined => (typeof v === 'number' && Number.isInteger(v) ? v : undefined);

/** Hat das Dokument etwas, das nur gegen einen gespeicherten Text Sinn hat? (Sonst ist es ein gewöhnlicher Import.) */
export function usesChanges(raw: unknown): boolean {
  const docs = Array.isArray(raw) ? raw : [raw];
  return docs.some((d) => isObject(d) && (d.base !== undefined || d.replace !== undefined
    || (Array.isArray(d.portions) ? d.portions : [d]).some((p) => isObject(p) && (p.rev !== undefined || p.remove !== undefined || p.edits !== undefined || p.take !== undefined
      || (isObject(p.portion) && p.portion.oldKey !== undefined)))));
}

function readDoc(raw: unknown): ChangeDoc | { error: string } {
  const docs = (Array.isArray(raw) ? raw : [raw]).filter(isObject);
  if (docs.length === 0) return { error: t('librarySource.import.oneObject') };
  const root = docs[0]!;
  const items: Item[] = [];
  const replace: Replace[] = [];
  let base: string | undefined;
  for (const doc of docs) {
    if (str(doc.base) !== '') base = str(doc.base);
    if (doc.replace !== undefined) {
      if (!Array.isArray(doc.replace)) return { error: t('librarySource.change.replaceShape') };
      for (const r of doc.replace) {
        if (!isObject(r) || str(r.find) === '' || typeof r.with !== 'string') return { error: t('librarySource.change.replaceShape') };
        replace.push({
          find: str(r.find), with: r.with,
          ...(Array.isArray(r.parts) ? { parts: r.parts.map(str).filter((x) => x !== '') } : {}),
          ...(int(r.count) === undefined ? {} : { count: int(r.count)! })
        });
      }
    }
    /* Nur `base` + `replace`, ohne Teil: ein Ersetzen im ganzen Text, kein leerer Teil. */
    const bare = doc.replace !== undefined && ['portion', 'key', 'blocks', 'edits', 'take', 'remove'].every((k) => doc[k] === undefined);
    const list = Array.isArray(doc.portions) ? doc.portions : bare ? [] : [doc];
    for (const one of list) {
      const n = items.length + 1;
      const at = t('librarySource.preview.partPrefix', { n });
      if (!isObject(one)) return { error: `${at}${t('librarySource.import.oneObject')}` };
      const portion = isObject(one.portion) ? one.portion : { key: one.key, label: one.label, order: one.order };
      const key = str(portion.key).trim();
      /* export_text gibt einen langen Teil in Stücken: ein Stück als `blocks` zurück hiesse, den Rest zu löschen. */
      if (one.partial !== undefined && one.blocks !== undefined) return { error: `${at}${t('librarySource.change.partial', { key })}` };
      const modes = ['blocks', 'edits', 'take', 'remove'].filter((m) => one[m] !== undefined && one[m] !== false);
      if (modes.length > 1) return { error: `${at}${t('librarySource.change.oneMode', { key, list: modes.join(', ') })}` };
      let edits: Edit[] | undefined;
      if (one.edits !== undefined) {
        if (!Array.isArray(one.edits) || one.edits.length === 0) return { error: `${at}${t('librarySource.change.editShape', { key })}` };
        edits = [];
        for (const e of one.edits) {
          const read = readEdit(e);
          if (read === null) return { error: `${at}${t('librarySource.change.editShape', { key })} ${JSON.stringify(e).slice(0, 120)}` };
          edits.push(read);
        }
      }
      let take: Take[] | undefined;
      if (one.take !== undefined) {
        if (!Array.isArray(one.take) || one.take.length === 0) return { error: `${at}${t('librarySource.change.takeShape', { key })}` };
        take = [];
        for (const x of one.take) {
          if (!isObject(x) || str(x.key).trim() === '') return { error: `${at}${t('librarySource.change.takeShape', { key })}` };
          take.push({
            key: str(x.key).trim(),
            ...(str(x.work).trim() === '' ? {} : { work: str(x.work).trim() }),
            ...(str(x.rev) === '' ? {} : { rev: str(x.rev) }),
            ...(int(x.first) === undefined ? {} : { first: int(x.first)! }),
            ...(int(x.last) === undefined ? {} : { last: int(x.last)! }),
            move: x.move === true
          });
        }
      }
      items.push({
        at,
        key,
        ...(str(portion.oldKey).trim() === '' ? {} : { oldKey: str(portion.oldKey).trim() }),
        ...(str(portion.label).trim() === '' ? {} : { label: str(portion.label).trim().slice(0, 200) }),
        ...(typeof portion.order === 'number' && Number.isFinite(portion.order) ? { order: portion.order } : {}),
        ...(str(one.rev) === '' ? {} : { rev: str(one.rev) }),
        remove: one.remove === true,
        ...(Array.isArray(one.blocks) ? { blocks: one.blocks } : {}),
        ...(edits === undefined ? {} : { edits }),
        ...(take === undefined ? {} : { take })
      });
    }
  }
  return { root, items, ...(base === undefined ? {} : { base }), replace };
}

function readEdit(e: unknown): Edit | null {
  if (!isObject(e)) return null;
  const was = str(e.was) === '' ? {} : { was: str(e.was) };
  if (int(e.n) !== undefined && e.delete === true) return { op: 'delete', n: int(e.n)!, ...was };
  if (int(e.n) !== undefined && isObject(e.block)) return { op: 'set', n: int(e.n)!, block: e.block, ...was };
  if (int(e.after) !== undefined && Array.isArray(e.blocks)) return { op: 'after', n: int(e.after)!, blocks: e.blocks };
  if (int(e.into) !== undefined && Array.isArray(e.blocks)) return { op: 'into', n: int(e.into)!, blocks: e.blocks };
  return null;
}

/** Welche gespeicherten Teile der Planer braucht: Schlüssel dieses Textes (`all`: jeden) und Teile anderer Werke. */
export function partsNeeded(raw: unknown, manifest: TextManifest | undefined): { readonly all: boolean; readonly keys: readonly string[]; readonly other: readonly { readonly work: string; readonly key: string }[] } {
  const doc = readDoc(raw);
  if ('error' in doc) return { all: false, keys: [], other: [] };
  const known = new Set((manifest?.parts ?? []).map((p) => p.key));
  const keys = new Set<string>();
  const other: { work: string; key: string }[] = [];
  for (const item of doc.items) {
    for (const k of [item.key, item.oldKey]) if (k !== undefined && known.has(k)) keys.add(k);
    for (const x of item.take ?? []) if (x.work === undefined) { if (known.has(x.key)) keys.add(x.key); } else other.push({ work: x.work, key: x.key });
  }
  return { all: doc.base !== undefined || doc.replace.length > 0, keys: [...keys], other };
}

/* -- Blöcke als Baum (die Aussagen mit ihrem Inhalt), mit ihren Nummern ---------------------------------- */

interface Node {
  /** Die Nummer im gespeicherten Teil (−1: neu). */
  readonly n: number;
  block: Record<string, unknown>;
  kids?: Node[];
  gone?: boolean;
}

const isBoxType = (type: unknown): boolean => type === 'statement' || (typeof type === 'string' && !['heading', 'paragraph', 'quote', 'list', 'table', 'note', 'page', 'figure', 'code'].includes(type));

function treeOf(blocks: readonly SourceBlock[], offset = 0): Node[] {
  const top: Node[] = [];
  const open = new Map<string, Node>();
  blocks.forEach((b, i) => {
    const { in: inside, ...rest } = b;
    const box = b.type === 'statement' && b.id !== undefined;
    const block: Record<string, unknown> = { ...rest };
    if (box) delete block.id;
    const node: Node = { n: offset + i, block, ...(box ? { kids: [] } : {}) };
    const parent = inside === undefined ? undefined : open.get(inside);
    (parent?.kids ?? top).push(node);
    if (box) open.set(b.id!, node);
  });
  return top;
}

/** Neue Blöcke (wie im Import geschrieben, Aussagen mit `blocks`) als Knoten. */
function nodesOfRaw(list: readonly unknown[]): Node[] {
  return list.filter(isObject).map((b) => {
    const { blocks, ...rest } = b;
    return { n: -1, block: rest, ...(Array.isArray(blocks) ? { kids: nodesOfRaw(blocks) } : {}) };
  });
}

function rawOfTree(nodes: readonly Node[]): Record<string, unknown>[] {
  return nodes.filter((x) => x.gone !== true).map((x) => (x.kids === undefined ? { ...x.block } : { ...x.block, blocks: rawOfTree(x.kids) }));
}

const countNodes = (nodes: readonly Node[]): number => nodes.reduce((sum, x) => sum + 1 + countNodes(x.kids ?? []), 0);

/** Was ein Block an Wörtern trägt, für `was` — Leerzeichen zusammengezogen. */
function wordsOf(b: Record<string, unknown>): string {
  const bits: string[] = [];
  for (const k of ['label', 'title', 'text', 'alt', 'page']) if (typeof b[k] === 'string') bits.push(b[k] as string);
  for (const k of ['items', 'columns']) if (Array.isArray(b[k])) bits.push(...(b[k] as unknown[]).map(str));
  if (Array.isArray(b.rows)) for (const r of b.rows as unknown[]) if (Array.isArray(r)) bits.push(...r.map(str));
  return bits.join(' ').replace(/\s+/g, ' ').trim();
}

interface EditResult { readonly blocks: Record<string, unknown>[]; readonly changed: number; readonly deleted: number; readonly added: number }

/** Die Korrekturen an einem gespeicherten Teil: jede `n` zählt im Stand VOR den Korrekturen. */
function applyEdits(stored: readonly SourceBlock[], edits: readonly Edit[], key: string): EditResult | { error: string } {
  const top = treeOf(stored);
  const where = new Map<number, { node: Node; list: Node[] }>();
  const walk = (list: Node[]) => { for (const node of list) { where.set(node.n, { node, list }); if (node.kids !== undefined) walk(node.kids); } };
  walk(top);
  const touched = new Set<number>();
  /* Mehrere Einfügungen hinter demselben Block: in der Reihenfolge des Dokuments. */
  const lastAfter = new Map<number, { node: Node; list: Node[] }>();
  let changed = 0, deleted = 0, added = 0;
  for (const e of edits) {
    if (e.op === 'after' && e.n === -1) {
      const fresh = nodesOfRaw(e.blocks);
      const anchor = lastAfter.get(-1);
      top.splice(anchor === undefined ? 0 : top.indexOf(anchor.node) + 1, 0, ...fresh);
      if (fresh.length > 0) lastAfter.set(-1, { node: fresh[fresh.length - 1]!, list: top });
      added += countNodes(fresh);
      continue;
    }
    const at = where.get(e.n);
    if (at === undefined) return { error: t('librarySource.change.noBlock', { key, n: e.n, count: stored.length }) };
    if ((e.op === 'set' || e.op === 'delete') && e.was !== undefined) {
      const have = wordsOf(at.node.block).toLowerCase();
      if (!have.includes(e.was.replace(/\s+/g, ' ').trim().toLowerCase())) return { error: t('librarySource.change.wasDiffers', { key, n: e.n, was: e.was.slice(0, 80), have: have.slice(0, 120) }) };
    }
    if (e.op === 'set' || e.op === 'delete') {
      if (touched.has(e.n) || at.node.gone === true) return { error: t('librarySource.change.twice', { key, n: e.n }) };
      touched.add(e.n);
    }
    if (e.op === 'delete') {
      at.node.gone = true;
      deleted += countNodes([at.node]);
      continue;
    }
    if (e.op === 'set') {
      const { blocks, ...rest } = e.block;
      const kids = at.node.kids;
      at.node.block = rest;
      if (Array.isArray(blocks)) { at.node.kids = nodesOfRaw(blocks); added += countNodes(at.node.kids); if (kids !== undefined) deleted += countNodes(kids); }
      else if (kids !== undefined && !isBoxType(rest.type)) {
        /* Eine Aussage wird ein gewöhnlicher Block: ihr Inhalt bleibt, gleich dahinter. */
        delete at.node.kids;
        at.list.splice(at.list.indexOf(at.node) + 1, 0, ...kids);
      } else if (kids === undefined && isBoxType(rest.type)) at.node.kids = [];
      changed += 1;
      continue;
    }
    const fresh = nodesOfRaw(e.blocks);
    added += countNodes(fresh);
    if (e.op === 'into') {
      if (at.node.kids === undefined) return { error: t('librarySource.change.notBox', { key, n: e.n }) };
      at.node.kids.push(...fresh);
      continue;
    }
    const anchor = lastAfter.get(e.n) ?? at;
    anchor.list.splice(anchor.list.indexOf(anchor.node) + 1, 0, ...fresh);
    if (fresh.length > 0) lastAfter.set(e.n, { node: fresh[fresh.length - 1]!, list: anchor.list });
  }
  return { blocks: rawOfTree(top), changed, deleted, added };
}

/** Ein Stück eines gespeicherten Teils (`first`–`last`, eingeschlossen); keine Aussage darf zerschnitten werden. */
function sliceOf(stored: readonly SourceBlock[], first: number, last: number, key: string): Node[] | { error: string } {
  if (first < 0 || last >= stored.length || first > last) return { error: t('librarySource.change.badRange', { key, first, last, count: stored.length }) };
  const head = new Map<string, number>();
  stored.forEach((b, i) => { if (b.type === 'statement' && b.id !== undefined) head.set(b.id, i); });
  const parentOf = new Map<number, number>();
  stored.forEach((b, i) => { if (b.in !== undefined && head.has(b.in)) parentOf.set(i, head.get(b.in)!); });
  const lastInside = new Map<number, number>();
  stored.forEach((_, i) => { for (let p = parentOf.get(i); p !== undefined; p = parentOf.get(p)) lastInside.set(p, Math.max(lastInside.get(p) ?? p, i)); });
  for (let i = first; i <= last; i += 1) {
    for (let p = parentOf.get(i); p !== undefined; p = parentOf.get(p)) if (p < first) return { error: t('librarySource.change.cutsBox', { key, n: p }) };
    if ((lastInside.get(i) ?? i) > last) return { error: t('librarySource.change.cutsBox', { key, n: i }) };
  }
  return treeOf(stored.slice(first, last + 1), first);
}

/** Ersetzen in allen Feldern mit Wörtern (nicht in `label`: das ist ein Name, auf den andere zeigen). */
function replaceIn(blocks: Record<string, unknown>[], find: string, by: string): number {
  let count = 0;
  const one = (s: unknown): unknown => {
    if (typeof s !== 'string' || !s.includes(find)) return s;
    count += s.split(find).length - 1;
    return s.split(find).join(by);
  };
  const walk = (list: Record<string, unknown>[]) => {
    for (const b of list) {
      for (const k of ['text', 'title', 'alt']) if (k in b) b[k] = one(b[k]);
      for (const k of ['items', 'columns']) if (Array.isArray(b[k])) b[k] = (b[k] as unknown[]).map(one);
      if (Array.isArray(b.rows)) b.rows = (b.rows as unknown[]).map((r) => (Array.isArray(r) ? r.map(one) : r));
      if (Array.isArray(b.blocks)) walk(b.blocks as Record<string, unknown>[]);
    }
  };
  walk(blocks);
  return count;
}

/* -- Der Plan ---------------------------------------------------------------------------------------- */

export interface PlannedWrite {
  readonly key: string;
  readonly id: string;
  readonly plan: SourcePlan;
  readonly replaces: boolean;
}

export interface TextChangePlan {
  readonly writes: readonly PlannedWrite[];
  /** Teile, die wegfallen (ein umbenannter behält seine Kennung und steht in `writes`). */
  readonly removes: readonly { readonly key: string; readonly id: string }[];
  /** Teile anderer Texte, die hierher umziehen (`take` mit `move`): dort weg. */
  readonly moves: readonly { readonly home: TextHome; readonly parts: readonly { readonly key: string; readonly id: string }[] }[];
  /** Das Verzeichnis danach (`null`: nichts zu schreiben); `emptied`: kein Teil bleibt. */
  readonly manifest: Record<string, unknown> | null;
  readonly emptied: boolean;
  readonly lines: readonly string[];
  readonly warnings: readonly string[];
  /** Wie viele Wzory noch nicht gesetzt werden konnten (KaTeX lädt noch). */
  readonly unchecked: number;
}

const OVERLAP_SAYS: Readonly<Record<OverlapFinding['reason'], string>> = {
  sameContent: 'librarySource.preview.overlapSameContent',
  samePlaces: 'librarySource.preview.overlapSamePlaces',
  places: 'librarySource.preview.overlapPlaces',
  pages: 'librarySource.preview.overlapPages'
};

/** Eine Zeile der Vorschau für einen geplanten Teil (Blöcke, Wörter, Stellen, Seiten, Przypisy, Wzory, Aussagen). */
export function planLine(plan: SourcePlan): string {
  const s = plan.summary;
  const items: string[] = [t('librarySource.preview.blocks', { count: s.blocks }), t('librarySource.preview.words', { count: s.words })];
  if (s.first !== undefined) items.push(s.last !== s.first ? t('librarySource.preview.placesRange', { first: s.first, last: s.last ?? '' }) : t('librarySource.preview.places', { first: s.first }));
  if (s.pages !== undefined) items.push(pageRangeLabel(s.pages));
  if (s.notes > 0) items.push(t('librarySource.preview.notes', { count: s.notes }));
  if (s.formulas !== undefined) {
    const f = t('librarySource.preview.formulas', { count: s.formulas });
    items.push(!s.checked ? f : s.texErrors === 0 ? t('librarySource.preview.formulasOk', { formulas: f }) : t('librarySource.preview.formulasBad', { formulas: f, errors: s.texErrors }));
  }
  if (s.statements !== 0) items.push(t('librarySource.preview.frames', { count: s.statements }));
  return t(plan.replaces ? 'librarySource.preview.replaces' : 'librarySource.preview.adds', { label: plan.portion.label, key: plan.portion.key, items: items.join(', ') });
}

const MAX_ERRORS = 12;

/**
 * DER PLAN: was ein Dokument an einem gespeicherten Text täte. `{ error }`: nichts davon darf gespeichert werden (alle Fehler,
 * höchstens `MAX_ERRORS`, je Zeile). Die Teile, die gebraucht werden (`partsNeeded`), müssen geladen sein — fehlt einer,
 * ist das ein Fehler, kein stilles Weglassen.
 */
export function planTextChanges(raw: unknown, ctx: ChangeContext): TextChangePlan | { error: string } {
  const doc = readDoc(raw);
  if ('error' in doc) return doc;
  const { here } = ctx;
  const work = here.work;
  const before = here.manifest;
  let counter = 0;
  const newId = ctx.newId ?? (() => { counter += 1; return `new-${counter}`; });
  const errors: string[] = [];
  const warnings: string[] = [];
  const lines: string[] = [];
  const many = doc.items.length > 1;
  const manifestPart = (key: string) => before?.parts.find((p) => p.key === key);
  const loaded = (key: string): StoredPart | undefined => (manifestPart(key) === undefined ? undefined : here.part(key));
  const need = (key: string, at: string): StoredPart | undefined => {
    const m = manifestPart(key);
    if (m === undefined) { errors.push(`${at}${t('librarySource.change.noPart', { key, list: (before?.parts ?? []).map((p) => p.key).join(', ') || '—' })}`); return undefined; }
    const p = here.part(key);
    if (p === undefined) errors.push(`${at}${t('librarySource.change.notLoaded', { key })}`);
    return p;
  };
  const checkRev = (p: StoredPart, rev: string | undefined, at: string) => {
    if (rev !== undefined && partRev(p) !== rev) errors.push(`${at}${t('librarySource.change.partChanged', { key: p.key, rev, now: partRev(p) })}`);
  };

  /* 1. Der ganze Text: sein Stand und das Ersetzen. */
  if (doc.base !== undefined) {
    const all = (before?.parts ?? []).map((m) => here.part(m.key));
    if (all.some((p) => p === undefined)) errors.push(t('librarySource.change.notLoaded', { key: '*' }));
    else {
      const now = textRev((all as StoredPart[]).map((p) => ({ key: p.key, rev: partRev(p) })));
      if (now !== doc.base) errors.push(t('librarySource.change.textChanged', { base: doc.base, now }));
    }
  }
  if (doc.replace.length > 0 && doc.base === undefined) errors.push(t('librarySource.change.replaceNeedsBase'));

  /* 2. Was wegfällt, was umbenannt wird. */
  const gone = new Set<string>();
  const renamed = new Map<string, string>();
  for (const item of doc.items) {
    if (item.remove) {
      const p = need(item.key, item.at);
      if (p === undefined) continue;
      if (item.rev === undefined) errors.push(`${item.at}${t('librarySource.change.needsRev', { key: item.key })}`);
      checkRev(p, item.rev, item.at);
      gone.add(item.key);
    }
    if (item.oldKey !== undefined && item.oldKey !== item.key) {
      if (need(item.oldKey, item.at) === undefined) continue;
      renamed.set(item.oldKey, item.key);
      gone.add(item.oldKey);
    }
  }
  for (const item of doc.items) {
    if (item.remove || item.oldKey === undefined || item.oldKey === item.key) continue;
    if (manifestPart(item.key) !== undefined && !gone.has(item.key)) errors.push(`${item.at}${t('librarySource.change.keyTaken', { key: item.key })}`);
  }

  /* 3. Der neue Inhalt jedes Teils — gerechnet gegen den Stand vor dem Import. */
  interface Draft { item: Item; key: string; label?: string; order?: number; id?: string; base?: StoredPart; blocks: Record<string, unknown>[]; fromStore: boolean; what: string[] }
  const drafts: Draft[] = [];
  const moves = new Map<TextHome, { key: string; id: string }[]>();
  const written = new Set<string>();
  for (const item of doc.items) {
    if (item.remove) continue;
    if (written.has(item.key)) {
      /* Wie bisher: derselbe Teil zweimal ganz in einer Datei — der spätere gilt. Bei Korrekturen ist das mehrdeutig. */
      const earlier = drafts.findIndex((d) => d.key === item.key);
      if (item.blocks === undefined || earlier < 0 || drafts[earlier]!.item.blocks === undefined) { errors.push(`${item.at}${t('librarySource.change.keyTwice', { key: item.key })}`); continue; }
      drafts.splice(earlier, 1);
    }
    written.add(item.key);
    const baseKey = item.oldKey ?? item.key;
    const m = manifestPart(baseKey);
    const sp = m === undefined ? undefined : loaded(baseKey);
    if (m !== undefined && sp === undefined && (item.edits !== undefined || item.rev !== undefined || item.blocks === undefined)) { need(baseKey, item.at); continue; }
    if (sp !== undefined) checkRev(sp, item.rev, item.at);
    else if (item.rev !== undefined) { need(baseKey, item.at); continue; }
    const what: string[] = [];
    let blocks: Record<string, unknown>[];
    let fromStore = true;
    if (item.blocks !== undefined) {
      blocks = item.blocks.filter(isObject).map((b) => ({ ...b }));
      if (blocks.length !== item.blocks.length) { errors.push(`${item.at}${t('librarySource.import.blocks')}`); continue; }
      fromStore = false;
    } else if (item.edits !== undefined) {
      if (sp === undefined) { errors.push(`${item.at}${t('librarySource.change.noPart', { key: baseKey, list: (before?.parts ?? []).map((p) => p.key).join(', ') || '—' })}`); continue; }
      if (item.rev === undefined) { errors.push(`${item.at}${t('librarySource.change.needsRev', { key: baseKey })}`); continue; }
      const done = applyEdits(sp.blocks, item.edits, baseKey);
      if ('error' in done) { errors.push(`${item.at}${done.error}`); continue; }
      blocks = done.blocks;
      what.push(t('librarySource.change.edited', { changed: done.changed, deleted: done.deleted, added: done.added }));
    } else if (item.take !== undefined) {
      blocks = [];
      const said: string[] = [];
      let bad = false;
      for (const x of item.take) {
        const home = x.work === undefined ? here : ctx.other?.(x.work);
        if (home === undefined) { errors.push(`${item.at}${t('librarySource.change.otherUnknown', { work: x.work ?? '' })}`); bad = true; continue; }
        const own = home === here;
        const pm = home.manifest?.parts.find((p) => p.key === x.key);
        const p = pm === undefined ? undefined : home.part(x.key);
        if (pm === undefined) { errors.push(`${item.at}${t('librarySource.change.noPart', { key: x.key, list: (home.manifest?.parts ?? []).map((q) => q.key).join(', ') || '—' })}`); bad = true; continue; }
        if (p === undefined) { errors.push(`${item.at}${t('librarySource.change.notLoaded', { key: x.key })}`); bad = true; continue; }
        if (x.rev !== undefined && partRev(p) !== x.rev) { errors.push(`${item.at}${t('librarySource.change.partChanged', { key: x.key, rev: x.rev, now: partRev(p) })}`); bad = true; continue; }
        const first = x.first ?? 0;
        const last = x.last ?? p.blocks.length - 1;
        const nodes = sliceOf(p.blocks, first, last, x.key);
        if ('error' in nodes) { errors.push(`${item.at}${nodes.error}`); bad = true; continue; }
        blocks.push(...rawOfTree(nodes));
        const range = x.first === undefined && x.last === undefined ? '' : ` ${first}–${last}`;
        said.push(own ? `[${x.key}]${range}` : t('librarySource.change.fromWork', { title: workTitle(home.work.data), key: x.key, range }));
        if (x.move) {
          if (own) { errors.push(`${item.at}${t('librarySource.change.moveOwn', { key: x.key })}`); bad = true; continue; }
          if (x.first !== undefined || x.last !== undefined) { errors.push(`${item.at}${t('librarySource.change.moveWhole', { key: x.key })}`); bad = true; continue; }
          if (home.writable !== true) { errors.push(`${item.at}${t('librarySource.change.moveReadOnly', { title: workTitle(home.work.data) })}`); bad = true; continue; }
          moves.set(home, [...(moves.get(home) ?? []), { key: x.key, id: pm.id }]);
        }
      }
      if (bad) continue;
      what.push(t('librarySource.change.taken', { list: said.join(' + ') }));
    } else {
      if (sp === undefined) { errors.push(`${item.at}${t('librarySource.import.blocks')}`); continue; }
      blocks = nestBlocks(sp.blocks);
    }
    if (item.oldKey !== undefined && item.oldKey !== item.key) what.push(t('librarySource.change.renamed', { from: item.oldKey, key: item.key }));
    drafts.push({
      item, key: item.key,
      ...(item.label ?? sp?.label) === undefined ? {} : { label: item.label ?? sp!.label },
      ...(item.order ?? sp?.order) === undefined ? {} : { order: item.order ?? sp!.order },
      ...(m === undefined ? {} : { id: m.id }),
      ...(sp === undefined ? {} : { base: sp }),
      blocks, fromStore, what
    });
  }

  /* 4. Ersetzen im ganzen Text: in jedem Teil, dessen Inhalt aus dem Speicher kommt — auch in den sonst unberührten. */
  if (doc.replace.length > 0) {
    for (const m of before?.parts ?? []) {
      if (gone.has(m.key) || written.has(m.key)) continue;
      const sp = here.part(m.key);
      if (sp === undefined) continue;
      drafts.push({ item: { at: '', key: m.key, remove: false }, key: m.key, label: sp.label, order: sp.order, id: m.id, base: sp, blocks: nestBlocks(sp.blocks), fromStore: true, what: [] });
    }
    for (const r of doc.replace) {
      let total = 0;
      let parts = 0;
      for (const d of drafts) {
        if (!d.fromStore || (r.parts !== undefined && !r.parts.includes(d.key))) continue;
        const n = replaceIn(d.blocks, r.find, r.with);
        if (n > 0) { total += n; parts += 1; d.what.push(t('librarySource.change.replacedHere', { n, find: r.find })); }
      }
      if (r.count !== undefined && r.count !== total) errors.push(t('librarySource.change.replaceCount', { find: r.find, count: r.count, found: total }));
      lines.push(t('librarySource.change.replaced', { find: r.find, with: r.with, count: total, parts }));
    }
  }
  if (errors.length > 0) return { error: errors.slice(0, MAX_ERRORS).join('\n') + (errors.length > MAX_ERRORS ? `\n${t('librarySource.change.moreErrors', { count: errors.length - MAX_ERRORS })}` : '') };

  /* 5. Jeder neue Inhalt durch den gewöhnlichen Plan eines Teils — gegen das Verzeichnis ohne das, was wegfällt. */
  for (const key of gone) if (!renamed.has(key)) { const m = manifestPart(key)!; lines.push(t('librarySource.change.removed', { label: m.label, key, blocks: m.blocks })); }
  let running: TextManifest | undefined = before === undefined ? undefined : { ...before, parts: before.parts.filter((p) => !gone.has(p.key) || renamed.has(p.key)) };
  const writes: PlannedWrite[] = [];
  const planned = new Map<string, readonly SourceBlock[]>();
  let unchecked = 0;
  for (const d of drafts) {
    if (d.item.at === '' && d.what.length === 0) continue;
    const prefix = many && d.item.at !== '' ? d.item.at : '';
    const one = {
      format: doc.root.format, version: doc.root.version, work: doc.root.work,
      ...(doc.root.scheme === undefined ? {} : { scheme: doc.root.scheme }),
      ...(doc.root.edition === undefined ? {} : { edition: doc.root.edition }),
      portion: { key: d.key, ...(d.label === undefined ? {} : { label: d.label }), ...(d.order === undefined ? {} : { order: d.order }) },
      blocks: d.blocks
    };
    /* Ein umbenannter Teil steht unter seinem alten Schlüssel noch im Verzeichnis — er ist nicht „ein anderer Teil". */
    const against = running === undefined || d.id === undefined ? running : { ...running, parts: running.parts.filter((p) => p.id !== d.id || p.key === d.key) };
    const plan = planSourceImport(one, { work, ...(against === undefined ? {} : { manifest: against }), ...(ctx.tex === undefined ? {} : { tex: ctx.tex }) });
    if ('error' in plan) {
      /* Wie bisher: ein Teil unter vielen, der nicht geht, ist eine Warnung — ausser er ändert Gespeichertes. */
      if (!many || d.base !== undefined) return { error: `${prefix}${plan.error}` };
      warnings.push(`${prefix}${plan.error}`);
      continue;
    }
    if (d.base !== undefined && d.base.key === d.key && samePart(d.base, plan)) { lines.push(t('librarySource.write.unchanged', { label: plan.portion.label })); continue; }
    const id = d.id ?? newId();
    lines.push(planLine(plan));
    for (const w of d.what) lines.push(`  ${w}`);
    if (plan.setScheme !== undefined) lines.push(`${prefix}${t('librarySource.preview.setScheme', { label: schemeOf(plan.setScheme).label, scheme: plan.setScheme })}`);
    for (const f of overlapFindings(against, plan, (k) => planned.get(k))) warnings.push(`${prefix}${t(OVERLAP_SAYS[f.reason], { key: plan.portion.key, label: plan.portion.label, otherKey: f.key, other: f.label, shared: f.shared })}`);
    warnings.push(...plan.warnings.map((w) => `${prefix}${w}`));
    if (plan.summary.formulas !== undefined && !plan.summary.checked) unchecked += plan.summary.formulas;
    planned.set(plan.portion.key, plan.blocks);
    running = readManifest(nextManifest(running, work.id, plan, id));
    writes.push({ key: plan.portion.key, id, plan, replaces: d.id !== undefined });
  }
  for (const [home, parts] of moves) lines.push(t('librarySource.change.moved', { title: workTitle(home.work.data), list: parts.map((p) => `[${p.key}]`).join(', ') }));
  const removes = [...gone].filter((k) => !renamed.has(k)).map((key) => ({ key, id: manifestPart(key)!.id }));
  const changed = writes.length > 0 || removes.length > 0;
  const emptied = changed && (running?.parts.length ?? 0) === 0;
  if (emptied) lines.push(t('librarySource.change.emptied'));
  const manifest = !changed || running === undefined ? null : manifestData(running, work.id);
  return { writes, removes, moves: [...moves].map(([home, parts]) => ({ home, parts })), manifest, emptied, lines, warnings, unchecked };
}

/** Ein gelesenes Verzeichnis wieder als Daten (wie `nextManifest` es schreibt). */
function manifestData(m: TextManifest, work: string): Record<string, unknown> {
  return { work, scheme: m.scheme, ...(Object.keys(m.edition).length === 0 ? {} : { edition: m.edition }), parts: m.parts, ...(m.ai === false ? { ai: false } : {}) };
}

/** Ein Verzeichnis ohne einige Teile (für die Texte, aus denen Teile umziehen). */
export function manifestWithout(m: TextManifest, keys: ReadonlySet<string>, work: string): Record<string, unknown> {
  return manifestData({ ...m, parts: m.parts.filter((p) => !keys.has(p.key)) }, work);
}

/* -- Hinaus: der gespeicherte Text als Dokument, das man korrigieren kann ------------------------------------- */

/**
 * Der Text als Dokument zum Ändern: je Teil `rev`, am Dokument `base` — ein Import davon mit Korrekturen wird abgewiesen, wenn
 * der Text inzwischen ein anderer ist. `indexed`: die Blöcke flach mit `n` (für `edits` und `take`), sonst verschachtelt.
 */
export function exportForChanges(work: LibEntry, manifest: TextManifest, parts: readonly StoredPart[], indexed = false): Record<string, unknown> {
  const byKey = new Map(parts.map((p) => [p.key, p]));
  const ordered = manifest.parts.map((m) => byKey.get(m.key)).filter((p): p is StoredPart => p !== undefined);
  return {
    format: 'recreatio/source-text',
    version: 1,
    work: work.key !== undefined ? `@${work.key}` : work.id,
    scheme: manifest.scheme,
    ...(Object.keys(manifest.edition).length === 0 ? {} : { edition: manifest.edition }),
    ...(ordered.length === manifest.parts.length ? { base: textRev(ordered.map((p) => ({ key: p.key, rev: partRev(p) }))) } : {}),
    portions: ordered.map((p) => ({
      portion: { key: p.key, label: p.label, order: p.order },
      rev: partRev(p),
      blocks: indexed ? p.blocks.map((b, n) => ({ n, ...b })) : nestBlocks(p.blocks)
    }))
  };
}
