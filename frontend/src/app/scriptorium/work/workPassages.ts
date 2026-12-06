/**
 * ABSCHNITTE UND IHRE ARTEN (2026-12-06) — der Text eines Werks ist in Abschnitte geteilt, und jeder sagt, was für eine
 * Aussage er ist (aus einer Quelle, eine Erinnerung an Früheres, eigene Deutung …). Die Arten legt das WERK fest (seine
 * Vorlage oder der Autor) — nichts davon ist hier fest verdrahtet.
 *
 * EIN MODELL FÜR PLAN UND TEXT: ein Abschnitt ist ein Eintrag in `passages` des Knotens.
 *   - im PLAN (`plan: true`): „dieser Teil wird aus Quelle X an Stelle Y berichten, dass …" (`says`), ohne Anker;
 *   - im TEXT: verankert durch seine eigenen Worte (`at`: der genaue Wortlaut — ein Satz, ein Stück oder der ganze
 *     Absatz; lang: „Anfang … Ende"). Der Anker wird bei jedem Lesen im Text gesucht (`anchorPassage`): so übersteht
 *     ein Abschnitt jede Bearbeitung rundherum; wird sein eigener Wortlaut geändert, steht er „abgelöst" da und
 *     behält Verweise und Urteile, bis der Autor ihn neu verankert oder löscht.
 *
 * Warum nicht im Zapis selbst: der Text bleibt unberührt — Druck, Seiten, Kanzel, Bibliothek zeigen normale Prosa;
 * Verweise und Urteile brauchen Kennungen und Zustand; derselbe Eintrag dient Plan und Text.
 *
 * Ein Abschnitt verweist auf Quellen (ein Werk / Zitat der Bibliothek mit Stelle), auf andere Teile des Werks (Knoten,
 * optional ein Abschnitt darin) und auf Einträge des Wissens. Er trägt das URTEIL des Autors (bestätigt, nicht
 * gestützt, widerspricht, zu prüfen — mit Notiz) und den VORSCHLAG einer KI (nie ein Urteil). Ein Urteil gilt für
 * den Wortlaut und die Verweise, mit denen es gefällt wurde (`verdictSig`); ändern sie sich, ist es „seit der
 * Prüfung geändert".
 */

import { entryTitle, ids, itemsOf, num, str, type EntryData, type LibEntry, type Lookup } from '../../library/libraryKinds';
import { walkInline, type Block, type Inline } from '../../library/libraryMarkup';
import { placeFor, workLook } from '../../library/sourceFind';
import type { TextLink } from '../../library/sourceText';
import type { WorkEntity, WorkKnowledge } from './workKnowledge';
import { hasProse, unitsOf, type MarkLook } from './workMarks';
import { allNodes, type WorkLook, type WorkModel, type WorkNode } from './workModel';

/* -- Arten ----------------------------------------------------------------------------------------- */

/** Ob ein Verweis dieser Zielart nötig ist. */
export type RefNeed = 'required' | 'optional' | 'none';
export type RefTo = 'source' | 'part' | 'entry';
/** Was ein Abschnitt dieser Art nicht enthalten darf (ein Anführungszeichen-Zitat, ein Zitat der Bibliothek `[@…]`). */
export type Forbid = 'quote' | 'cite';

/** Die Farben der Arten — feste Plätze, damit die Leseansicht sie ohne eigenes CSS zeigt. */
export const PASSAGE_COLORS = ['blue', 'green', 'amber', 'violet', 'red', 'teal', 'gray', 'rose'] as const;
export type PassageColor = (typeof PASSAGE_COLORS)[number];

export interface PassageKind {
  readonly key: string;
  readonly name: string;
  readonly says: string;
  readonly color: PassageColor;
  /** Das Zeichen am Rand (höchstens drei Zeichen). */
  readonly mark: string;
  /** Im Entwurfsdruck sichtbar. */
  readonly draft: boolean;
  /** Verweise — je Zielart: nötig, möglich, nicht vorgesehen. */
  readonly source: RefNeed;
  /** Quelle: mit Stelle (Seite, Nummer, Bibelstelle, Rubrik). */
  readonly sourcePlace: boolean;
  /** Quelle: mit vollem Text in der Bibliothek. */
  readonly sourceFullText: boolean;
  readonly part: RefNeed;
  /** Teil: muss in der Lesereihenfolge FRÜHER stehen. */
  readonly partEarlier: boolean;
  readonly entry: RefNeed;
  /** Eintrag: muss vorher eingeführt sein. */
  readonly entryEarlier: boolean;
  /** Höchstens so viele Verweise (null: beliebig). */
  readonly maxRefs: number | null;
  readonly forbid: readonly Forbid[];
}

const NEEDS: readonly RefNeed[] = ['required', 'optional', 'none'];
const need = (v: string, fallback: RefNeed): RefNeed => (NEEDS as readonly string[]).includes(v) ? v as RefNeed : fallback;
const yes = (v: string): boolean => v === 'yes' || v === 'true';

/** Die Arten eines Werks (`passageKinds` am Projekt). */
export function readPassageKinds(data: EntryData): PassageKind[] {
  const out: PassageKind[] = [];
  for (const k of itemsOf(data, 'passageKinds')) {
    const key = str(k, 'key').trim();
    if (key === '' || out.some((o) => o.key === key)) continue;
    const color = str(k, 'color');
    out.push({
      key,
      name: str(k, 'name').trim() || key,
      says: str(k, 'says').trim(),
      color: (PASSAGE_COLORS as readonly string[]).includes(color) ? color as PassageColor : PASSAGE_COLORS[out.length % PASSAGE_COLORS.length],
      mark: str(k, 'mark').trim().slice(0, 3),
      draft: yes(str(k, 'draft')),
      source: need(str(k, 'source'), 'optional'),
      sourcePlace: yes(str(k, 'sourcePlace')),
      sourceFullText: yes(str(k, 'sourceFullText')),
      part: need(str(k, 'part'), 'optional'),
      partEarlier: yes(str(k, 'partEarlier')),
      entry: need(str(k, 'entry'), 'optional'),
      entryEarlier: yes(str(k, 'entryEarlier')),
      maxRefs: num(k, 'maxRefs'),
      forbid: str(k, 'forbid').split(/[,;\s]+/u).filter((f): f is Forbid => f === 'quote' || f === 'cite')
    });
  }
  return out;
}

/* -- Abschnitte -------------------------------------------------------------------------------------- */

export interface PassageRef {
  readonly to: RefTo;
  /** Quelle: Werk/Zitat der Bibliothek; Teil: Knoten; Eintrag: Eintrag des Wissens — Kennung oder `@schlüssel`. */
  readonly target: string;
  /** Quelle: die Stelle (wie geschrieben: „s. 12", „n. 21", „J 3,16"); Teil: optional die Kennung eines Abschnitts. */
  readonly place: string;
  readonly note: string;
}

export const VERDICTS = ['confirmed', 'unsupported', 'contradicts', 'check'] as const;
export type Verdict = (typeof VERDICTS)[number];

export interface Passage {
  readonly id: string;
  readonly kind: string;
  /** Der Anker im Text (der genaue Wortlaut; „Anfang … Ende" für Längeres). Leer: nur im Plan. */
  readonly at: string;
  /** Ein Abschnitt des Plans (was der Text liefern soll). */
  readonly plan: boolean;
  /** Was der Abschnitt aussagt (im Plan: was er sagen wird). */
  readonly says: string;
  readonly refs: readonly PassageRef[];
  /** Braucht eine Quelle, auch wenn seine Art keine verlangt (der Autor hat ihn so markiert). */
  readonly needsSource: boolean;
  readonly verdict: Verdict | '';
  readonly verdictNote: string;
  readonly verdictAt: string;
  /** Wortlaut + Verweise beim Urteil (`passageSig`). */
  readonly verdictSig: string;
  /** Vorschlag einer KI — nie ein Urteil; der Autor übernimmt ihn oder nicht. */
  readonly proposal: Verdict | '';
  readonly proposalNote: string;
  readonly proposalAt: string;
}

const isVerdict = (v: string): v is Verdict => (VERDICTS as readonly string[]).includes(v);
const REF_TOS: readonly RefTo[] = ['source', 'part', 'entry'];

export function readPassages(data: EntryData): Passage[] {
  const out: Passage[] = [];
  for (const p of itemsOf(data, 'passages')) {
    const id = str(p, 'id').trim();
    if (id === '' || out.some((o) => o.id === id)) continue;
    const verdict = str(p, 'verdict');
    const proposal = str(p, 'proposal');
    out.push({
      id,
      kind: str(p, 'kind').trim(),
      at: str(p, 'at').trim(),
      plan: yes(str(p, 'plan')),
      says: str(p, 'says').trim(),
      refs: itemsOf(p, 'refs').map((r) => ({ to: str(r, 'to') as RefTo, target: str(r, 'target').trim(), place: str(r, 'place').trim(), note: str(r, 'note').trim() }))
        .filter((r) => REF_TOS.includes(r.to) && r.target !== ''),
      needsSource: yes(str(p, 'needsSource')),
      verdict: isVerdict(verdict) ? verdict : '',
      verdictNote: str(p, 'verdictNote').trim(),
      verdictAt: str(p, 'verdictAt'),
      verdictSig: str(p, 'verdictSig'),
      proposal: isVerdict(proposal) ? proposal : '',
      proposalNote: str(p, 'proposalNote').trim(),
      proposalAt: str(p, 'proposalAt')
    });
  }
  return out;
}

/** Die Gestalt dessen, was ein Urteil bestätigt: Wortlaut, Art, Verweise. */
export function passageSig(p: Pick<Passage, 'at' | 'says' | 'kind' | 'refs'>): string {
  const s = JSON.stringify([p.kind, p.at.replace(/\s+/gu, ' ').trim(), p.says.replace(/\s+/gu, ' ').trim(), p.refs.map((r) => [r.to, r.target, r.place])]);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/* -- Anker: wo ein Abschnitt im Text steht ------------------------------------------------------------- */

/** Wo ein Abschnitt im Text steht. `moved`: gefunden, aber nur ungefähr (Leerraum, Zeichen); `detached`: nicht mehr. */
export type Anchoring = 'ok' | 'moved' | 'detached' | 'plan';

/** Der Ort eines Ankers: Akapit (Index wie `unitsOf`) und Zeichen [from, to) im lesbaren Text des Akapit (`plain`). */
export interface Anchor {
  readonly para: number;
  readonly from: number;
  readonly to: number;
  /** Nur ungefähr gefunden (Leerraum, Anführungszeichen, Striche, Gross/klein). */
  readonly moved: boolean;
  /** Der Abschnitt ist das ganze Akapit. */
  readonly whole: boolean;
}

const QUOTE_CHARS = /[„”“"«»‚‘’'`‹›]/u;
const DASH_CHARS = /[–—‒−]/u;

/** Gleich gemacht für den ungefähren Vergleich — mit der Stelle jedes Zeichens im Original. */
function normMap(s: string): { readonly n: string; readonly map: readonly number[] } {
  let n = '';
  const map: number[] = [];
  let space = true;
  for (let i = 0; i < s.length; i += 1) {
    const c = s[i];
    if (QUOTE_CHARS.test(c)) continue;
    if (/\s/u.test(c)) {
      if (!space) { n += ' '; map.push(i); space = true; }
      continue;
    }
    space = false;
    if (c === '…') { n += '...'; map.push(i, i, i); continue; }
    const low = DASH_CHARS.test(c) ? '-' : c.toLowerCase();
    for (let k = 0; k < low.length; k += 1) { n += low[k]; map.push(i); }
  }
  if (n.endsWith(' ')) { n = n.slice(0, -1); map.pop(); }
  return { n, map };
}

const norm = (s: string): string => normMap(s).n;

/** „Anfang … Ende" (U+2026 oder „..."): die Worte davor und danach — sonst `null`. */
function spanForm(at: string): readonly [string, string] | null {
  const m = /^(.+?)\s*(?:…|\.\.\.)\s*(.+)$/su.exec(at);
  if (m === null) return null;
  const a = m[1].trim();
  const b = m[2].trim();
  return a === '' || b === '' ? null : [a, b];
}

type UnitLike = string | { readonly plain: string };
const plainOf = (u: UnitLike): string => (typeof u === 'string' ? u : u.plain);

/** Genau: Index im Original. */
function exactIn(plain: string, what: string, from = 0): [number, number] | null {
  const i = plain.indexOf(what, from);
  return i < 0 ? null : [i, i + what.length];
}

/** Ungefähr: im gleich gemachten Text, zurück auf das Original abgebildet. */
function looseIn(plain: string, what: string, from = 0): [number, number] | null {
  const want = norm(what);
  if (want === '') return null;
  const { n, map } = normMap(plain);
  const startN = map.findIndex((orig) => orig >= from);
  if (startN < 0) return null;
  const i = n.indexOf(want, startN);
  if (i < 0) return null;
  return [map[i], map[i + want.length - 1] + 1];
}

/**
 * DER ANKER EINES ABSCHNITTS in den Akapity eines Knotens: zuerst genau, dann ungefähr (Leerraum, Anführungszeichen,
 * Striche, Gross/klein — „moved"); die Form „Anfang … Ende" reicht vom Anfang bis zum Ende innerhalb EINES Akapit.
 * `null`: nicht (mehr) im Text — der Abschnitt ist abgelöst.
 */
export function anchorPassage(at: string, units: readonly UnitLike[]): Anchor | null {
  const wanted = at.trim();
  if (wanted === '') return null;
  const plains = units.map(plainOf);
  const make = (para: number, r: [number, number], moved: boolean): Anchor => {
    const plain = plains[para];
    const whole = plain.slice(0, r[0]).trim() === '' && plain.slice(r[1]).replace(/[\s.,;:!?…]+$/u, '').trim() === '';
    return { para, from: r[0], to: r[1], moved, whole };
  };
  for (let i = 0; i < plains.length; i += 1) { const r = exactIn(plains[i], wanted); if (r !== null) return make(i, r, false); }
  for (let i = 0; i < plains.length; i += 1) { const r = looseIn(plains[i], wanted); if (r !== null) return make(i, r, true); }
  const span = spanForm(wanted);
  if (span === null) return null;
  for (const loose of [false, true]) {
    const find = loose ? looseIn : exactIn;
    for (let i = 0; i < plains.length; i += 1) {
      const a = find(plains[i], span[0]);
      if (a === null) continue;
      const b = find(plains[i], span[1], a[1]);
      if (b !== null) return make(i, [a[0], b[1]], loose);
    }
  }
  return null;
}

/** Die Akapity eines Textes (Treść) als lesbarer Text — derselbe wie `unitsOf`, ohne Knoten (für die Vorschau des Imports). */
export function plainUnitsOfBody(body: string): string[] {
  const text: LibEntry = { id: '~', kind: 'text', data: { body } };
  const look: WorkLook = { all: () => [text], get: (id) => (id === '~' ? text : undefined) };
  return unitsOf({ text: '~' } as WorkNode, look).map((u) => u.plain);
}

/** Ein Abschnitt in einem Akapit — für das Hervorheben in der Leseansicht (CSS Custom Highlight API auf `plain`). */
export interface PassageSpan {
  readonly passage: Passage;
  readonly kind: PassageKind | undefined;
  readonly from: number;
  readonly to: number;
  readonly moved: boolean;
  readonly whole: boolean;
}

/**
 * WELCHE ABSCHNITTE WELCHE ZEICHEN eines Akapit decken: Akapit (Index wie `unitsOf`) → Spannen. Die Zeichen zählen im
 * lesbaren Text des Akapit, wie `unitsOf(...).plain` (= blockPlain) ihn baut: ohne Zeichen des Zapis, Leerraum zu einem
 * Leerzeichen gefaltet, vorne und hinten beschnitten. Die Leseansicht legt sie auf die Textknoten des gezeichneten
 * Akapit (dieselbe Faltung).
 */
export function passagesAt(node: WorkNode, look: WorkLook, kinds: readonly PassageKind[] = [], defaultKind = ''): ReadonlyMap<number, readonly PassageSpan[]> {
  const units = unitsOf(node, look);
  const out = new Map<number, PassageSpan[]>();
  for (const p of node.passages) {
    if (p.plan) continue;
    const a = anchorPassage(p.at, units);
    if (a === null) continue;
    const kind = kinds.find((k) => k.key === (p.kind || defaultKind));
    out.set(a.para, [...(out.get(a.para) ?? []), { passage: p, kind, from: a.from, to: a.to, moved: a.moved, whole: a.whole }]);
  }
  for (const list of out.values()) list.sort((x, y) => x.from - y.from || y.to - x.to);
  return out;
}

/* -- Analyse --------------------------------------------------------------------------------------------- */

/** Der Zustand der Prüfung: ein Urteil, das nicht mehr zum Wortlaut passt, ist `stale`. */
export type CheckState = Verdict | 'stale' | 'open';

/** Ein Verweis, aufgelöst. */
export interface RefStatus {
  readonly ref: PassageRef;
  /** Quelle: Werk/Zitat der Bibliothek; Teil: Knoten; Eintrag: Eintrag des Wissens. `null`: nicht aufgelöst. */
  readonly id: string | null;
  readonly title: string;
  /** Quelle: Werk oder Zitat. */
  readonly sourceKind?: 'work' | 'quote';
  /** Quelle: das Werk (bei einem Zitat sein Werk) und die Stelle (die des Verweises, sonst die des Zitats). */
  readonly workId?: string;
  readonly locator?: string;
  /** Quelle: ein voller Text des Werks ist in diesem Browser erreichbar (ein Verzeichnis, `sourcetext`). */
  readonly fullText?: boolean;
  /** Quelle mit Stelle und vollem Text: steht die Stelle darin? `null`: keine Aussage (keine Stelle, kein Text, zweideutig). */
  readonly placeFound?: boolean | null;
  /** Teil: der Abschnitt darin, wenn `place` einen nennt und es ihn gibt. */
  readonly passageId?: string;
}

export interface PassageStatus {
  readonly passage: Passage;
  readonly node: string;
  readonly kind: PassageKind | undefined;
  readonly anchoring: Anchoring;
  /** Das Akapit (Index wie `unitsOf`) und die Zeichen im lesbaren Text des Akapit (`plain`), wenn verankert. */
  readonly para: number | null;
  readonly from: number | null;
  readonly to: number | null;
  readonly check: CheckState;
  /** Eine Quelle ist angegeben (und aufgelöst). */
  readonly sourced: boolean;
  /* 2026-12-06 (Abschnitte) — dazu: */
  /** Die Art, wie sie gilt (`kind` oder, leer, die Art des Werks für Unmarkiertes). */
  readonly kindKey: string;
  readonly refs: readonly RefStatus[];
  /** Ein Abschnitt des Plans: liefert ihn der Text? `null`: noch keine Prosa, nichts zu sagen; Text: immer `null`. */
  readonly delivered: boolean | null;
  /** Ein Vorschlag einer KI wartet auf den Autor. */
  readonly proposalWaiting: boolean;
  /** Das ganze Akapit. */
  readonly whole: boolean;
  /** Der Abschnitt enthält ein Zitat in Anführungszeichen (oder steht in einem Zitatblock) / ein Zitat der Bibliothek `[@…]`. */
  readonly quotes: boolean;
  readonly cites: boolean;
}

export interface PassageCounts {
  readonly claims: number;
  readonly withSource: number;
  readonly confirmed: number;
  readonly unsupported: number;
  readonly contradicts: number;
  readonly check: number;
  readonly open: number;
  readonly stale: number;
  readonly proposals: number;
  readonly detached: number;
}

export interface PassageOverview {
  /** Je Knoten (nur seine eigenen Abschnitte) und je Zweig (er und alles darunter). */
  readonly nodes: ReadonlyMap<string, PassageCounts>;
  readonly branches: ReadonlyMap<string, PassageCounts>;
  readonly levels: readonly { readonly depth: number; readonly counts: PassageCounts }[];
  readonly total: PassageCounts;
}

export interface PassageAnalysis {
  readonly statuses: readonly PassageStatus[];
  readonly overview: PassageOverview;
  /** 2026-12-06 — die Abschnitte je Knoten (in der Reihenfolge des Knotens). */
  readonly byNode: ReadonlyMap<string, readonly PassageStatus[]>;
}

export const NO_COUNTS: PassageCounts = { claims: 0, withSource: 0, confirmed: 0, unsupported: 0, contradicts: 0, check: 0, open: 0, stale: 0, proposals: 0, detached: 0 };

export const EMPTY_PASSAGES: PassageAnalysis = { statuses: [], overview: { nodes: new Map(), branches: new Map(), levels: [], total: NO_COUNTS }, byNode: new Map() };

/** Was die Analyse liest: die Einträge, Schlüssel und — wo es sie gibt — die Texte der Werke der Bibliothek. */
export type PassageLook = MarkLook & Partial<Pick<Lookup, 'texts' | 'readable' | 'title' | 'heavy'>>;

export interface PassageOptions {
  /**
   * Wo eine Stelle im vollen Text eines Werks steht. Standard: `placeFor` (library/sourceFind.ts) über den `look` und
   * die offenen Bibliotheken des Tabs. SYNCHRON erreichbar ist nur das VERZEICHNIS eines Textes (`sourcetext`: Teile
   * mit ihren ersten/letzten Stellen und Seiten) — der Wortlaut der Teile (`sourcepart`) wird erst beim Lesen geholt.
   * Darum prüft `placeNotFound`, ob die Stelle in einen Teil fällt, nicht den Wortlaut; den Vergleich Satz für Satz
   * macht der Autor (oder die KI über `read_text`) nebeneinander.
   */
  readonly place?: (workId: string, locator: string) => TextLink | null;
}

const bareKey = (token: string): string => token.trim().replace(/^@/u, '');

function resolveSource(look: PassageLook, target: string): LibEntry | undefined {
  const hit = look.get(target) ?? look.byKey(bareKey(target));
  return hit !== undefined && (hit.kind === 'work' || hit.kind === 'quote') ? hit : undefined;
}

function resolveNode(model: WorkModel, look: PassageLook, target: string): WorkNode | undefined {
  const bare = bareKey(target);
  const direct = model.nodes.get(target) ?? model.nodes.get(bare);
  if (direct !== undefined) return direct;
  for (const n of model.nodes.values()) if (n.key !== undefined && n.key.toLowerCase() === bare.toLowerCase()) return n;
  const hit = look.byKey(bare);
  return hit === undefined ? undefined : model.nodes.get(hit.id);
}

function resolveEntry(look: PassageLook, knowledge: WorkKnowledge | undefined, target: string): WorkEntity | undefined {
  if (knowledge === undefined) return undefined;
  const bare = bareKey(target);
  const direct = knowledge.get(target) ?? knowledge.get(bare);
  if (direct !== undefined) return direct;
  const hit = look.get(target) ?? look.byKey(bare);
  return hit === undefined ? undefined : knowledge.get(hit.id);
}

const titleOf = (look: PassageLook, e: LibEntry): string => {
  try { return look.title?.(e) ?? entryTitle(e, look as Lookup); } catch { return str(e.data, 'title') || e.kind; }
};

/** Ein Verweis, aufgelöst (ohne Prüfung des vollen Textes, die macht `analysePassages`). */
function resolveRef(model: WorkModel, look: PassageLook, knowledge: WorkKnowledge | undefined, ref: PassageRef, place: (workId: string, locator: string) => TextLink | null): RefStatus {
  if (ref.to === 'source') {
    const e = resolveSource(look, ref.target);
    if (e === undefined) return { ref, id: null, title: ref.target };
    const workId = e.kind === 'quote' ? ids(e.data, 'work')[0] : e.id;
    const locator = ref.place !== '' ? ref.place : e.kind === 'quote' ? str(e.data, 'locator').trim() : '';
    let fullText = false;
    let placeFound: boolean | null = null;
    if (workId !== undefined) {
      const link = safePlace(place, workId, locator);
      fullText = link !== null;
      if (link !== null && locator !== '') placeFound = link.status === 'found' ? true : link.status === 'none' ? false : null;
    }
    return { ref, id: e.id, title: titleOf(look, e), sourceKind: e.kind === 'quote' ? 'quote' : 'work', ...(workId === undefined ? {} : { workId }), locator, fullText, placeFound };
  }
  if (ref.to === 'part') {
    const n = resolveNode(model, look, ref.target);
    if (n === undefined) return { ref, id: null, title: ref.target };
    const passageId = ref.place !== '' && n.passages.some((p) => p.id === ref.place) ? ref.place : undefined;
    return { ref, id: n.id, title: n.title, ...(passageId === undefined ? {} : { passageId }) };
  }
  const e = resolveEntry(look, knowledge, ref.target);
  return e === undefined ? { ref, id: null, title: ref.target } : { ref, id: e.id, title: e.label };
}

function safePlace(place: (workId: string, locator: string) => TextLink | null, workId: string, locator: string): TextLink | null {
  try { return place(workId, locator); } catch { return null; }
}

/** Der Prüfzustand eines Abschnitts. */
export function checkStateOf(p: Passage): CheckState {
  if (p.verdict === '') return 'open';
  if (p.verdictSig !== '' && p.verdictSig !== passageSig(p)) return 'stale';
  return p.verdict;
}

/** Wartet ein Vorschlag der KI auf den Autor? (Kein Urteil, ein überholtes oder eines, das älter ist als der Vorschlag.) */
export function proposalWaits(p: Passage): boolean {
  if (p.proposal === '') return false;
  const state = checkStateOf(p);
  return state === 'open' || state === 'stale' || (p.proposalAt !== '' && p.proposalAt > p.verdictAt);
}

const QUOTATION = /[„”“"«»‹›]/u;

/** Wo im lesbaren Text eines Blocks ein Zitat der Bibliothek `[@…]` steht (Zeichenstellen in `plain`). */
function citeOffsets(b: Block): number[] {
  const SENT = '\u0001';
  const parts: string[] = [];
  const inline = (list: readonly Inline[]) => walkInline(list, (i) => {
    if (i.t === 'text') parts.push(i.v); else if (i.t === 'br') parts.push(' '); else if (i.t === 'cite') parts.push(SENT);
  });
  const walk = (one: Block) => {
    switch (one.t) {
      case 'p': case 'h': inline(one.c); break;
      case 'list': for (const item of one.items) { inline(item); parts.push(' '); } break;
      case 'quote': for (const x of one.c) { walk(x); parts.push(' '); } break;
      case 'details': inline(one.summary); parts.push(' '); for (const x of one.c) { walk(x); parts.push(' '); } break;
      default:
    }
  };
  walk(b);
  const raw = parts.join('');
  const out: number[] = [];
  for (let i = raw.indexOf(SENT); i >= 0; i = raw.indexOf(SENT, i + 1)) {
    out.push(raw.slice(0, i).split(SENT).join('').replace(/\s+/gu, ' ').replace(/^\s+/u, '').length);
  }
  return out;
}

const addCounts = (a: PassageCounts, b: PassageCounts): PassageCounts => ({
  claims: a.claims + b.claims, withSource: a.withSource + b.withSource, confirmed: a.confirmed + b.confirmed,
  unsupported: a.unsupported + b.unsupported, contradicts: a.contradicts + b.contradicts, check: a.check + b.check,
  open: a.open + b.open, stale: a.stale + b.stale, proposals: a.proposals + b.proposals, detached: a.detached + b.detached
});

/** Die Zahlen einer Liste von Abschnitten: nur Abschnitte des TEXTES sind Aussagen (der Plan sagt, was kommen soll). */
export function countPassages(list: readonly PassageStatus[]): PassageCounts {
  let c = NO_COUNTS;
  for (const s of list) {
    if (s.passage.plan) continue;
    c = addCounts(c, {
      ...NO_COUNTS,
      claims: 1,
      withSource: s.sourced ? 1 : 0,
      confirmed: s.check === 'confirmed' ? 1 : 0,
      unsupported: s.check === 'unsupported' ? 1 : 0,
      contradicts: s.check === 'contradicts' ? 1 : 0,
      check: s.check === 'check' ? 1 : 0,
      open: s.check === 'open' ? 1 : 0,
      stale: s.check === 'stale' ? 1 : 0,
      proposals: s.proposalWaiting ? 1 : 0,
      detached: s.anchoring === 'detached' ? 1 : 0
    });
  }
  return c;
}

/** Die Quellen zweier Abschnitte überschneiden sich (ein Zitat zählt auch als sein Werk). */
function sharesSource(a: PassageStatus, b: PassageStatus): boolean {
  const set = (s: PassageStatus) => new Set(s.refs.filter((r) => r.ref.to === 'source' && r.id !== null).flatMap((r) => [r.id!, ...(r.workId === undefined ? [] : [r.workId])]));
  const x = set(a);
  for (const y of set(b)) if (x.has(y)) return true;
  return false;
}

/**
 * DIE ABSCHNITTE ALLER KNOTEN (alle Wege, in Baumreihenfolge): verankert, mit Art, aufgelösten Verweisen,
 * Prüfzustand, ob der Text den Plan liefert — gezählt je Knoten, Zweig, Ebene und im Ganzen.
 *
 * Unmarkierter Text gilt als die Art des Werks für Unmarkiertes (`defaultKind`): er erzeugt keine Befunde, liefert
 * aber einen geplanten Abschnitt dieser Art ohne Quellen.
 */
export function analysePassages(model: WorkModel, look: PassageLook, knowledge?: WorkKnowledge, options: PassageOptions = {}): PassageAnalysis {
  const place = options.place ?? ((workId: string, locator: string) => placeFor(look as Lookup, workId, locator));
  const statuses: PassageStatus[] = [];
  const byNode = new Map<string, PassageStatus[]>();
  const nodes = allNodes(model);
  for (const node of nodes) {
    if (node.passages.length === 0) continue;
    const units = unitsOf(node, look);
    const prose = hasProse(node, look);
    const here: PassageStatus[] = [];
    for (const p of node.passages) {
      const kindKey = p.kind || model.defaultKind;
      const kind = model.passageKinds.find((k) => k.key === kindKey);
      const refs = p.refs.map((r) => resolveRef(model, look, knowledge, r, place));
      const anchor = p.plan ? null : anchorPassage(p.at, units);
      const anchoring: Anchoring = p.plan ? 'plan' : anchor === null ? 'detached' : anchor.moved ? 'moved' : 'ok';
      const slice = anchor === null ? p.at : units[anchor.para].plain.slice(anchor.from, anchor.to);
      const unit = anchor === null ? undefined : units[anchor.para];
      const cites = anchor === null
        ? /\[@/u.test(p.at)
        : unit!.blocks.some((b) => citeOffsets(b).some((o) => o >= anchor.from && o <= anchor.to + 1));
      here.push({
        passage: p, node: node.id, kind, kindKey, anchoring,
        para: anchor?.para ?? null, from: anchor?.from ?? null, to: anchor?.to ?? null,
        check: checkStateOf(p),
        sourced: refs.some((r) => r.ref.to === 'source' && r.id !== null),
        refs,
        delivered: null,
        proposalWaiting: proposalWaits(p),
        whole: anchor?.whole ?? false,
        quotes: !p.plan && (QUOTATION.test(slice) || unit?.kind === 'quote'),
        cites
      });
    }
    /* Plan gegen Text: ein geplanter Abschnitt ist geliefert, wenn ein verankerter derselben Art eine seiner Quellen teilt
       (ohne Quellen: schon die Art; die Art für Unmarkiertes liefert jede Prosa). */
    const done = here.map((s) => {
      if (!s.passage.plan || !prose) return s;
      const candidates = here.filter((c) => !c.passage.plan && (c.anchoring === 'ok' || c.anchoring === 'moved') && c.kindKey === s.kindKey);
      const wantsSource = s.refs.some((r) => r.ref.to === 'source' && r.id !== null);
      const delivered = wantsSource ? candidates.some((c) => sharesSource(c, s)) : candidates.length > 0 || s.kindKey === model.defaultKind;
      return { ...s, delivered };
    });
    byNode.set(node.id, done);
    statuses.push(...done);
  }
  /* Zählen: je Knoten, je Zweig (er und alles darunter), je Ebene, im Ganzen. */
  const own = new Map<string, PassageCounts>();
  for (const [id, list] of byNode) own.set(id, countPassages(list));
  const branches = new Map<string, PassageCounts>();
  const branch = (n: WorkNode): PassageCounts => {
    let c = own.get(n.id) ?? NO_COUNTS;
    for (const child of n.children) c = addCounts(c, branch(child));
    branches.set(n.id, c);
    return c;
  };
  let total = NO_COUNTS;
  for (const root of model.roots) total = addCounts(total, branch(root));
  const levels: { depth: number; counts: PassageCounts }[] = [];
  for (const n of nodes) {
    const at = levels.find((l) => l.depth === n.depth);
    const c = own.get(n.id) ?? NO_COUNTS;
    if (at === undefined) levels.push({ depth: n.depth, counts: c }); else at.counts = addCounts(at.counts, c);
  }
  levels.sort((a, b) => a.depth - b.depth);
  return { statuses, byNode, overview: { nodes: own, branches, levels, total } };
}

/** Eine Quelle eines Abschnitts, aufgelöst bis zur Stelle im vollen Text — für die Ansicht nebeneinander und die KI. */
export interface SourceRefInfo {
  /** Das Ziel (Werk oder Zitat der Bibliothek). */
  readonly id: string;
  readonly kind: 'work' | 'quote';
  readonly title: string;
  readonly locator: string;
  /** Die Bibliothek, in der das Werk liegt — wenn dieser Browser sie kennt. */
  readonly libraryId?: string;
  readonly workId: string;
  /** Die Stelle im vollen Text (der Teil), oder `null` (kein Text, nicht gefunden). */
  readonly place: TextLink | null;
  readonly hasFullText: boolean;
}

/** DIE QUELLEN EINES ABSCHNITTS mit Bibliothek, Werk, Stelle und dem Teil des vollen Textes, wo erreichbar. */
export function sourceRefsOf(status: Pick<PassageStatus, 'refs'>, look: PassageLook, options: PassageOptions = {}): SourceRefInfo[] {
  const place = options.place ?? ((workId: string, locator: string) => placeFor(look as Lookup, workId, locator));
  const out: SourceRefInfo[] = [];
  for (const r of status.refs) {
    if (r.ref.to !== 'source' || r.id === null || r.workId === undefined) continue;
    const link = safePlace(place, r.workId, r.locator ?? '');
    const work = look.get(r.workId);
    const libraryId = libraryOf(work) ?? libraryOf(link?.text?.entry) ?? safeStoreOf(r.workId);
    out.push({
      id: r.id, kind: r.sourceKind ?? 'work', title: work === undefined ? r.title : titleOf(look, work), locator: r.locator ?? '',
      ...(libraryId === undefined ? {} : { libraryId }), workId: r.workId,
      place: link !== null && link.status === 'found' ? link : null, hasFullText: link !== null
    });
  }
  return out;
}

const libraryOf = (e: LibEntry | undefined): string | undefined => {
  const v = (e as { libraryId?: unknown } | undefined)?.libraryId;
  return typeof v === 'string' && v !== '' ? v : undefined;
};

function safeStoreOf(workId: string): string | undefined {
  try { return workLook(workId)?.libraryId; } catch { return undefined; }
}
