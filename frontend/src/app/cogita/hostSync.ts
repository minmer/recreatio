/**
 * 2026-12-06 (Eigentümer: „wer eine Sitzung öffnet, kann sie nur auf dem Gerät ganz führen, auf dem er sie begann") — JEDES GERÄT DES
 * GASTGEBERS FÜHRT. Was eine Gastgeber-Ansicht braucht, kommt aus dem Strom der Sitzung, nie aus dem Speicher eines Tabs (rein gerechnet,
 * `scripts/app-session-host-check.mjs`):
 *
 * <code>
 *   lead    wer die SELBSTTÄTIGEN Schritte macht (die Regeln: aufdecken nach der ersten/letzten Antwort, die Uhr, „gleich weiter") — der
 *           Tab mit der jüngsten Meldung `lead` {tab}; ein Knopfdruck auf einem Gerät meldet es (die jüngste Handlung gewinnt), ein anderes
 *           übernimmt mit einem Klick. Ohne jede Meldung (ältere Sitzungen): wie bisher, jeder Tab
 *   deck    die Folge der Fragen eines Quiz (Kartenschlüssel), mit der ersten Frage festgelegt — jedes Gerät fragt dieselbe nächste Frage
 *           und zählt mit derselben Karte (der Plan eines Geräts kann anders gemischt sein)
 *   Stunde  die offene Abstimmung, ihre Runde, ob geschlossen, die gezeigten Folien und Kapitelfolgen: aus `question`/`poll`/`reveal`/
 *           `pollend`/`step`; ein Gerät, das die Stunde öffnet oder einem anderen folgt, springt an den Schritt der Klasse, statt den
 *           eigenen Anfang zu senden
 * </code>
 */

/** Was hier von einem Ereignis gelesen wird (ein `SessionEvent`, ohne die Kryptographie zu laden). */
interface RawLike { readonly kind: string; readonly seq: number; readonly plain: string | null }
interface OpenedLike { readonly event: { readonly kind: string; readonly seq: number }; readonly body: unknown }

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const parse = (text: string | null): unknown => { if (text === null) return null; try { return JSON.parse(text) as unknown; } catch { return null; } };

/* -- Wer führt -------------------------------------------------------------------------------------------------------- */

export const LEAD_KIND = 'lead';

const TAB_SLOT = 'recreatio:cogita:host-tab';
let tabId: string | null = null;
/** Die Kennung dieses Tabs (bleibt über ein Neuladen, im Speicher des Tabs; ein anderes Gerät, ein anderer Tab hat eine andere). */
export function hostTab(): string {
  if (tabId !== null) return tabId;
  const made = (): string => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);
  try { tabId = sessionStorage.getItem(TAB_SLOT); if (tabId === null) { tabId = made(); sessionStorage.setItem(TAB_SLOT, tabId); } }
  catch { tabId = made(); }
  return tabId;
}

/** Die jüngste Meldung, zu führen (offen: nur die Kennung des Tabs) — oder keine. */
export function leadOf(raw: readonly RawLike[]): { readonly tab: string; readonly seq: number } | null {
  let found: { tab: string; seq: number } | null = null;
  for (const e of raw) {
    if (e.kind !== LEAD_KIND) continue;
    const p = parse(e.plain);
    if (isObj(p) && typeof p.tab === 'string' && (found === null || e.seq > found.seq)) found = { tab: p.tab, seq: e.seq };
  }
  return found;
}

/**
 * Macht DIESER Tab die selbsttätigen Schritte? Ja, wenn die jüngste Meldung seine ist; ohne jede Meldung jeder Tab, der kein Bildschirm
 * ist (so verhielten sich Sitzungen vor 2026-12-06 — nichts bleibt stehen, das schon lief).
 */
export function leadsHere(raw: readonly RawLike[], tab: string, screen: boolean): boolean {
  const lead = leadOf(raw);
  return lead === null ? !screen : lead.tab === tab;
}

/* -- Die Folge der Fragen ------------------------------------------------------------------------------------------- */

export const DECK_KIND = 'deck';

/** Die festgelegte Folge (Kartenschlüssel) — die jüngste; `null`: noch keine (vor der ersten Frage). */
export function deckKeysOf(opened: readonly OpenedLike[]): readonly string[] | null {
  let found: readonly string[] | null = null;
  let seq = -1;
  for (const o of opened) {
    if (o.event.kind !== DECK_KIND || !isObj(o.body) || !Array.isArray(o.body.keys) || o.event.seq < seq) continue;
    const keys = o.body.keys.filter((k): k is string => typeof k === 'string');
    found = keys;
    seq = o.event.seq;
  }
  return found;
}

/** Die Karten in der Folge des Stroms (fehlende fallen weg); ohne Folge der eigene Plan. */
export function deckCards<C extends { readonly key: string }>(keys: readonly string[] | null, plan: readonly C[], all: ReadonlyMap<string, C>): readonly C[] {
  if (keys === null) return plan;
  return keys.flatMap((k) => { const c = all.get(k); return c === undefined ? [] : [c]; });
}

/* -- Die Stunde ------------------------------------------------------------------------------------------------------ */

export interface StreamVote {
  readonly index: number;
  readonly round: number;
  readonly step: string;
  readonly kind: 'question' | 'choice' | 'chapters';
  /** Bei einer Frage: der Schlüssel ihrer Karte (der Strom trägt sie ohne Antwort; das Gerät nimmt die ganze aus der Baza). */
  readonly cardKey: string | null;
  readonly options?: readonly { readonly exit: string; readonly label: string; readonly open: boolean }[];
  readonly title?: string | null;
  readonly predict?: boolean;
  /** 2026-12-21 — wann die Uhr sie schliesst (Dienstzeit, ms). */
  readonly deadline?: number;
  readonly closed: boolean;
}

const indexOf = (b: unknown): number | null => (isObj(b) && typeof b.index === 'number' ? b.index : null);

/** Alle Abstimmungen der Stunde aus dem Strom, nach ihrem Index — die letzte ist die offene (oder zuletzt geschlossene). */
export function streamVotes(opened: readonly OpenedLike[]): StreamVote[] {
  const closed = new Set<number>();
  for (const o of opened) if (o.event.kind === 'reveal' || o.event.kind === 'pollend') { const i = indexOf(o.body); if (i !== null) closed.add(i); }
  const out = new Map<number, StreamVote>();
  for (const o of opened) {
    const b = o.body;
    const index = indexOf(b);
    if (index === null || !isObj(b)) continue;
    const step = typeof b.step === 'string' ? b.step : '';
    const round = typeof b.round === 'number' ? b.round : 1;
    const deadline = typeof b.deadline === 'number' ? { deadline: b.deadline } : {};
    if (o.event.kind === 'question') {
      const card = isObj(b.card) && typeof b.card.key === 'string' ? b.card.key : null;
      out.set(index, { index, round, step, kind: 'question', cardKey: card, ...deadline, ...(b.predict === true ? { predict: true } : {}), closed: closed.has(index) });
    } else if (o.event.kind === 'poll' && (b.kind === 'choice' || b.kind === 'chapters') && Array.isArray(b.options)) {
      const options = b.options.filter(isObj).map((x) => ({ exit: String(x.exit ?? ''), label: String(x.label ?? ''), open: x.open !== false }));
      out.set(index, { index, round, step, kind: b.kind, cardKey: null, ...deadline, options, title: typeof b.title === 'string' ? b.title : null, closed: closed.has(index) });
    }
  }
  return [...out.values()].sort((a, b) => a.index - b.index);
}

/** Die Reihenfolge, die eine Kapitel-Abstimmung ergab — je Schritt die jüngste. */
export function chapterOrders(opened: readonly OpenedLike[]): ReadonlyMap<string, readonly number[]> {
  const stepOf = new Map<number, string>();
  for (const o of opened) if (o.event.kind === 'poll' && isObj(o.body) && o.body.kind === 'chapters' && typeof o.body.step === 'string') { const i = indexOf(o.body); if (i !== null) stepOf.set(i, o.body.step); }
  const out = new Map<string, readonly number[]>();
  for (const o of opened) {
    if (o.event.kind !== 'pollend' || !isObj(o.body) || !Array.isArray(o.body.order)) continue;
    const step = stepOf.get(indexOf(o.body) ?? -1);
    if (step !== undefined) out.set(step, o.body.order.filter((n): n is number => typeof n === 'number'));
  }
  return out;
}

export interface StreamStep {
  readonly flow: string;
  readonly step: string;
  readonly kind: string;
  readonly at: number;
  readonly seq: number;
}

/** Die Schritte der Stunde (`step`), in ihrer Folge. */
export function streamSteps(opened: readonly OpenedLike[]): StreamStep[] {
  const out: StreamStep[] = [];
  for (const o of opened) {
    const b = o.body;
    if (o.event.kind !== 'step' || !isObj(b) || typeof b.flow !== 'string') continue;
    out.push({ flow: b.flow, step: typeof b.step === 'string' ? b.step : '', kind: typeof b.kind === 'string' ? b.kind : '', at: typeof b.at === 'number' ? b.at : 0, seq: o.event.seq });
  }
  return out.sort((a, b) => a.seq - b.seq);
}

/** Ein Schritt als ein Wort (gleiche Schritte, gleiches Wort; das Ende eines Teils hat keinen Schritt). */
export const stepKeyOf = (s: { readonly kind: string; readonly flow: string; readonly step?: string }): string => (s.kind === 'end' ? `end:${s.flow}` : `${s.flow}:${s.step ?? ''}`);

/** Der Teil der Stunde, zu dem ein Schritt gehört: `~questions:<n>` ist Teil n; eine Erzählung der Teil mit ihr (der jetzige zuerst). */
export function partOfStep(parts: readonly ({ readonly flow?: string } | object)[], flow: string, now: number): number | null {
  const q = /^~questions:(\d+)$/.exec(flow);
  if (q !== null) { const n = Number(q[1]); return n < parts.length ? n : null; }
  const flowOf = (p: unknown): string | undefined => (isObj(p) && typeof p.flow === 'string' ? p.flow : undefined);
  if (flowOf(parts[now]) === flow) return now;
  const i = parts.findIndex((p) => flowOf(p) === flow);
  return i < 0 ? null : i;
}

/** Bei Fragen eines Turms (`~q<i>`): die wievielte Frage. */
export const roundAtOf = (step: string): number | null => { const m = /^~q(\d+)$/.exec(step); return m === null ? null : Number(m[1]); };

/**
 * WAS EIN GEMELDETER SCHRITT DES EIGENEN SPIELERS BEDEUTET:
 *   wait  der Strom ist noch nicht ganz da und gelesen — nichts senden (vielleicht steht die Klasse woanders; dann springt der Spieler hin)
 *   skip  der Spieler ist unterwegs zu einem Schritt der Klasse (`following`): was er auf dem Weg meldet (sein Anfang), geht nicht hinaus
 *   same  die Klasse steht schon hier (ein anderes Gerät sandte ihn, oder dieser Tab eben) — nichts senden
 *   send  ein neuer Schritt dieses Geräts
 */
export function stepDecision(input: { readonly synced: boolean; readonly key: string; readonly latest: string | null; readonly sentLast: string | null; readonly following: string | null }): 'wait' | 'skip' | 'same' | 'send' {
  if (!input.synced) return 'wait';
  if (input.following !== null && input.key !== input.following) return 'skip';
  if (input.key === input.latest || input.key === input.sentLast) return 'same';
  return 'send';
}

/**
 * Folgt dieses Gerät einem neuen Schritt im Strom? Ja, wenn er neuer ist als der zuletzt gesehene, nicht von diesem Tab kam (seine
 * Zeitmarke `at` ist nicht unter den eigenen) und der Spieler nicht schon dort steht.
 */
export function shouldFollow(latest: StreamStep | null, seenSeq: number, ownAts: ReadonlySet<number>, here: string | null): boolean {
  return latest !== null && latest.seq > seenSeq && !ownAts.has(latest.at) && stepKeyOf(latest) !== here;
}
