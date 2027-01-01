/**
 * EIN KAZANIE VERÖFFENTLICHEN (2026-12-20) — eine öffentliche FASSUNG, gebaut und gespeichert im Skryptorium eines öffentlichen
 * Bereichs (Art `publication`). Das Original bleibt, wo es ist, und wird weiter privat bearbeitet.
 *
 * <b>Warum nicht umziehen</b> (so geht es bei gewöhnlichen Texten): eine Struktur kann nicht in zwei Skryptoria liegen — „ein
 * Kazanie jetzt, der Rest später" ginge nicht; Text, Knoten und Projekt tragen Privates (Pläne, Gespräche, Entscheidungen), und
 * ein öffentlicher Bereich gibt jeden Eintrag ganz heraus; die Angabe einer privaten Quelle muss mit, ihr Wortlaut nie. Wer
 * liest, entscheidet weiter allein der Bereich — hier steht nur, WAS dort liegt.
 *
 * <code>
 *   Kazanie     Text und Wygłoszenia, nur erlaubte Felder, nur Geprüftes; Tags fertig (mit denen der Struktur); die Angaben
 *               der zitierten Quellen (`cites`) — ohne Wortlaut
 *   Struktur    das Projekt und die Knoten, die zu einem öffentlichen Kazanie führen, mit dem Gemeinsamen einmal
 *   sig         die Fassung in einem Wort: gleich — „öffentlich", anders — „geändert seit der Veröffentlichung"
 * </code>
 */

import { ids, isSource, itemsOf, markupsOf, PUBLICATION_KIND, refTarget, storedMarkup, str, tagsOf, WITHHELD, type EntryData, type LibEntry } from '../../library/libraryKinds';
import { markupRefs } from '../../library/libraryMarkup';
import { mediaOf } from '../../library/music';
import { copyKind } from '../../library/cite/copy';
import type { WorkModel, WorkNode } from '../work/workModel';
import { ITEM_LISTS, uncheckedCount, uncheckedOf } from './proposals';
import { hasRecording, isSermon, placesOf, seqOf, sermonOf, structuresOf, type DayOf, type Sermon, type SermonLook } from './sermonModel';
import { BLOCK_USE, flatPlan, isBlock } from './blocks';
import { mayPublish } from './textFacts';

type MediaRef = NonNullable<ReturnType<typeof mediaOf>>;
interface Piece { readonly id: string; readonly kind: string; readonly data: EntryData }

/**
 * Was ein Kazanie öffentlich ist. 2026-12-23 — any text of the archive (article, devotion, booklet day …), never a `quoted` one;
 * `blocks`: the building blocks its plan takes, as far as the plan shows them (title and points — not the block's own body, notes or
 * links), so the public plan and board open them exactly as the author's do. A block is never published on its own.
 */
export interface SermonContent { readonly v: 1; readonly text: Piece; readonly deliveries: readonly Piece[]; readonly cites: readonly Piece[]; readonly blocks?: readonly Piece[] }
/** Was eine Struktur öffentlich ist. */
export interface StructureContent { readonly v: 1; readonly project: Piece; readonly nodes: readonly Piece[]; readonly cites: readonly Piece[] }

/** DIE LISTE DES ERLAUBTEN, je Art — was hier nicht steht, verlässt das private Skryptorium nie. */
export const PUBLIC_FIELDS: Readonly<Record<string, readonly string[]>> = {
  text: ['title', 'subtitle', 'date', 'occasion', 'place', 'readings', 'summary', 'plan', 'body', 'further', 'audio', 'video', 'kinds', 'audience', 'topics', 'about', 'litDay', 'litCycle', 'konspekt', 'materials', 'parallels',
    /* 2026-12-23 — the board (without the notes: only those marked public go, below), whose text and in which language, the picture. */
    'use', 'board', 'boards', 'issues', 'improve', 'origin', 'source', 'fiction', 'fictionNote', 'lang', 'picture'],
  delivery: ['texts', 'date', 'occasion', 'place', 'audience', 'readings', 'audio', 'video', 'duration', 'summary', 'transcript', 'recordings', 'corrections', 'lang', 'coverage', 'added',
    /* 2026-12-26 — the muted and left-out places of a recording: a reader's gap is named, never silent. */
    'gaps', 'passages'],
  node: ['project', 'parent', 'order', 'title', 'text', 'split', 'variant', 'tags', 'intro', 'konspekt', 'readings', 'terms', 'materials', 'picture',
    /* 2026-12-25 — its topics (words); `about` names knowledge entries by id and stays behind (order „Circles", package 4). */
    'topics'],
  project: ['projectType', 'title', 'subtitle', 'levels', 'dimensions', 'kinds', 'topics', 'intro', 'konspekt', 'readings', 'terms', 'materials', 'picture', 'strands', 'lang']
};

/* Ein Punkt einer Liste reist mit diesen Unterfeldern — die Marke „vorgeschlagen" und Notizen des Vorbereitens nie. */
const PLAN_FIELDS = ['id', 'text', 'depth', 'kind',
  /* 2026-12-23 — the short label of the board, and a building block taken here with what this sermon leaves out and reorders. */
  'short', 'include', 'skip', 'order'];

const pick = (data: EntryData, keys: readonly string[]): EntryData => Object.fromEntries(keys.flatMap((k) => (data[k] === undefined || data[k] === '' ? [] : [[k, data[k]]])));

/** Eine Datei mit der Bibliothek, in der sie liegt — sonst wüsste die Fassung nicht, woraus sie kopiert wird. */
const withHome = (item: Record<string, unknown>, library: string | undefined, ...more: readonly string[]): Record<string, unknown> => {
  const out: Record<string, unknown> = { ...item };
  for (const key of ['file', ...more]) { const file = mediaOf(item[key]); if (file !== null) out[key] = { ...file, library: file.library ?? library }; }
  return out;
};
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * EIN EINTRAG, WIE ER HINAUS DARF: erlaubte Felder; was die KI geändert und niemand geprüft hat, fehlt — oder bleibt, wie es
 * schon öffentlich ist ('previous'), damit eine Änderung nichts Öffentliches still entfernt.
 */
export function cleanEntry(entry: LibEntry & { readonly libraryId?: string }, look: SermonLook, previous?: EntryData): LibEntry {
  const allowed = PUBLIC_FIELDS[entry.kind];
  if (allowed === undefined) return entry;
  const open = new Set(uncheckedOf(entry.kind, entry.data).fields);
  const data: EntryData = pick(storedMarkup(entry.kind, entry.data, look), allowed);
  for (const field of open) { if (previous?.[field] === undefined) delete data[field]; else data[field] = previous[field]; }
  for (const list of ITEM_LISTS[entry.kind] ?? []) {
    const before = itemsOf(previous ?? {}, list);
    const out = itemsOf(data, list).flatMap((item) => {
      if (str(item, 'proposed') !== 'yes') { const { proposed: _p, ...rest } = item; return [withHome(rest, entry.libraryId)]; }
      const was = before.find((b) => b.id === item.id);
      /* 2026-12-27 — new words over accepted ones: the accepted ones are shown. */
      const accepted = item.before;
      return was !== undefined ? [was] : typeof accepted === 'object' && accepted !== null ? [accepted as Record<string, unknown>] : [];
    });
    /* 2026-12-23 — notes to improve are working notes: only those the author made public travel. */
    const shown = list === 'improve' ? out.filter((n) => str(n, 'public') === 'yes') : out;
    if (shown.length === 0) delete data[list]; else data[list] = shown;
  }
  if (entry.kind === 'text' && data.plan !== undefined) data.plan = itemsOf(data, 'plan').map((p) => pick(p, PLAN_FIELDS));
  if (entry.kind === 'delivery' && data.recordings !== undefined) data.recordings = itemsOf(data, 'recordings').map((r) => withHome(r, entry.libraryId, 'vtt'));
  /* 2026-12-23 — the picture of a text, day or structure travels with its file (copied like a recording). */
  if (isObject(data.picture)) data.picture = withHome(data.picture, entry.libraryId);
  return { id: entry.id, kind: entry.kind, data };
}

/** Das Skryptorium, wie es öffentlich wäre: jeder Eintrag gereinigt — darüber rechnet alles Weitere (Tags, Stellen, Gemeinsames). */
export function publicLook(look: SermonLook, previousOf: (id: string) => EntryData | undefined = () => undefined): SermonLook {
  const made = new Map<string, LibEntry>();
  const clean = (e: LibEntry): LibEntry => {
    if (PUBLIC_FIELDS[e.kind] === undefined) return e;
    let found = made.get(e.id);
    if (found === undefined) { found = cleanEntry(e, look, previousOf(e.id)); made.set(e.id, found); }
    return found;
  };
  let all: LibEntry[] | null = null;
  return {
    get: (id) => { const e = look.get(id); return e === undefined ? undefined : clean(e); },
    byKey: (key) => { const e = look.byKey(key); return e === undefined ? undefined : clean(e); },
    all: () => (all ??= look.all().filter((e) => e.kind !== PUBLICATION_KIND).map(clean)),
    backlinks: (id) => (look.backlinks?.(id) ?? []).map(clean),
    ...(look.title === undefined ? {} : { title: (e: LibEntry) => look.title!(e) })
  };
}

/* -- Die Angaben der Quellen ------------------------------------------------------------------------------ */

/** Was eine bibliografische Angabe braucht ('libraryCite.ts') — und nichts darüber hinaus. */
const WORK_REF = ['workType', 'title', 'subtitle', 'authors', 'composers', 'lyricists', 'arrangers', 'editors', 'translators', 'performers', 'piece', 'album', 'track', 'container', 'volume', 'issue', 'edition', 'catalogue', 'publisher', 'place', 'year', 'pages', 'siglum'];
const PERSON_REF = ['personType', 'name', 'givenNames', 'surname'];

/**
 * DIE ANGABEN ALLER ZITIERTEN QUELLEN (Entscheidung des Autors: die Angabe ist öffentlich, die Quelle nicht unbedingt). Ein Zitat
 * nennt Werk und Stelle — sein Wortlaut geht nie mit: steht die Quelle in einem öffentlichen Bereich, liest ihn der Besucher dort.
 */
export function citesOf(entries: readonly LibEntry[], look: SermonLook): Piece[] {
  const out = new Map<string, Piece>();
  const add = (entry: LibEntry | undefined): void => {
    if (entry === undefined || !isSource(entry) || out.has(entry.id)) return;
    /* the kind of copy may be said at a text nobody else reads; the footnote needs it */
    const copy = entry.kind === 'work' ? copyKind(entry, look) : undefined;
    const keys = entry.kind === 'person' ? PERSON_REF : entry.kind === 'quote' ? ['work', 'locator', 'ownTranslation', 'after', 'afterLocator'] : [...WORK_REF, ...(str(entry.data, 'workType') === 'web' || copy === 'web' ? ['url', 'accessed'] : [])];
    const data = { ...pick(entry.data, keys), ...(copy === undefined ? {} : { copy }), [WITHHELD]: 'yes' };
    out.set(entry.id, { id: entry.id, kind: entry.kind, data });
    for (const key of ['work', 'after', 'authors', 'composers', 'lyricists', 'arrangers', 'editors', 'translators', 'performers', 'piece', 'album', 'container']) for (const id of ids(data, key)) add(look.get(id));
  };
  for (const entry of entries) {
    for (const text of markupsOf(entry)) for (const ref of markupRefs(text)) add(refTarget(look, ref.key));
    for (const item of itemsOf(entry.data, 'materials')) for (const id of ids(item, 'ref')) add(look.get(id));
  }
  return [...out.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/* -- Die Fassung bauen --------------------------------------------------------------------------------------- */

/** Wie ein Wissenseintrag heisst — als Thema eines Kazanie ist sein Name öffentlich, er selbst nicht. */
export type NameOf = (id: string) => string | null;

const piece = (e: LibEntry, data: EntryData = e.data): Piece => ({ id: e.id, kind: e.kind, data });

/** Ein Kazanie, fertig zum Lesen ohne Skryptorium daneben. 'open' = 'publicLook' des privaten. */
export function sermonContent(textId: string, open: SermonLook, dayOf: DayOf, nameOf: NameOf): SermonContent | null {
  const text = open.get(textId);
  /* 2026-12-23 — someone else's text kept for reference is never published; a building block only inside a sermon. */
  if (text === undefined || text.kind !== 'text' || !mayPublish(text.data) || isBlock(text)) return null;
  const s = sermonOf(text, open, dayOf);
  const { about: _about, ...rest } = text.data;
  const topics = tagsOf({ v: [...s.topics, ...ids(text.data, 'about').map((id) => nameOf(id) ?? '')] }, 'v');
  const data: EntryData = pick({ ...rest, kinds: s.kinds, audience: s.audience, topics, litDay: s.litDay, litCycle: s.litCycle, litTitle: s.litTitle }, [...PUBLIC_FIELDS.text!, 'litTitle']);
  for (const key of ['kinds', 'audience', 'topics']) if ((data[key] as readonly string[]).length === 0) delete data[key];
  const blocks = blocksAlong(text, open);
  if (data.plan !== undefined) data.plan = itemsOf(data, 'plan').map((p) => closedInclude(p, blocks, open));
  const deliveries = s.deliveries.map((d) => piece(d, { ...d.data, texts: [text.id] }));
  return { v: 1, text: piece(text, data), deliveries, cites: citesOf([text, ...s.deliveries, ...blocks], open), ...(blocks.length === 0 ? {} : { blocks: blocks.map((b) => blockPiece(b, blocks, open)) }) };
}

/* -- 2026-12-23: building blocks along ------------------------------------------------------------------------------------- */

/** The blocks a text's plan takes (also blocks inside blocks), each once, that may be shown (not `quoted`). */
function blocksAlong(text: LibEntry, open: SermonLook): LibEntry[] {
  const out = new Map<string, LibEntry>();
  for (const p of flatPlan(text, open, { keepSkipped: false })) {
    /* only through blocks that go along: a block inside someone else's block stays home with it */
    if (p.include === null || out.has(p.include) || (p.block !== null && !out.has(p.block.id))) continue;
    const block = open.get(p.include);
    if (block !== undefined && mayPublish(block.data)) out.set(block.id, block);
  }
  return [...out.values()];
}

/** What of a block goes along: its title, language and the points of its plan — an include of a block that stays home closed, as in the text. */
function blockPiece(block: LibEntry, along: readonly LibEntry[], open: SermonLook): Piece {
  const data = pick({ ...pick(block.data, ['title', 'lang', 'plan']), use: BLOCK_USE }, ['title', 'lang', 'plan', 'use']);
  if (data.plan !== undefined) data.plan = itemsOf(data, 'plan').map((p) => closedInclude(p, along, open));
  return piece(block, data);
}

/** An include of a block that does not go along (someone else's text) stays a point with the block's title, without the include. */
function closedInclude(point: Record<string, unknown>, along: readonly LibEntry[], open: SermonLook): Record<string, unknown> {
  const target = str(point, 'include');
  if (target === '' || along.some((b) => b.id === target)) return point;
  const { include: _i, skip: _s, order: _o, ...rest } = point;
  return str(rest, 'text').trim() === '' ? { ...rest, text: str(open.get(target)?.data ?? {}, 'title') } : rest;
}

/** Die Struktur, so weit sie öffentlich ist: die Wege zu ihren veröffentlichten Kazania, jeder Knoten mit seiner Zahl im Ganzen. */
export function structureContent(model: WorkModel, open: SermonLook, published: (textId: string) => boolean): StructureContent | null {
  const keep = new Set<string>();
  const walk = (node: WorkNode): boolean => {
    const below = node.children.map(walk).some(Boolean);
    const here = below || (node.text !== null && published(node.text));
    if (here) keep.add(node.id);
    return here;
  };
  model.roots.forEach(walk);
  if (keep.size === 0) return null;
  const project = open.get(model.project.id) ?? model.project;
  const nodes: Piece[] = [];
  const entries: LibEntry[] = [project];
  for (const node of model.nodes.values()) {
    if (!keep.has(node.id)) continue;
    const entry = open.get(node.id);
    const seq = seqOf(model, node, open);
    const { text: _text, ...data } = entry?.data ?? { project: model.project.id, ...(node.parent === null ? {} : { parent: node.parent }), order: node.order, title: node.title };
    nodes.push({ id: node.id, kind: 'node', data: { ...data, ...(node.text !== null && published(node.text) ? { text: node.text } : {}), ...(seq === null ? {} : { seq }) } });
    if (entry !== undefined) entries.push(entry);
  }
  const { outline: _outline, ...data } = project.data;
  return { v: 1, project: piece(project, data), nodes, cites: citesOf(entries, open) };
}

/** Jede Datei einer Fassung (mit der Bibliothek, in der das Original liegt). */
export function filesIn(content: SermonContent | StructureContent): MediaRef[] {
  const pieces = 'text' in content ? [content.text, ...content.deliveries] : [content.project, ...content.nodes];
  const out = new Map<string, MediaRef>();
  const add = (value: unknown) => { const f = mediaOf(value); if (f !== null) out.set(f.file, f); };
  for (const p of pieces) {
    for (const list of ['materials', 'recordings']) for (const item of itemsOf(p.data, list)) { add(item.file); add(item.vtt); }
    /* 2026-12-23 — the picture of the text, the day or the structure, and the timed transcript beside a recording. */
    if (isObject(p.data.picture)) add(p.data.picture.file);
  }
  return [...out.values()];
}

/** Ein Objekt als Text mit geordneten Schlüsseln, und daraus ein kurzes Wort — nur zum Vergleichen, kein Schutz. */
const ordered = (v: unknown): unknown => (Array.isArray(v) ? v.map(ordered) : typeof v === 'object' && v !== null ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, x]) => [k, ordered(x)])) : v);
export function sigOf(content: unknown): string {
  const text = JSON.stringify(ordered(content));
  let a = 0xdeadbeef;
  let b = 0x41c6ce57;
  for (let i = 0; i < text.length; i += 1) { const c = text.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/* -- Was liegt öffentlich ---------------------------------------------------------------------------------------- */

export interface Publication {
  readonly entry: LibEntry;
  readonly libraryId: string;
  readonly of: 'text' | 'project';
  readonly source: string;
  readonly at: string;
  readonly sig: string;
  readonly files: readonly { readonly from: string; readonly file: MediaRef }[];
  readonly content: SermonContent | StructureContent;
}

export function readPublication(entry: LibEntry, libraryId: string): Publication | null {
  if (entry.kind !== PUBLICATION_KIND) return null;
  const d = entry.data;
  const content = d.content as SermonContent | StructureContent | undefined;
  const of = str(d, 'of') === 'project' ? 'project' : 'text';
  if (typeof content !== 'object' || content === null || (of === 'text' ? !('text' in content) : !('project' in content))) return null;
  return {
    entry, libraryId, of, source: str(d, 'source'), at: str(d, 'publishedAt'), sig: str(d, 'sig'), content,
    files: itemsOf(d, 'files').flatMap((f) => { const file = mediaOf(f.file); return file === null ? [] : [{ from: str(f, 'from'), file }]; })
  };
}

/** Alle Veröffentlichungen dieser Behälter, beim Original. Zwei vom selben (zwei Geräte zugleich): die neuere gilt. */
export function publicationsIn(stores: readonly { readonly libraryId: string; all(): readonly LibEntry[] }[]): Map<string, Publication> {
  const out = new Map<string, Publication>();
  for (const store of stores) {
    for (const entry of store.all()) {
      const p = readPublication(entry, store.libraryId);
      if (p !== null && (out.get(p.source)?.at ?? '') <= p.at) out.set(p.source, p);
    }
  }
  return out;
}

/** Was schon öffentlich ist, je Originaleintrag — für Ungeprüftes, das bis zur Prüfung so bleibt. */
export function previousFrom(publications: ReadonlyMap<string, Publication>): (id: string) => EntryData | undefined {
  const byId = new Map<string, EntryData>();
  for (const p of publications.values()) for (const x of 'text' in p.content ? [p.content.text, ...p.content.deliveries] : [p.content.project, ...p.content.nodes]) byId.set(x.id, x.data);
  return (id) => byId.get(id);
}

/* -- Der Stand ---------------------------------------------------------------------------------------------------- */

export type PublishState = 'private' | 'public' | 'changed';
export type Missing = 'recording' | 'konspekt' | 'kinds' | 'audience' | 'day' | 'readings' | 'unchecked';

/** Was einem Kazanie noch fehlt. Nichts davon verbietet das Veröffentlichen — Ungeprüftes bleibt nur einfach weg. */
export function missingIn(s: Sermon, look: SermonLook): Missing[] {
  const d = s.text.data;
  /* 2026-12-23 — an article, a devotion, a booklet day: what a sermon lacks (recording, day, readings) is no gap there. */
  if (!isSermon(s.text, look)) return uncheckedIn(s, look) > 0 ? ['unchecked'] : [];
  const onDay = s.kinds.length === 0 || s.kinds.some((k) => ['sunday', 'weekday', 'feast', 'roraty'].includes(k));
  return [
    ...(s.deliveries.some((x) => hasRecording(x) || str(x.data, 'transcript') !== '') || str(d, 'body') !== '' || str(d, 'audio') !== '' || str(d, 'video') !== '' ? [] : ['recording' as const]),
    ...(str(d, 'konspekt') === '' && str(d, 'summary') === '' && str(s.main?.data ?? {}, 'summary') === '' ? ['konspekt' as const] : []),
    ...(s.kinds.length === 0 ? ['kinds' as const] : []), ...(s.audience.length === 0 ? ['audience' as const] : []),
    ...(onDay && s.litDay === '' ? ['day' as const] : []), ...(onDay && s.spans.length === 0 ? ['readings' as const] : []),
    ...(uncheckedIn(s, look) > 0 ? ['unchecked' as const] : [])
  ];
}

/** Wie viel an einem Kazanie (Text und Wygłoszenia) noch Vorschlag ist. */
export const uncheckedIn = (s: Sermon, _look?: SermonLook): number =>
  uncheckedCount('text', s.text.data) + s.deliveries.reduce((n, d) => n + uncheckedCount('delivery', d.data), 0);

/* -- Veröffentlichen ------------------------------------------------------------------------------------------------ */

export interface PublishWish {
  /** Diese Kazania werden öffentlich (oder auf den neuesten Stand gebracht). */
  readonly publish: readonly string[];
  /** Diese nicht mehr. */
  readonly withdraw?: readonly string[];
  /** Strukturen, deren Gemeinsames neu hinaus soll — auch wenn kein Kazanie dabei ist. */
  readonly structures?: readonly string[];
}

/** Eine Fassung, die gespeichert wird: wohin (bestehend oder neu), und welche Dateien sie braucht. */
export interface PublishDraft { readonly id: string | null; readonly of: 'text' | 'project'; readonly source: string; readonly title: string; readonly date: string; readonly content: SermonContent | StructureContent; readonly files: readonly MediaRef[] }
/** `refused`: texts asked for that are never published (`refusal`), 2026-12-23. */
export interface PublishPlan { readonly drafts: readonly PublishDraft[]; readonly remove: readonly string[]; readonly uploads: readonly MediaRef[]; readonly refused: readonly string[] }

/**
 * WAS EIN VERÖFFENTLICHEN ÄNDERT: die gewählten Kazania und jede Struktur, zu der eines von ihnen gehört — ein später
 * veröffentlichtes Kazanie steht darum sofort an seiner Stelle. Nimmt man das letzte zurück, geht auch die Struktur.
 */
export function planPublish(wish: PublishWish, look: SermonLook, publications: ReadonlyMap<string, Publication>, dayOf: DayOf, nameOf: NameOf): PublishPlan {
  const open = publicLook(look, previousFrom(publications));
  /*
    2026-12-23 — someone else's text kept for reference (`origin: quoted`) is never published: asked for, it is refused (with the
    reason, `refusal`); one that is public from before it was marked so is taken out at the next publishing.
  */
  const quoted = (id: string): boolean => { const e = look.get(id); return e !== undefined && e.kind === 'text' && !mayPublish(e.data); };
  const refused = [...new Set(wish.publish)].filter(quoted);
  const stale = [...publications.values()].filter((p) => p.of === 'text' && quoted(p.source)).map((p) => p.source);
  const gone = new Set([...(wish.withdraw ?? []), ...stale]);
  const now = new Set([...[...publications.values()].filter((p) => p.of === 'text').map((p) => p.source), ...wish.publish].filter((id) => !gone.has(id) && !quoted(id)));
  const touched = new Set(wish.structures ?? []);
  for (const id of [...wish.publish, ...gone]) for (const place of placesOf(id, open)) touched.add(place.model.project.id);

  const drafts: PublishDraft[] = [];
  const remove: string[] = [...gone].flatMap((id) => { const p = publications.get(id); return p === undefined ? [] : [p.entry.id]; });
  const put = (of: 'text' | 'project', source: string, title: string, date: string, content: SermonContent | StructureContent) =>
    drafts.push({ id: publications.get(source)?.entry.id ?? null, of, source, title, date, content, files: filesIn(content) });

  for (const id of new Set(wish.publish)) {
    if (gone.has(id) || quoted(id)) continue;
    const content = sermonContent(id, open, dayOf, nameOf);
    if (content === null) continue;
    put('text', id, str(content.text.data, 'title'), str(content.deliveries[0]?.data ?? {}, 'date') || str(content.text.data, 'date'), content);
  }
  for (const model of modelsAround(open, [...now, ...gone])) {
    if (!touched.has(model.project.id)) continue;
    const content = structureContent(model, open, (text) => now.has(text));
    const was = publications.get(model.project.id);
    if (content === null) { if (was !== undefined) remove.push(was.entry.id); continue; }
    put('project', model.project.id, str(content.project.data, 'title'), '', content);
  }
  const have = new Set([...publications.values()].flatMap((p) => p.files.map((f) => `${p.source}:${f.from}`)));
  const uploads = drafts.flatMap((d) => d.files.filter((f) => !have.has(`${d.source}:${f.file}`)));
  return { drafts, remove, uploads, refused };
}

/**
 * 2026-12-23 — the structures around these texts: every sermon structure, and every other structure one of them stands in (a
 * booklet whose days are not sermons, the liturgy book) — any text of the archive can be published with its way to it.
 */
function modelsAround(open: SermonLook, textIds: readonly string[]): WorkModel[] {
  const out = new Map(structuresOf(open).map((m) => [m.project.id, m]));
  for (const id of textIds) for (const place of placesOf(id, open)) if (!out.has(place.model.project.id)) out.set(place.model.project.id, place.model);
  return [...out.values()];
}

/** Why a text cannot be published — `null` when it can (`quoted`: someone else's text, kept for reference). */
export function refusal(text: LibEntry | undefined): 'quoted' | null {
  return text !== undefined && text.kind === 'text' && !mayPublish(text.data) ? 'quoted' : null;
}

/** Der Eintrag, der gespeichert wird. 'files': die öffentliche Kopie je Originaldatei. */
export function publicationData(draft: PublishDraft, files: readonly { readonly from: string; readonly file: MediaRef }[], at: string): EntryData {
  return {
    of: draft.of, source: draft.source, title: draft.title, ...(draft.date === '' ? {} : { date: draft.date }), publishedAt: at, sig: sigOf(draft.content),
    ...(files.length === 0 ? {} : { files: files.map((f) => ({ from: f.from, file: f.file })) }), content: draft.content
  };
}

/** Der Stand jedes Kazanie und jeder Struktur: was jetzt gebaut würde, verglichen mit dem, was liegt. */
export function publishStates(look: SermonLook, publications: ReadonlyMap<string, Publication>, dayOf: DayOf, nameOf: NameOf): Map<string, PublishState> {
  const out = new Map<string, PublishState>();
  if (publications.size === 0) return out;
  const open = publicLook(look, previousFrom(publications));
  const isOpen = (id: string) => publications.get(id)?.of === 'text';
  for (const p of publications.values()) {
    if (p.of !== 'text' || look.get(p.source) === undefined) continue;
    const content = sermonContent(p.source, open, dayOf, nameOf);
    out.set(p.source, content !== null && sigOf(content) === p.sig ? 'public' : 'changed');
  }
  for (const model of modelsAround(open, [...publications.values()].filter((p) => p.of === 'text').map((p) => p.source))) {
    const p = publications.get(model.project.id);
    if (p === undefined) continue;
    const content = structureContent(model, open, isOpen);
    out.set(model.project.id, content !== null && sigOf(content) === p.sig ? 'public' : 'changed');
  }
  return out;
}
