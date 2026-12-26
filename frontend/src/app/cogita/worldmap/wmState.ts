/**
 * 2026-11-09 — DER STAND EINES LERNENDEN AUF DER WELTKARTE (spec §6), bei jeder Änderung neu gerechnet, nie gespeichert.
 * <code>
 *   Karten     nur ihre Bänder (`inBand`, Korrektur 1): nie gesehen · zu wiederholen · gekonnt
 *   Ort        erobert: die letzte Stufe erreicht; mit 0 Stufen: der Anteil gekonnter Karten (Vorgabe: alle)
 *   Höhe       Σ der fehlenden Karten von Ort und Grundlage; mit Stufen zählt ein nicht eroberter Ort ganz, ohne Stufen nur seine
 *              nicht gekonnten Karten
 *   Fahrkarte  die Bedingungen des Abschnitts ausgewertet (`wmConditions.ts`); die eigenen Karten des Abschnitts verlangt sie nicht
 *   befahren   aus „besucht" und „zu Ende" (Korrektur 2): nur, was selbst befahren wurde (Step 3 · 4)
 *   Weg        Dijkstra vom Haus über Abschnitte: 1 + 4·neu + 1,5·Wiederholung + andere offene Bedingungen − 0,5 (befahren)
 * </code>
 * Und `reviewable` (Korrektur 5): welche Karten in die Wiederholungen dürfen — überall dieselbe Regel.
 */

import type { Facts } from '../logic';
import { bandOf, describeCondition, evaluateCondition, costOf, type CardBand, type ConditionResult, type ConditionView, type LearnerContext, type LockSymbol, type Missing } from './wmConditions';
import { stepOwner } from './wmLines';
import { winLevelOf } from './wmRuns';
import { HOME, isJunction, type Lines, type Section, type TicketPart, type World } from './wmTypes';

export interface FlowProgress {
  readonly visited: ReadonlySet<string>;
  readonly done: boolean;
}

/** Was über den Lernenden bekannt ist — reine Funktionen über seinem Stand. */
export interface LearnerInput {
  readonly now: number;
  /** Die Kenntnis einer Karte (0: nie gefragt). */
  readonly knowness: (card: string) => number;
  readonly facts: Facts;
  /** Die Stelle in einem Ablauf (besuchte Schritte, zu Ende). */
  readonly progress: (flow: string) => FlowProgress | undefined;
  /** Bestanden (zu Ende mit Zielen, oder jede Pflichtfrage gekonnt) — sonst: zu Ende. */
  readonly storyPassed?: (flow: string) => boolean;
  /** Die erreichte Stufe eines Ortes (aus dem Weltmodell, `model/towers.ts`). */
  readonly level?: (place: string) => number;
  /**
   * 2026-12-26 — IST DER TURM GEWONNEN? Das Weltmodell sagt es (`model/towers.ts`: die Kenntnis gewinnt und hält einen Turm), für jede
   * Stelle dasselbe. Fehlt es (`undefined`: kein Modell — erzeugte Welten, der Rundgang, ein Stundenplan), gilt die Stufe bzw. ohne Stufen
   * der Anteil gekonnter Karten.
   */
  readonly won?: (place: string) => boolean | undefined;
  /** Ein Durchgang dieses Ortes war „Mistrzowsko" (alles beim ersten Mal richtig). */
  readonly perfect?: (place: string) => boolean;
  readonly prepared?: ReadonlyMap<string, unknown>;
  /** Step 3 · 1 — ausgesetzte Karten (der Lernende hat sie angehalten): nie gefragt, also nirgends gezählt. */
  readonly suspended?: (card: string) => boolean;
  /**
   * 2026-11-12 (Einstufung) — wann eine Einstufung diesen Turm gutschrieb (Wert `~placed.<turm>`; 0 oder fehlt: nicht). Ob er damit
   * gewonnen ist (und noch gehalten wird), sagt `won`; ohne `won` gilt die Gutschrift, solange alle Voraussetzungen passierbar sind.
   */
  readonly placed?: (place: string) => number;
  /**
   * 2026-12-04 (Mitgewusst, `implied.ts`) — gilt die Karte als mitgewusst (der Lernende kann, was darauf aufbaut)? Fehlt es: nie.
   * Ändert keine Bänder und keine Eroberung — der Turm zeigt es nur an, Wiederholungen und Einstufung überspringen solche Karten.
   */
  readonly impliedSkip?: (card: string) => boolean;
  /**
   * 2026-12-06 (Fassungen, `variants.ts`) — die Einheit einer Karte (ihre Gruppe, sonst sie selbst): ein Ort zählt jede Einheit EINMAL (Zahlen,
   * Anteil, Höhe, Eroberung ohne Stufen). Die Kenntnis jeder Fassung ist schon die der Gruppe. Fehlt es: jede Karte für sich.
   */
  readonly unitOf?: (card: string) => string;
  /**
   * 2026-12-26 (owner: "I clicked on repetition and then got an information that wasn't done by me") — was this card (or a version of it)
   * ever answered? A repetition holds only such cards. Absent: every card counts as answered (checks without marks).
   */
  readonly asked?: (card: string) => boolean;
}

export interface WorldSettings {
  /** 0–5 Stufen. */
  readonly levels: number;
  /** Mit 0 Stufen: welcher Anteil der Karten gekonnt sein muss (0–1). */
  readonly knownShare: number;
  /** Ab wann ein Turm gewonnen ist und sich seine Pfade öffnen (`wmRuns.ts` winLevelOf): k ab Stufe k, `null`/fehlt: ab der letzten;
   *  0: die Pfade stehen sofort offen. */
  readonly openAt?: number | null;
}

export const DEFAULT_SETTINGS: WorldSettings = { levels: 0, knownShare: 1 };

export interface PlaceState {
  /** Die Karten des Ortes ohne die ausgesetzten — alle Zahlen unten zählen nur sie (Step 3 · 1). */
  readonly cards: readonly string[];
  readonly total: number;
  readonly unseen: number;
  readonly learning: number;
  readonly known: number;
  /** Jede Karte ist schon erschienen (gelernt oder besser). */
  readonly appeared: boolean;
  readonly level: number;
  readonly conquered: boolean;
  /** „Mistrzowsko": ein Durchgang mit jeder Karte beim ersten Mal richtig. */
  readonly perfect: boolean;
  /**
   * 2026-11-11 (Eigentümer: „was genügt, um vom Turm weiterzugehen, genügt auch für die Türme, die auf ihm aufbauen") — PASSIERBAR:
   * erobert (2026-12-26: das ist die Stufe, ab der sich seine Pfade öffnen), oder seine Pfade stehen ohnehin offen (`openAt` 0).
   */
  readonly passable: boolean;
  /** Was diesem Ort selbst noch fehlt (Karten). */
  readonly missing: number;
  /** Was bis hierher fehlt: der Ort und seine ganze Grundlage. */
  readonly height: number;
  /**
   * 2026-11-12 (Einstufung) — gutgeschrieben (Zeitpunkt; 0: nicht): der Turm gilt als erobert bis zur Stufe, die zum Weitergehen
   * nötig ist (`openAt`, mindestens 1; ohne Stufen: erobert), ohne dass seine Karten sitzen — „durch Einstufung".
   */
  readonly placed: number;
  /** Sättigung der Farbe (§4.2): nie gesehen · teilweise · voll (erste Stufe, ohne Stufen: erfüllt). */
  readonly saturation: 'never' | 'partly' | 'full';
  /** Der Punkt auf der Säule — nur auf eroberten Orten (§4.2): orange heisst „wiederholen". */
  readonly dot: 'green' | 'yellow' | 'orange' | null;
  /**
   * 2026-11-20 (Eigentümer: „Grün, Gelb und Rot als Verlauf — 87 % fast grün, 25 % dunkles Orangerot") — WIE GUT DER ORT SITZT,
   * 0–1: der Mittelwert der Kenntnis seiner Karten (jede höchstens 1, nie gefragt 0). Seine Farbe ist `scoreColour(share)`.
   */
  readonly share: number;
  /**
   * 2026-12-04 (Mitgewusst) — wie viele seiner (gezählten) Karten nicht selbst gekonnt, aber mitgewusst sind; fehlt: keine. `byImplied`:
   * jede Karte ist gekonnt oder mitgewusst und mindestens eine nur mitgewusst — „gekonnt durch das, was darauf aufbaut“.
   */
  readonly implied?: number;
  readonly byImplied?: true;
}

interface TicketState {
  readonly met: boolean;
  /** Nichts Neues fehlt, nur Wiederholungen. */
  readonly reviewOnly: boolean;
  readonly unknown: boolean;
  readonly pending: boolean;
  /** Die Kosten der Bedingungen (ohne die 1 je Abschnitt). */
  readonly cost: number;
  readonly missing: Missing;
  /** Das Schloss: der Typ der ersten fehlenden Bedingung. */
  readonly symbol: LockSymbol | null;
  readonly parts: readonly { readonly part: TicketPart; readonly result: ConditionResult; readonly view: ConditionView }[];
}

export interface SectionState {
  readonly ticket: TicketState;
  readonly travelled: boolean;
  /**
   * 2026-11-10 (Eigentümer) — OFFEN: der Abschnitt beginnt am Haus oder an einem eroberten Turm. Sonst ist er nicht fahrbar und
   * nicht hervorgehoben — auch wenn die Kenntnis für seine Fahrkarte schon reicht.
   */
  readonly open: boolean;
  /** Die Kante im Weg (∞: nicht befahrbar). */
  readonly cost: number;
  /** Was der Abschnitt einführt und noch nie gesehen wurde. */
  readonly fresh: readonly string[];
  /** 2026-11-10 — je Schritt des Abschnitts (in seiner Reihenfolge): schon gesehen? (die Punkte auf dem Pfad) */
  readonly seen: readonly boolean[];
}

interface RouteSummary {
  readonly sections: number;
  readonly fresh: number;
  readonly review: number;
  readonly slides: number;
}

interface CardSource {
  readonly section: string;
  readonly met: boolean;
  readonly travelled: boolean;
  readonly cost: number;
}

export interface WorldState {
  readonly world: World;
  readonly lines: Lines;
  readonly settings: WorldSettings;
  readonly ctx: LearnerContext;
  readonly band: (card: string) => CardBand;
  /** 2026-12-04 (Mitgewusst) — gilt die Karte als mitgewusst? (ohne Eingabe: nie) */
  readonly implied: (card: string) => boolean;
  /** 2026-12-19 — the unit of a card (a variant group counts once; without groups: absent). */
  readonly unitOf?: (card: string) => string;
  /** 2026-12-26 — ever answered (`LearnerInput.asked`)? Only such cards are repeated. */
  readonly asked: (card: string) => boolean;
  readonly places: ReadonlyMap<string, PlaceState>;
  readonly sections: ReadonlyMap<string, SectionState>;
  /** Der günstigste Weg vom Haus (Abschnitte), `null`: keiner. */
  routeTo(place: string): readonly string[] | null;
  /** Der Weg zusammengefasst, in seiner Reihenfolge: was ein früherer Abschnitt einführt, ist später nicht mehr neu. */
  summary(route: readonly string[]): RouteSummary;
  /** Die Reihenfolge der Eroberung: die nicht eroberte Grundlage, dann der Ort (topologisch). */
  conquestOrder(place: string): string[];
  /** Woher eine Karte kommt: die Abschnitte, die sie einführen, die billigsten zuerst (leer: direkt lernen). */
  sources(card: string): CardSource[];
}

const SOON = 1.5;

/** Whether the learner was on this step of a section (a borrowed step counts where it was walked, too). */
function stepSeen(lines: Lines, progress: LearnerInput['progress'], s: Section, step: string): boolean {
  const owner = stepOwner(lines, s.line, step);
  return progress(owner.flow)?.visited.has(owner.step) === true || progress(s.line)?.visited.has(owner.step) === true;
}

/**
 * Step 3 · 4 — BEFAHREN IST NUR, WAS SELBST BEFAHREN WURDE: sein letzter Schritt besucht, oder jede seiner Fragen. Ein späterer
 * Abschnitt macht frühere nicht befahren (wer an B einsteigt und B→C fährt, fuhr nie Haus→A und A→B), und „zu Ende" zählt nur
 * für Abschnitte, von denen etwas besucht ist. Die Rückfahrt eines Abstechers: zu Ende, und der Abschnitt davor befahren.
 * 2026-12-26 — a function of its own: the next step outside the map asks it, too (`pausedPath.ts`).
 */
export function travelledIn(lines: Lines, progress: LearnerInput['progress']): Map<string, boolean> {
  const travelled = new Map<string, boolean>();
  for (const line of lines.lines.values()) {
    const done = progress(line.id)?.done === true;
    for (const b of line.branches) {
      let before = false;
      for (const id of b.sections) {
        const s = lines.sections.get(id)!;
        if (s.kind === 'return') { travelled.set(s.id, done && before); continue; }
        const last = s.steps[s.steps.length - 1];
        const own = (last !== undefined && stepSeen(lines, progress, s, last)) || (s.questions.length > 0 && s.questions.every((x) => stepSeen(lines, progress, s, x)));
        const t = own || (done && s.steps.some((x) => stepSeen(lines, progress, s, x)));
        travelled.set(s.id, t);
        before = t;
      }
    }
  }
  return travelled;
}

/** Die Höhe einer Säule (§6.2): 6 + 3,6·√Karten, höchstens 110; erobert flach. */
export const pillarHeight = (cards: number, conquered: boolean): number => (conquered ? 0 : Math.min(110, 6 + 3.6 * Math.sqrt(Math.max(0, cards))));

export function stateOf(world: World, lines: Lines, learner: LearnerInput, settings: WorldSettings = DEFAULT_SETTINGS): WorldState {
  const levels = Math.max(0, Math.min(5, Math.round(settings.levels)));
  const share = Math.max(0, Math.min(1, settings.knownShare));
  const knowCache = new Map<string, number>();
  const knowness = (card: string): number => { let k = knowCache.get(card); if (k === undefined) { k = learner.knowness(card); knowCache.set(card, k); } return k; };
  const band = (card: string): CardBand => bandOf(knowness(card));
  const impliedSkip = (card: string): boolean => learner.impliedSkip?.(card) === true;
  const storyPassed = learner.storyPassed ?? ((flow: string) => learner.progress(flow)?.done === true);

  /* -- Orte ----------------------------------------------------------------------------------------------------------------- */
  /*
    Step 3 · 1 — eine ausgesetzte Karte wird nie gefragt: sie zählt nirgends (Zahlen, „erschienen", Höhe, Punkt, Freigabe).
    Ein Ort ohne Karte, die noch zählt, hat nichts zu erobern: er gilt als erobert und sperrt nichts, was auf ihm baut.
  */
  const off = learner.suspended;
  const own = new Map<string, Omit<PlaceState, 'height'>>();
  /* 2026-12-26 — ab dieser Stufe ist ein Turm gewonnen; eine Gutschrift gibt genau sie. */
  const win = winLevelOf({ levels, openAt: settings.openAt ?? null });
  /* Der Reihe nach von unten (`world.order` nach Tiefe): eine Gutschrift gilt nur über passierbaren Voraussetzungen. */
  for (const id of world.order) {
    const p = world.places.get(id)!;
    const cards = off === undefined ? p.cards : p.cards.filter((k) => !off(k));
    let unseen = 0;
    let learning = 0;
    let known = 0;
    let weakest = Infinity;
    let sum = 0;
    let implied = 0;
    const units = learner.unitOf === undefined ? null : new Set<string>();
    let total = 0;
    for (const k of cards) {
      if (units !== null) { const u = learner.unitOf!(k); if (units.has(u)) continue; units.add(u); }
      total += 1;
      sum += Math.max(0, Math.min(1, knowness(k)));
      const b = band(k);
      if (b === 'unseen') unseen += 1; else if (b === 'learning') learning += 1; else known += 1;
      if (b !== 'known' && impliedSkip(k)) implied += 1;
      weakest = Math.min(weakest, knowness(k));
    }
    const empty = total === 0;
    const byRuns = levels === 0 ? 0 : Math.max(0, Math.min(levels, learner.level?.(p.id) ?? 0));
    const placedAt = learner.placed?.(p.id) ?? 0;
    const said = learner.won?.(p.id);
    const byCards = levels === 0 && !empty && known / total >= share - 1e-9;
    const credited = said === undefined && placedAt > 0 && !empty && p.needs.every((n) => own.get(n)?.passable !== false) && (levels === 0 ? !byCards : byRuns < win);
    const level = empty ? levels : credited && levels > 0 ? Math.max(byRuns, win) : byRuns;
    const conquered = empty || (said ?? (levels === 0 ? byCards || credited : level >= win));
    const passable = conquered || settings.openAt === 0;
    /* „Durch Einstufung" steht an einem gutgeschriebenen Turm, solange noch nicht jede seiner Karten gefragt wurde. */
    const placed = credited || (said === true && placedAt > 0 && !empty && unseen > 0) ? placedAt : 0;
    const missing = conquered ? 0 : levels > 0 ? total : unseen + learning;
    const saturation = (empty || (levels > 0 ? level >= 1 : conquered)) ? 'full' : unseen < total ? 'partly' : 'never';
    const dot = !conquered || empty ? null : unseen + learning > 0 ? 'orange' : weakest < SOON ? 'yellow' : 'green';
    own.set(p.id, { cards, total, unseen, learning, known, appeared: unseen === 0, level, conquered, passable, placed, perfect: levels > 0 && learner.perfect?.(p.id) === true, missing, saturation, dot, share: total === 0 ? 1 : sum / total,
      ...(implied === 0 ? {} : { implied, ...(known + implied === total ? { byImplied: true as const } : {}) }) });
  }
  /* Die Höhe über der Bitmenge der Grundlage (5 000 Orte: keine Mengen je Ort). */
  const miss = new Float64Array(world.bitOrder.length);
  /* Die Grundlage zählt nur, solange sie nicht passierbar ist. */
  world.bitOrder.forEach((id, i) => { const o = own.get(id); miss[i] = o === undefined || o.passable ? 0 : o.missing; });
  const places = new Map<string, PlaceState>();
  for (const [id, s] of own) {
    let h = s.missing;
    const bits = world.baseBits(id);
    if (bits !== undefined) for (let w = 0; w < bits.length; w += 1) { let x = bits[w]; while (x !== 0) { const t = x & -x; h += miss[(w << 5) + 31 - Math.clz32(t)]; x ^= t; } }
    places.set(id, { ...s, height: h });
  }

  const ctx: LearnerContext = {
    /* Als Voraussetzung (Tore, Durchgänge) zählt „passierbar": gewonnen, oder die Pfade stehen ohnehin offen. */
    world, lines, knowness, facts: learner.facts, storyPassed, conquered: (p) => places.get(p)?.passable === true,
    ...(learner.prepared === undefined ? {} : { prepared: learner.prepared }), ...(off === undefined ? {} : { suspended: off })
  };

  /* -- Fahrkarten ------------------------------------------------------------------------------------------------------------ */
  const ticketOf = (s: Section): TicketState => {
    const sctx: LearnerContext = { ...ctx, subject: s.to, exclude: new Set(s.introduces) };
    const parts = s.ticket.map((part) => {
      const result = evaluateCondition(part.condition, sctx);
      return { part, result, view: describeCondition(part.condition, sctx, result), cost: costOf(part.condition, sctx, result) };
    });
    const unmet = parts.filter((p) => !p.result.met);
    const fresh = [...new Set(unmet.flatMap((p) => p.result.missing?.new ?? []))];
    const review = [...new Set(unmet.flatMap((p) => p.result.missing?.review ?? []))];
    const cost = parts.reduce((sum, p) => sum + p.cost, 0);
    const unknown = unmet.some((p) => p.result.unknown === true);
    return {
      met: unmet.length === 0,
      reviewOnly: unmet.length > 0 && fresh.length === 0 && review.length > 0 && unmet.every((p) => p.view.symbol === 'review' || p.view.symbol === 'knowledge'),
      unknown,
      pending: unmet.some((p) => p.result.pending === true),
      cost,
      missing: { new: fresh, review },
      symbol: unmet.length === 0 ? null : unmet[0].view.symbol,
      parts: parts.map(({ part, result, view }) => ({ part, result, view }))
    };
  };

  /* -- Befahren: aus „besucht" und „zu Ende", monoton entlang eines Zweiges -------------------------------------------------------- */
  const seenStep = (s: Section, step: string): boolean => stepSeen(lines, learner.progress, s, step);
  const travelled = travelledIn(lines, learner.progress);

  /*
    2026-11-10 (Eigentümer) — DIE PFADE EINES TURMS ÖFFNEN SICH, wenn er gewonnen ist (ab der Stufe `openAt`), oder — wenn der Autor es so
    einstellt — sofort (0).
  */
  const towerOpen = (p: string): boolean => places.get(p)?.passable === true;
  /*
    2026-11-10 — EIN KNOTEN ZWISCHEN TÜRMEN (Gabelung, Tor) ist offen, wenn eine Spur zu ihm offen ist und ihr Tor erfüllt:
    die Zweige einer Gabelung öffnen sich mit dem Weg zu ihr; ein Tor-Knoten erst, wenn alles, was die Linie verlangt, sitzt.
  */
  const tickets = new Map<string, TicketState>();
  for (const s of lines.sections.values()) tickets.set(s.id, ticketOf(s));
  const intoNode = new Map<string, Section[]>();
  for (const s of lines.sections.values()) if (isJunction(s.to) && s.from !== s.to) { const l = intoNode.get(s.to) ?? []; l.push(s); intoNode.set(s.to, l); }
  const nodeMemo = new Map<string, boolean>();
  const nodeOpen = (id: string): boolean => {
    if (id === HOME) return true;
    if (!isJunction(id)) return towerOpen(id);
    const was = nodeMemo.get(id);
    if (was !== undefined) return was;
    nodeMemo.set(id, false);
    const ok = (intoNode.get(id) ?? []).some((s) => tickets.get(s.id)?.met === true && nodeOpen(s.from));
    nodeMemo.set(id, ok);
    return ok;
  };
  const sections = new Map<string, SectionState>();
  for (const s of lines.sections.values()) {
    const ticket = tickets.get(s.id)!;
    const was = travelled.get(s.id) === true;
    sections.set(s.id, {
      ticket, travelled: was, open: nodeOpen(s.from),
      cost: s.from === s.to || !Number.isFinite(ticket.cost) ? Infinity : 1 + ticket.cost - (was ? 0.5 : 0),
      fresh: s.introduces.filter((k) => band(k) === 'unseen'),
      seen: s.steps.map((x) => seenStep(s, x))
    });
  }

  /* -- Der Weg vom Haus ------------------------------------------------------------------------------------------------------- */
  let dist: Map<string, number> | null = null;
  let prev: Map<string, string> | null = null;
  const dijkstra = () => {
    dist = new Map([[HOME, 0]]);
    prev = new Map();
    const outOf = new Map<string, Section[]>();
    for (const s of lines.sections.values()) { if (s.from === s.to) continue; const l = outOf.get(s.from) ?? []; l.push(s); outOf.set(s.from, l); }
    const done = new Set<string>();
    /* Ein kleiner binärer Haufen. */
    const heap: [number, string][] = [[0, HOME]];
    const push = (d: number, id: string) => { heap.push([d, id]); let i = heap.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= heap[i][0]) break; [heap[p], heap[i]] = [heap[i], heap[p]]; i = p; } };
    const pop = (): [number, string] => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length > 0) {
        heap[0] = last;
        let i = 0;
        for (;;) { const l = 2 * i + 1; const r = l + 1; let m = i; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === i) break; [heap[m], heap[i]] = [heap[i], heap[m]]; i = m; }
      }
      return top;
    };
    while (heap.length > 0) {
      const [d, u] = pop();
      if (done.has(u)) continue;
      done.add(u);
      for (const s of outOf.get(u) ?? []) {
        const c = sections.get(s.id)!.cost;
        if (!Number.isFinite(c)) continue;
        const nd = d + Math.max(0.01, c);
        if (nd < (dist.get(s.to) ?? Infinity)) { dist.set(s.to, nd); prev.set(s.to, s.id); push(nd, s.to); }
      }
    }
  };
  const routeTo = (place: string): readonly string[] | null => {
    if (dist === null) dijkstra();
    if (place === HOME) return [];
    if (!dist!.has(place)) return null;
    const out: string[] = [];
    let at = place;
    let guard = 0;
    while (at !== HOME && guard < 100000) {
      guard += 1;
      const s = prev!.get(at);
      if (s === undefined) return null;
      out.unshift(s);
      at = lines.sections.get(s)!.from;
    }
    return out;
  };
  const summary = (route: readonly string[]): RouteSummary => {
    const taught = new Set<string>();
    const fresh = new Set<string>();
    const review = new Set<string>();
    let slides = 0;
    let count = 0;
    for (const id of route) {
      const s = lines.sections.get(id);
      const st = sections.get(id);
      if (s === undefined || st === undefined) continue;
      for (const k of st.ticket.missing.new) if (!taught.has(k)) fresh.add(k);
      for (const k of st.ticket.missing.review) review.add(k);
      for (const k of s.introduces) taught.add(k);
      if (!st.travelled) { slides += s.slides; count += 1; }
    }
    return { sections: count, fresh: fresh.size, review: review.size, slides };
  };

  /*
    2026-12-04 (grosse Karten) — die Reihenfolge der Eroberung je Turm: über die Bits der Grundlage (`baseBits`) statt über die
    Menge, nur die nicht passierbaren werden sortiert, und jedes Ergebnis wird je Stand gemerkt (`sceneOf`, Panels und Plan
    fragen dieselben Türme oft). Bei 2 000 Türmen kostete `sceneOf` sonst ~0,4 s nach jeder Antwort.
  */
  const rankIn = new Map(world.order.map((id, i) => [id, i] as const));
  const blocked = world.bitOrder.map((id) => places.get(id)?.passable === false);
  const sortKey = (id: string): number => (world.places.get(id)?.depth ?? 0) * (world.order.length + 1) + (rankIn.get(id) ?? 0);
  const orderMemo = new Map<string, string[]>();
  const conquestOrder = (place: string): string[] => {
    const had = orderMemo.get(place);
    if (had !== undefined) return had.slice();
    const all: string[] = places.get(place)?.conquered === false ? [place] : [];
    const bits = world.baseBits(place);
    if (bits !== undefined) {
      for (let w = 0; w < bits.length; w += 1) { let x = bits[w]!; while (x !== 0) { const t = x & -x; const i = (w << 5) + 31 - Math.clz32(t); if (blocked[i]) all.push(world.bitOrder[i]!); x ^= t; } }
    } else {
      for (const p of world.base(place)) if (places.get(p)?.passable === false) all.push(p);
    }
    all.sort((a, b) => sortKey(a) - sortKey(b));
    orderMemo.set(place, all);
    return all.slice();
  };
  const sources = (card: string): CardSource[] => (lines.introducedBy.get(card) ?? [])
    .map((id) => { const st = sections.get(id)!; return { section: id, met: st.ticket.met, travelled: st.travelled, cost: st.cost }; })
    .sort((a, b) => (a.cost - b.cost) || (a.section < b.section ? -1 : 1));

  return { world, lines, settings: { levels, knownShare: share, openAt: settings.openAt ?? null }, ctx, band, implied: impliedSkip, asked: learner.asked ?? (() => true), ...(learner.unitOf === undefined ? {} : { unitOf: learner.unitOf }), places, sections, routeTo, summary, conquestOrder, sources };
}

/**
 * KORREKTUR 5 — DARF DIESE KARTE IN DIE WIEDERHOLUNGEN? Mit 0 Stufen: ja (wie bisher). Mit 1–5 Stufen nur, wenn sie zu keinem
 * Ort gehört oder einer ihrer Orte erobert ist (§7.1: nur eroberte Orte werden wiederholt). Jede Stelle, die eine Wiederholung
 * oder eine Zahl fälliger Karten baut, fragt hier (`scripts/app-wm-review-guard-check.mjs`).
 */
export interface ReviewScope {
  readonly world: { readonly cardPlaces: ReadonlyMap<string, readonly string[]> };
  readonly settings: { readonly levels: number };
  readonly places: ReadonlyMap<string, { readonly conquered: boolean }>;
}

/**
 * Step 3 · 3 — EIN BEREICH AUS EINER LISTE: was die Abschrift ohne Netz wiederholen darf (ohne Baza rechnet dort niemand Orte).
 * Jede Karte ausserhalb der Liste gehört zu einem nicht eroberten Ort; die in der Liste zu keinem — `reviewable` bleibt dieselbe Regel.
 */
export function scopeOfKeys(cards: readonly string[], allowed: readonly string[]): ReviewScope {
  const ok = new Set(allowed);
  const waiting = '~waiting';
  const cardPlaces = new Map<string, readonly string[]>();
  for (const k of cards) if (!ok.has(k)) cardPlaces.set(k, [waiting]);
  return { world: { cardPlaces }, settings: { levels: 1 }, places: new Map([[waiting, { conquered: false }]]) };
}

export function reviewable(card: string, state: ReviewScope | null | undefined): boolean {
  if (state === null || state === undefined || state.settings.levels === 0) return true;
  const places = state.world.cardPlaces.get(card);
  if (places === undefined || places.length === 0) return true;
  return places.some((p) => state.places.get(p)?.conquered === true);
}
