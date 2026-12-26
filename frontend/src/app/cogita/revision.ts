/**
 * COGITA — DIE WIEDERHOLUNG: ein Graph, der Karten auswählt, und ein Lauf, der sie fragt (COGITA.md §6).
 *
 * <b>Die Auswahl ist ein Graph</b> [F15]: Quellen (alle Karten, eine Art, ein Zbiór, eine Liste, ein Eintrag, ein
 * gespeicherter WIDOK) → Schritte (Filtr, Idź po odwołaniu, po strukturze, po kolejności nauki, Filtr wpisów, Filtr
 * znajomości) → Razem → EIN „Sposób pytania". Die Schritte über Einträge sind dieselben wie in einem Widok
 * (`selection.ts`).
 *
 * <b>2026-10-30 — eine Wiederholung ist das einfachste Storyboard</b>: ein Widok mit Zugang zur Kenntnis. Was der
 * Lernende sehen darf, entscheidet ein „Filtr znajomości" (eine Bedingung der einen Logik, `logic.ts`); er wirkt
 * IM LAUF, Karte für Karte: jede Karte trägt ihre Bedingungen (`CardGate`, mit den beim Planen aufgelösten
 * Beziehungen), und beim Füllen des Stapels zählt die Kenntnis von JETZT — wer den Turiner Abschnitt kann, sieht
 * gleich danach die Turiner Jahre. Liegt eine Karte schon im Stapel, bleibt sie, auch wenn etwas wieder wackelt
 * (A.2). Die frühere Sperre „Najpierw podstawy" (`gate`) ist kein eigener Code mehr: ein alter Knoten wird beim Lesen
 * zu „Idź po kolejności nauki" (Grundlagen dazu) + „Filtr znajomości" (was vorher kommt, sitzt) + der Reihenfolge
 * „najpierw ogólne" (`migrateRevision`).
 *
 * <b>Was als Nächstes kommt</b> — eine feste Liste, jede Wahl erklärbar (`whyText`):
 * <code>
 *   Sposób      random (eine Zahl Karten) · once (alle einmal) · levels (Stufen) · temporal (nach der Kenntnis:
 *               was sich verwischt zuerst, dann Neues; was falsch war, bleibt im Stapel)
 *   Kolejność   general (das Allgemeine zuerst — die Ebenen der Kolejność nauki) · text (wie im Quelltext) ·
 *               date (nach dem Datum) · random · given (wie die Auswahl sie gibt) · due (was fällig ist, zuerst)
 *   Wybór       next (streng die nächste) · weighted (zufällig, öfter, was schwächer sitzt und länger wartet)
 * </code>
 *
 * <b>Der Lauf ist eine reine Zustandsmaschine</b>: `start`, dann `answer` je Antwort, jeder Schritt gibt einen neuen
 * Zustand — mit dem Zustand jeder Karte, Schritt für Schritt nachgeführt (`knowness.ts`, `step`). Der Zufall hat
 * einen Samen — derselbe Same, dieselbe Folge —, damit ein Lauf sich nach einem Neuladen fortsetzen lässt und die
 * Prüfung reproduzierbar ist.
 */

import { hashOf, rngOf, type Card } from './cardBasics';
import type { TextRule } from './check';
import { evaluate, paletteOf, type Graph, type GraphEdge, type GraphNode, type NodeKind, type Port } from './graph';
import { gateFor, gateHolds, gauge, gaugeFromMarks, waitsFor, CARD_REF, type CardGate, type Gauge, type RelSource, withFlows } from './knowing';
import { DEFAULT_SPACING, gradeOf, KNOWN, knownessAt, levelOf, levelOfKnowness, levelOfState, shareOf, snapshotOfState, stateOf, step, type CardState, type Dependency, type Level, type Mark, type Snapshot, type Spacing } from './knowness';
import { checkCardFor, impliedOf, type ImpliedResult, type ImpliedSetup, type ImpliedVerdict } from './implied';
import { readCondition, type Condition, type FlowFacts } from './logic';
import { cardEntities, cardLevel, prerequisiteGraph, type PrerequisiteGraph } from './prerequisites';
import { fieldsOf, labelOf, valuesOf, type Entity, type Lookup } from './schema';
import { pick, runSteps, STEP_WORDS, type SelectContext, type Step } from './selection';
import { appLang, t, tFor, texts, type Lang, type T } from '../core/i18n';
import { orderByPlace } from './structure';
import { reviewable, type ReviewScope } from './worldmap/wmState';
import { isObject, str } from '../core/jsonKit';
import { groupMarks, oneEach, ownLast, pickVariant, type OwnLast } from './variants';

/* -- Was durch den Auswahlgraphen fliesst ----------------------------------------- */

/** Bedingungen einer Karte: Alternativen (LUB — mehrere Wege), je eine Liste (I). Fehlt eine Karte: keine. */
type Alternatives = readonly (readonly Condition[])[];

interface CardFlow {
  readonly cards: readonly Card[];
  /** 2026-10-30 — was „Filtr znajomości" den Karten mitgibt; es gilt im Lauf, Karte für Karte. */
  readonly when: ReadonlyMap<string, Alternatives>;
}

export interface RevisionContext {
  /** Alle Karten der Bibliothek. */
  readonly cards: readonly Card[];
  /** Die Arten eines Eintrags. */
  readonly kindsOf: (entity: string) => readonly string[];
  /** Die Einträge einer Sammlung (gespeicherter Filter oder Liste). */
  readonly collection: (id: string) => ReadonlySet<string> | undefined;
  readonly marks: (key: string) => readonly Mark[];
  readonly now: number;
  /** 2026-10-22 — aus welcher Bibliothek oder Baza wiedzy ein Eintrag kommt (für „Rodzaj … z …"). */
  readonly from?: (entity: string) => string | undefined;
  /** 2026-10-22 (Schritt 9) — die Auswahl, die ein Widok auch benutzt (`selection.ts`); fehlt sie, lassen die Schritte alles durch. */
  readonly select?: SelectContext;
  /** 2026-10-27 — die Abhängigkeiten (Ustawienia und Felder „Najpierw trzeba znać"): die Reihenfolge des Lernens. */
  readonly deps?: readonly Dependency[];
  /** 2026-10-30 — die Schritte eines gespeicherten Widoku (Quelle „Widok"). */
  readonly viewSteps?: (id: string) => readonly Step[] | undefined;
  /** 2026-11-03 (G) — die Erzählungen des Lernenden (die Bedingung „Przebieg" in „filter.when"). */
  readonly flows?: ReadonlyMap<string, FlowFacts>;
  /** 2026-11-04 (Prompt 15) — die Abstände, die für diesen Lernenden gelten (`spacingFor`); fehlt es: die Vorgabe. */
  readonly spacing?: Spacing;
}

const num = (v: unknown, fallback: number): number => (typeof v === 'number' && Number.isFinite(v) ? v : fallback);
const lines = (v: unknown): string[] => (Array.isArray(v) ? v.map((x) => str(x).trim()).filter((x) => x !== '') : typeof v === 'string' ? v.split('\n').map((x) => x.trim()).filter((x) => x !== '') : []);

const NO_WHEN: ReadonlyMap<string, Alternatives> = new Map();

const flowsAt = (inputs: Readonly<Record<string, readonly unknown[]>>, port: string): CardFlow[] =>
  (inputs[port] ?? []).filter((v): v is CardFlow => isObject(v) && Array.isArray((v as { cards?: unknown }).cards))
    .map((v) => (v.when instanceof Map ? v : { cards: v.cards, when: NO_WHEN }));

/** Vereinigt, ohne doppelte Karten: eine Karte, die auf einem Weg ohne Bedingung kommt, hat keine; sonst gilt jeder ihrer Wege. */
function merge(flows: readonly CardFlow[]): CardFlow {
  const seen = new Set<string>();
  const cards: Card[] = [];
  const when = new Map<string, (readonly Condition[])[]>();
  const free = new Set<string>();
  for (const flow of flows) {
    for (const card of flow.cards) {
      if (!seen.has(card.key)) { seen.add(card.key); cards.push(card); }
      const alts = flow.when.get(card.key);
      if (alts === undefined) free.add(card.key);
      else when.set(card.key, [...(when.get(card.key) ?? []), ...alts]);
    }
  }
  for (const key of free) when.delete(key);
  return { cards, when };
}

const port = (id: string, label: string, many = false, type = 'cards'): Port => ({ id, label, type, many });

/** Der Eintrag einer Karte — ein Pytanie ist selbst einer. */
const entityOfCard = (c: Card): string => c.entity ?? c.question;
type Kind = NodeKind<RevisionContext>;
const out = (cards: readonly Card[]) => ({ cards: { cards, when: NO_WHEN } satisfies CardFlow });

const ALL: Kind = {
  type: 'source.all', get label() { return t('cogitaEditRevision.kind.sourceAll.label'); }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceAll.says'); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ ctx }) => out(ctx.cards)
};

const BY_KIND: Kind = {
  type: 'source.kind', get label() { return t('cogitaEditRevision.kind.sourceKind.label'); }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceKind.says'); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, ctx }) => {
    const from = str(config.from);
    return out(ctx.cards.filter((c) => c.entity !== undefined && ctx.kindsOf(c.entity).includes(str(config.kind))
      && (from === '' || ctx.from?.(c.entity) === from)));
  }
};

const BY_COLLECTION: Kind = {
  type: 'source.collection', get label() { return t('cogitaEditRevision.kind.sourceCollection.label'); }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceCollection.says'); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, ctx }) => {
    const members = ctx.collection(str(config.collection));
    if (members === undefined) throw new Error(t('cogitaEditRevision.error.noCollection'));
    return out(ctx.cards.filter((c) => c.entity !== undefined && members.has(c.entity)));
  }
};

/* 2026-10-23 (Schritt 5) — die Quelle „Temat" gibt es nicht mehr (keine Themen); ein alter Knoten sagt es (`graph.ts`, RETIRED_NODES). */

const BY_LIST: Kind = {
  type: 'source.list', get label() { return t('cogitaEditRevision.kind.sourceList.label'); }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceList.says'); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, ctx }) => {
    const ids = new Set(lines(config.ids));
    return out(ctx.cards.filter((c) => ids.has(c.question) || (c.entity !== undefined && ids.has(c.entity))));
  }
};

/** 2026-10-22 (Schritt 11) — eine Powtórka aus einem Eintrag: die Karten dessen, worauf er verweist (ein Kazanie: Cytaty, Komentarze, Słowa). */
const BY_FROM: Kind = {
  type: 'source.from', get label() { return STEP_WORDS['source.from'].label; }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceFrom.says', { step: STEP_WORDS['source.from'].says }); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, ctx }) => {
    if (ctx.select === undefined) return out([]);
    const ids = pick(ctx.select, { type: 'source.from', config }, null);
    return out(ctx.cards.filter((c) => ids.has(entityOfCard(c))));
  }
};

/** Die Kenntnis beim Planen (für Schritte eines Widoku, die sie schon vorher brauchen) — einmal je Kontext gerechnet. */
const planned = new WeakMap<RevisionContext, Gauge>();
const knowingAt = (ctx: RevisionContext): Gauge => {
  let g = planned.get(ctx);
  if (g === undefined) { g = withFlows(gaugeFromMarks(ctx.cards, ctx.marks, ctx.deps ?? [], ctx.now, undefined, ctx.spacing), ctx.flows); planned.set(ctx, g); }
  return g;
};

/**
 * 2026-10-30 — EIN WIDOK ALS QUELLE: die Karten der Einträge, die er zeigt — er entscheidet, was in Frage kommt, die
 * Powtórka wählt daraus. Seine „Filtry znajomości" am Ende gelten im Lauf, Karte für Karte (wie ein Knoten „Filtr
 * znajomości"); einer weiter vorn wählt mit der Kenntnis von jetzt.
 */
const BY_VIEW: Kind = {
  type: 'source.view', get label() { return t('cogitaEditRevision.kind.sourceView.label'); }, get group() { return t('cogitaEditRevision.group.sources'); },
  get says() { return t('cogitaEditRevision.kind.sourceView.says'); },
  ports: () => ({ inputs: [], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, ctx }) => {
    const steps = ctx.viewSteps?.(str(config.view));
    if (steps === undefined) throw new Error(t('cogitaEditRevision.error.noView'));
    if (ctx.select === undefined) return out([]);
    let cut = steps.length;
    while (cut > 0 && steps[cut - 1].type === 'filter.when') cut -= 1;
    const { ids } = runSteps({ ...ctx.select, knowing: knowingAt(ctx) }, steps.slice(0, cut));
    const set = new Set(ids);
    const cards = ctx.cards.filter((c) => set.has(entityOfCard(c)));
    const conditions = steps.slice(cut).map((s) => readCondition(s.config.when)).filter((c): c is Condition => c !== null);
    if (conditions.length === 0) return out(cards);
    return { cards: { cards, when: new Map(cards.map((c) => [c.key, [conditions]])) } satisfies CardFlow };
  }
};

const FILTER: Kind = {
  type: 'filter', get label() { return t('cogitaEditRevision.kind.filter.label'); }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.filter.says'); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => {
    const flow = merge(flowsAt(inputs, 'cards'));
    const templates = new Set(lines(config.templates));
    const directions = new Set(lines(config.directions));
    const forms = new Set(lines(config.forms));
    const levels = new Set(lines(config.levels));
    const dueOnly = config.dueOnly === true;
    const cards = flow.cards.filter((c) => {
      if (templates.size > 0 && (c.template === undefined || !templates.has(c.template))) return false;
      if (directions.size > 0 && !directions.has(c.direction)) return false;
      if (forms.size > 0 && !forms.has(c.answer.form)) return false;
      const marks = ctx.marks(c.key);
      if (levels.size > 0 && !levels.has(levelOf(marks, ctx.now, ctx.spacing))) return false;
      if (dueOnly) {
        const state = stateOf(marks, ctx.spacing);
        if (state !== null && state.at + state.interval > ctx.now) return false;
      }
      return true;
    });
    return { cards: { cards, when: flow.when } satisfies CardFlow };
  }
};

/**
 * EIN SCHRITT DER AUSWAHL über die Einträge der Karten (2026-10-22, Schritt 9): „Filtr wpisów" behält die Karten,
 * deren Eintrag die Regel erfüllt; „Idź po…" nimmt die Karten der erreichten Einträge (aus allen Karten) — mit
 * „Zostaw też wyjściowe" (`keep`) dazu die, von denen er ausging (mit ihren Bedingungen). „Idź po kolejności nauki"
 * geht von allem aus, was eine Karte prüft (ein Pytanie auch von „O czym"), und nimmt jede Karte über das Erreichte.
 */
function throughEntities(ctx: RevisionContext, flow: CardFlow, step: Step): CardFlow {
  if (ctx.select === undefined) return flow;
  if (step.type === 'filter.rule') {
    const kept = pick(ctx.select, step, new Set(flow.cards.map(entityOfCard)));
    return { cards: flow.cards.filter((c) => kept.has(entityOfCard(c))), when: flow.when };
  }
  const learning = step.type === 'learning';
  const input = new Set(learning ? flow.cards.flatMap(cardEntities) : flow.cards.map(entityOfCard));
  const reached = pick(ctx.select, { type: step.type, config: { ...step.config, keep: false } }, input);
  const fresh = ctx.cards.filter((c) => (learning ? cardEntities(c).some((id) => reached.has(id)) : reached.has(entityOfCard(c))));
  return step.config.keep === true ? merge([flow, { cards: fresh, when: NO_WHEN }]) : { cards: fresh, when: NO_WHEN };
}

const FOLLOW: Kind = {
  type: 'follow', get label() { return STEP_WORDS.follow.label; }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.through.says', { step: STEP_WORDS.follow.says }); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => ({ cards: throughEntities(ctx, merge(flowsAt(inputs, 'cards')), { type: 'follow', config }) })
};

/* 2026-10-25 (Wywód) — dieselbe Struktur wie in „Wpisy": die Karten der Schritte unter (oder über) diesen Einträgen. */
const STRUCTURE: Kind = {
  type: 'structure', get label() { return STEP_WORDS.structure.label; }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.through.says', { step: STEP_WORDS.structure.says }); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => ({ cards: throughEntities(ctx, merge(flowsAt(inputs, 'cards')), { type: 'structure', config }) })
};

/* 2026-10-30 — die Grundlagen dazu: was vorher zu können ist (die frühere Hälfte „holt Grundlagen" von „Najpierw podstawy"). */
const LEARNING: Kind = {
  type: 'learning', get label() { return STEP_WORDS.learning.label; }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.learning.says', { step: STEP_WORDS.learning.says }); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => ({ cards: throughEntities(ctx, merge(flowsAt(inputs, 'cards')), { type: 'learning', config }) })
};

const FILTER_RULE: Kind = {
  type: 'filter.rule', get label() { return t('cogitaEditRevision.kind.filterRule.label'); }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.filterRule.says', { step: STEP_WORDS['filter.rule'].says }); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => ({ cards: throughEntities(ctx, merge(flowsAt(inputs, 'cards')), { type: 'filter.rule', config }) })
};

/** 2026-10-30 — DIE BEDINGUNG geht mit den Karten zum „Sposób pytania" und gilt im Lauf (die Kenntnis von jetzt). */
const FILTER_WHEN: Kind = {
  type: 'filter.when', get label() { return STEP_WORDS['filter.when'].label; }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.filterWhen.says', { step: STEP_WORDS['filter.when'].says }); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs }) => {
    const flow = merge(flowsAt(inputs, 'cards'));
    const condition = readCondition(config.when);
    if (condition === null) return { cards: flow };
    const when = new Map<string, Alternatives>();
    for (const card of flow.cards) when.set(card.key, (flow.when.get(card.key) ?? [[]]).map((all) => [...all, condition]));
    return { cards: { cards: flow.cards, when } satisfies CardFlow };
  }
};

/**
 * 2026-11-05 (Prompt 23, C2) — EINE STICHPROBE JE THEMA als Schritt: aus jedem Thema bis zu `perTopic` zufällige Karten (je
 * Tag dieselbe Probe — der Plan wird beim Öffnen neu gerechnet). Mit „Razem" zusammen: z. B. alle Karten der Lücken und
 * dazu eine Probe der übrigen Themen („Uzupełnij luki").
 */
const SAMPLE: Kind = {
  type: 'sample', get label() { return t('cogitaEditRevision.kind.sample.label'); }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.sample.says'); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ config, inputs, ctx }) => {
    const flow = merge(flowsAt(inputs, 'cards'));
    const n = Math.max(1, Math.min(50, Math.round(num(config.perTopic, 2))));
    const kept = sampleByTopic(flow.cards, n, `day:${Math.floor(ctx.now / 86_400_000)}`);
    const keys = new Set(kept.map((c) => c.key));
    return { cards: { cards: kept, when: new Map([...flow.when].filter(([k]) => keys.has(k))) } satisfies CardFlow };
  }
};

const UNION: Kind = {
  type: 'union', get label() { return t('cogitaEditRevision.kind.union.label'); }, get group() { return t('cogitaEditRevision.group.narrow'); },
  get says() { return t('cogitaEditRevision.kind.union.says'); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('cards', t('cogitaEditRevision.port.cards'))] }),
  run: ({ inputs }) => ({ cards: merge(flowsAt(inputs, 'cards')) })
};

export const MODES = ['random', 'once', 'levels', 'temporal'] as const;
type Mode = (typeof MODES)[number];

export const MODE_LABEL: Record<Mode, string> = texts({
  random: 'cogitaEditRevision.modeLabel.random',
  once: 'cogitaEditRevision.modeLabel.once',
  levels: 'cogitaEditRevision.modeLabel.levels',
  temporal: 'cogitaEditRevision.modeLabel.temporal'
});

/** 2026-10-30 — w jakiej kolejności: stała lista, każda do wyjaśnienia uczącemu się. */
export const ORDERS = ['general', 'text', 'date', 'random', 'given', 'due'] as const;
type Order = (typeof ORDERS)[number];

export const ORDER_LABEL: Record<Order, string> = texts({
  general: 'cogitaEditRevision.orderLabel.general',
  text: 'cogitaEditRevision.orderLabel.text',
  date: 'cogitaEditRevision.orderLabel.date',
  random: 'cogitaEditRevision.orderLabel.random',
  given: 'cogitaEditRevision.orderLabel.given',
  due: 'cogitaEditRevision.orderLabel.due'
});

/**
 * 2026-10-30 — którą kartę ze stosu: ściśle następną albo losowo, częściej słabsze i dłużej czekające.
 * 2026-11-05 (Prompt 23, C2) — `sample`: aus jedem Thema nur `perTopic` zufällige Karten (eine Stichprobe — „Uzupełnij luki"
 * prüft so auch Themen, deren Kernfrage richtig war), dann streng die nächste.
 */
export const PICKS = ['next', 'weighted', 'sample'] as const;
type PickMode = (typeof PICKS)[number];

export const PICK_LABEL: Record<PickMode, string> = texts({
  next: 'cogitaEditRevision.pickLabel.next',
  weighted: 'cogitaEditRevision.pickLabel.weighted',
  sample: 'cogitaEditRevision.pickLabel.sample'
});

export interface Plan {
  readonly cards: readonly Card[];
  readonly mode: Mode;
  /** `random`: ile kart. */
  readonly count: number;
  /** `levels`, `temporal`: ile kart naraz w stosie. */
  readonly stackSize: number;
  /** `levels`: ile poziomów. */
  readonly levels: number;
  /** Od jakiej poprawności (0–1) odpowiedź liczy się jako dobra dla poziomów. */
  readonly minCorrectness: number;
  /** 2026-10-30 — kolejność (w stosie: kolejność nowych kart). */
  readonly order: Order;
  /** 2026-10-30 — wybór ze stosu. */
  readonly pick: PickMode;
  /** 2026-11-05 (Prompt 23, C2) — `pick: "sample"`: ile kart z każdego tematu (domyślnie 2). */
  readonly perTopic?: number;
  /**
   * 2026-11-01 — `temporal`: gdy nic nie jest do powtórki i nic nieznanego nie zostało, stos dobiera ze znanych te,
   * które się zna najsłabiej („na zapas”) — lauf się nie kończy sam. `false` („endWhenDone”): koniec.
   */
  readonly ahead: boolean;
  /**
   * 2026-11-21 (Eigentümer: „was in den nächsten drei Minuten fällig wird, gleich mitfragen — eine zu Ende gebrachte Wiederholung ist
   * wirklich zu Ende") — `temporal`: eine Karte, die in diesem Lauf noch nicht gefragt wurde, kommt schon dann in den Stapel, wenn sie
   * innerhalb dieser Spanne (ms) fällig wird; was während des Laufs fällig wird, kommt ebenso dazu. Gefragtes zählt wie bisher.
   */
  readonly horizon?: number;
  /** 2026-10-30 — warunki kart (z „Filtra znajomości") z rozwiązanymi relacjami — liczą się także bez internetu. */
  readonly when?: Readonly<Record<string, CardGate>>;
  /** 2026-10-30 — miejsce karty dla „jak w tekście” i „według daty” (liczone przy planowaniu). */
  readonly rank?: Readonly<Record<string, number>>;
  /** Co powtórka zmienia w surowości szablonu [D5]. */
  readonly rule?: Partial<TextRule>;
}

/** Die Einstellung eines „Sposób pytania" — ohne Kolejność: im Stapel das Allgemeine zuerst, sonst zufällig (wie bisher). */
export function readPlan(cards: readonly Card[], config: Readonly<Record<string, unknown>>, extra: { readonly when?: Readonly<Record<string, CardGate>>; readonly rank?: Readonly<Record<string, number>> } = {}): Plan {
  const mode = (MODES as readonly string[]).includes(str(config.mode)) ? (str(config.mode) as Mode) : 'temporal';
  const order: Order = (ORDERS as readonly string[]).includes(str(config.order)) ? (str(config.order) as Order) : mode === 'levels' || mode === 'temporal' ? 'general' : 'random';
  /* 2026-11-05 (Prompt 23, C2) — bekannte Werte; ein unbekannter fällt auf die Vorgabe (der Import warnt: `planWarnings`). */
  const pickMode: PickMode = (PICKS as readonly string[]).includes(str(config.pick)) ? (str(config.pick) as PickMode) : 'weighted';
  const rule = isObject(config.rule) ? (config.rule as Partial<TextRule>) : undefined;
  const when = extra.when ?? (isObject(config.when) ? (config.when as Record<string, CardGate>) : undefined);
  const rank = extra.rank ?? (isObject(config.rank) ? (config.rank as Record<string, number>) : undefined);
  return {
    cards,
    mode,
    count: Math.max(1, Math.round(num(config.count, 20))),
    stackSize: Math.max(1, Math.round(num(config.stackSize, 20))),
    levels: Math.max(1, Math.min(20, Math.round(num(config.levels, 5)))),
    minCorrectness: Math.max(0, Math.min(1, num(config.minCorrectness, 1))),
    order,
    pick: pickMode,
    ...(pickMode === 'sample' ? { perTopic: Math.max(1, Math.min(50, Math.round(num(config.perTopic, 2)))) } : {}),
    ahead: mode === 'temporal' && config.endWhenDone !== true,
    ...(mode === 'temporal' && num(config.horizon, 0) > 0 ? { horizon: Math.min(3_600_000, num(config.horizon, 0)) } : {}),
    ...(when === undefined || Object.keys(when).length === 0 ? {} : { when }),
    ...(rank === undefined ? {} : { rank }),
    ...(rule !== undefined ? { rule } : {})
  };
}

const NO_LOOK: Lookup = { kind: () => undefined, entity: () => undefined };

/** 2026-11-05 (Prompt 23, C2) — das Thema einer Karte: was sie prüft („O czym"), sonst ihr Eintrag. */
export const topicsOfCard = (c: Card): readonly string[] => (c.about !== undefined && c.about.length > 0 ? c.about : [c.entity ?? c.question]);

/**
 * 2026-11-05 (Prompt 23, C2) — EINE STICHPROBE JE THEMA: aus den Karten jedes Themas (`topicsOfCard`, das erste) bis zu `n`
 * zufällige — mit dem Samen `seed` (derselbe Lauf, dieselbe Probe). Die Reihenfolge der übrigen bleibt.
 */
export function sampleByTopic(cards: readonly Card[], n: number, seed: string): Card[] {
  const groups = new Map<string, Card[]>();
  for (const c of cards) { const t = topicsOfCard(c)[0] ?? c.key; const list = groups.get(t); if (list === undefined) groups.set(t, [c]); else list.push(c); }
  const keep = new Set<string>();
  for (const [t, list] of groups) {
    const ranked = list.map((c) => ({ c, r: parseInt(hashOf(`${seed}|${t}|${c.key}`), 16) })).sort((a, b) => a.r - b.r);
    for (const x of ranked.slice(0, Math.max(1, n))) keep.add(x.c.key);
  }
  return cards.filter((c) => keep.has(c.key));
}

/** 2026-11-05 (Prompt 23, C3) — je Thema seine Kernfragen (einmal je Kartensatz gerechnet). */
const CORE_MEMO = new WeakMap<readonly Card[], Map<string, string[]>>();
export function coreIndex(cards: readonly Card[]): ReadonlyMap<string, readonly string[]> {
  const had = CORE_MEMO.get(cards);
  if (had !== undefined) return had;
  const out = new Map<string, string[]>();
  for (const c of cards) if (c.core === true) for (const t of c.about ?? []) { const list = out.get(t); if (list === undefined) out.set(t, [c.question]); else if (!list.includes(c.question)) list.push(c.question); }
  CORE_MEMO.set(cards, out);
  return out;
}

/** Woraus die Beziehungen beim Planen kommen: die Einträge, die Reihenfolge des Lernens, welche Einträge Karten haben. */
function relSourceFor(ctx: RevisionContext): RelSource {
  const askable = new Set(ctx.cards.flatMap(cardEntities));
  /* 2026-11-03 — die Karten je Eintrag einmal gesammelt: `chain` fragt nach jedem Eintrag einer langen Kette. */
  let byEntity: Map<string, string[]> | null = null;
  const cardsOf = (id: string): readonly string[] => {
    if (byEntity === null) {
      byEntity = new Map();
      for (const c of ctx.cards) for (const e of cardEntities(c)) { const list = byEntity.get(e); if (list === undefined) byEntity.set(e, [c.key]); else list.push(c.key); }
    }
    return byEntity.get(id) ?? [];
  };
  return {
    entity: ctx.select?.entity ?? (() => undefined),
    look: ctx.select?.look ?? NO_LOOK,
    ...(ctx.select === undefined ? {} : { pointing: ctx.select.pointing }),
    graph: prerequisiteGraph(ctx.deps ?? []),
    askable: (id) => askable.has(id),
    cardsOf,
    /* 2026-11-03 — `rel: "chain"` zählt nur schon beantwortete Karten (`knowing.ts`). */
    answered: (key) => ctx.marks(key).length > 0,
    /* 2026-11-05 (Prompt 23, C3) — `rel: "core"`: die Kernfragen eines Themas. */
    coreOf: (id) => coreIndex(ctx.cards).get(id) ?? []
  };
}

/** Ein Datum als Zahl (Jahre, Monate, Tage) — vor Chr. negativ. */
function yearsOf(v: unknown): number | null {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  if (typeof v !== 'string') return null;
  const m = /^\s*(-?\d{1,6})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(v);
  if (m === null) return null;
  return Number(m[1]) + (m[2] === undefined ? 0 : (Number(m[2]) - 1) / 12) + (m[3] === undefined ? 0 : (Number(m[3]) - 1) / 372);
}

/** Das früheste Datum eines Eintrags: aus seinen Feldern „data" und „zakres dat". */
function dateOf(entity: Entity | undefined, look: Lookup): number | null {
  if (entity === undefined) return null;
  let best: number | null = null;
  const take = (n: number | null) => { if (n !== null && (best === null || n < best)) best = n; };
  for (const f of fieldsOf(entity, look)) {
    if (f.type !== 'date' && f.type !== 'range') continue;
    for (const v of valuesOf(entity, f)) {
      if (f.type === 'date') { take(yearsOf(v.value)); continue; }
      const segments = isObject(v.value) && Array.isArray(v.value.segments) ? v.value.segments : [];
      for (const s of segments) if (isObject(s)) take(yearsOf(s.from));
    }
  }
  return best;
}

/** Der Platz jeder Karte für „jak w tekście" (die Stelle im Werk) und „według daty". */
function ranksFor(cards: readonly Card[], order: 'text' | 'date', ctx: RevisionContext): Record<string, number> {
  const look = ctx.select?.look ?? NO_LOOK;
  const entity = ctx.select?.entity ?? (() => undefined);
  const ids = [...new Set(cards.map(entityOfCard))];
  const at = new Map<string, number>();
  if (order === 'text') {
    orderByPlace(ids.map((id) => ({ id })), { entity, look }, { label: (e) => labelOf(e, look) }).forEach((id, i) => at.set(id, i));
  } else {
    const dated = ids.map((id, i) => ({ id, d: dateOf(entity(id), look), i }));
    dated.sort((a, b) => (a.d === null ? 1 : 0) - (b.d === null ? 1 : 0) || (a.d ?? 0) - (b.d ?? 0) || a.i - b.i).forEach((x, i) => at.set(x.id, i));
  }
  const out: Record<string, number> = {};
  for (const c of cards) out[c.key] = at.get(entityOfCard(c)) ?? Number.MAX_SAFE_INTEGER;
  return out;
}

const STRATEGY: Kind = {
  type: 'strategy', get label() { return t('cogitaEditRevision.kind.strategy.label'); }, get group() { return t('cogitaEditRevision.group.mode'); },
  get says() { return t('cogitaEditRevision.kind.strategy.says'); },
  ports: () => ({ inputs: [port('cards', t('cogitaEditRevision.port.cards'), true)], outputs: [port('plan', t('cogitaEditRevision.port.plan'), false, 'plan')] }),
  run: ({ config, inputs, ctx }) => {
    const flow = merge(flowsAt(inputs, 'cards'));
    /* Bedingungen und Ränge kommen aus dem Graphen, nie aus der Einstellung des Knotens. */
    const own = { ...config, when: undefined, rank: undefined };
    const base = readPlan(flow.cards, own);
    let when: Record<string, CardGate> | undefined;
    if (flow.when.size > 0) {
      const src = relSourceFor(ctx);
      when = {};
      for (const card of flow.cards) {
        const alts = flow.when.get(card.key);
        if (alts !== undefined) when[card.key] = gateFor(card, alts, src);
      }
    }
    const rank = base.order === 'text' || base.order === 'date' ? ranksFor(flow.cards, base.order, ctx) : undefined;
    return { plan: readPlan(flow.cards, own, { ...(when === undefined ? {} : { when }), ...(rank === undefined ? {} : { rank }) }) };
  }
};

export const REVISION_PALETTE = paletteOf<RevisionContext>('revision', [ALL, BY_KIND, BY_COLLECTION, BY_LIST, BY_FROM, BY_VIEW, FILTER, FOLLOW, STRUCTURE, LEARNING, FILTER_RULE, FILTER_WHEN, SAMPLE, UNION, STRATEGY]);

/**
 * 2026-10-30 — EIN ALTER KNOTEN „Najpierw podstawy" (`gate`) aus den allgemeinen Schritten, die dasselbe tun: „Idź po
 * kolejności nauki" (die Grundlagen dazu, ausser mit `"pull": false`), „Filtr znajomości" (was vorher kommt, sitzt
 * ab dem Schwellenwert) — und im „Sposób pytania" das Allgemeine zuerst (ausser „jak przychodzą"). Beim Lesen, im
 * Editor, beim Import und Export: gespeichert wird die neue Gestalt.
 */
export function migrateRevision(graph: Graph): Graph {
  const gates = graph.nodes.filter((n) => n.type === 'gate');
  if (gates.length === 0) return graph;
  let nodes: GraphNode[] = graph.nodes.filter((n) => n.type !== 'gate');
  let edges: GraphEdge[] = [...graph.edges];
  for (const g of gates) {
    const pull = g.config.pull !== false;
    const whenId = `${g.id}-znajomosc`;
    const learnId = `${g.id}-podstawy`;
    if (pull) nodes = nodes.map((n) => (n.x > g.x ? { ...n, x: n.x + 230 } : n));
    /* 2026-11-01 — ohne eigene Schwelle: „poznane" (was vorher kommt, ist gewusst — fällig oder nicht). */
    const threshold = num(g.config.threshold, KNOWN);
    const condition = threshold === KNOWN ? { type: 'knowness', rel: 'before', band: 'learned' } : { type: 'knowness', rel: 'before', op: 'ge', than: Math.max(0, threshold) };
    nodes.push(...(pull ? [{ id: learnId, type: 'learning', x: g.x, y: g.y, config: { dir: 'before', keep: true } }] : []),
      { id: whenId, type: 'filter.when', x: g.x + (pull ? 230 : 0), y: g.y, config: { when: condition } });
    edges = edges.map((e) => (e.to === g.id ? { ...e, to: pull ? learnId : whenId } : e.from === g.id ? { ...e, from: whenId } : e));
    if (pull) edges.push({ id: `${g.id}-e`, from: learnId, out: 'cards', to: whenId, in: 'cards' });
  }
  nodes = nodes.map((n) => (n.type === 'strategy' && n.config.order !== 'given' ? { ...n, config: { ...n.config, order: 'general' } } : n));
  return { ...graph, nodes, edges };
}

/** Der Plan einer Wiederholung aus ihrem Graphen — genau ein „Sposób pytania". */
export async function planOf(raw: Graph, ctx: RevisionContext): Promise<{ plan: Plan | null; problems: string[] }> {
  const graph = migrateRevision(raw);
  const strategies = graph.nodes.filter((n) => n.type === 'strategy');
  if (strategies.length !== 1) return { plan: null, problems: [strategies.length === 0 ? t('cogitaEditRevision.error.noStrategy') : t('cogitaEditRevision.error.oneStrategy')] };
  const result = await evaluate(graph, REVISION_PALETTE, ctx);
  const id = strategies[0].id;
  const error = result.errors.get(id);
  if (error !== undefined) return { plan: null, problems: [...new Set([...result.errors.values()])] };
  const plan = result.outputs.get(id)?.plan as Plan | undefined;
  return plan === undefined ? { plan: null, problems: [t('cogitaEditRevision.error.noPlan')] } : { plan, problems: [] };
}

/* -- Der Lauf ---------------------------------------------------------------------- */

/** 2026-10-30 — WARUM DIESE KARTE: was der Lernende darüber lesen kann (`whyText`). */
interface Why {
  /**
   * queue — die nächste der festen Folge; fresh — neu; again — in diesem Lauf eben falsch; 2026-11-01 nach den Bändern:
   * weak — do powtórki (ihre Zeit ist da); missed — zuletzt (in einem früheren Lauf) falsch; forgotten — vergessen;
   * ahead — znana, „na zapas" (nichts anderes mehr da).
   */
  /** 2026-12-04 (Mitgewusst) — 'check': Nachprüfung der Grundlage nach einem Fehler oben; 'spot': Stichprobe einer mitgewussten Karte. */
  readonly reason: 'queue' | 'fresh' | 'weak' | 'again' | 'missed' | 'forgotten' | 'ahead' | 'spacer' | 'check' | 'spot';
  readonly order: Order;
  readonly pick: PickMode;
  /** Die Ebene der Kolejność nauki (0 = podstawy) — nur bei „najpierw ogólne" in einer Baza mit einer Reihenfolge. */
  readonly level: number | null;
  /** Wie gut die Karte sass, als sie gewählt wurde — `null`: nie gefragt. */
  readonly knowness: number | null;
  readonly due: number | null;
  /** Unter wie vielen sie gewählt wurde. */
  readonly among: number;
}

export interface Session {
  readonly plan: Plan;
  readonly seed: string;
  /** Wie viele Antworten dieser Lauf schon hat. */
  readonly step: number;
  /** Die Folge (`random`, `once`). */
  readonly queue: readonly string[];
  /** Der Stapel (`levels`, `temporal`). */
  readonly active: readonly string[];
  readonly asked: ReadonlySet<string>;
  readonly levels: ReadonlyMap<string, number>;
  readonly wrongSinceCorrect: ReadonlySet<string>;
  /** 2026-10-30 — der Zustand der in diesem Lauf beantworteten Karten, Schritt für Schritt nachgeführt. */
  readonly states: ReadonlyMap<string, CardState>;
  /** Die Karte, die gerade gefragt wird — `null`: fertig. */
  readonly current: string | null;
  /** 2026-10-30 — warum gerade sie. */
  readonly why: Why | null;
}

export interface Start {
  readonly plan: Plan;
  /** Alle Karten — die Kenntnis eines Eintrags rechnet über alle seine Karten, nicht nur die des Plans. */
  readonly all: readonly Card[];
  readonly marks: (key: string) => readonly Mark[];
  readonly deps: readonly Dependency[];
  readonly now: number;
  readonly seed: string;
  /** Stufen aus früheren Läufen (`levels`). */
  readonly levelsBefore?: ReadonlyMap<string, number>;
  /** 2026-11-04 (Prompt 15) — die Abstände, die für diesen Lernenden gelten; fehlt es: die Vorgabe. */
  readonly spacing?: Spacing;
  /**
   * 2026-11-09 (Weltkarte, Korrektur 5) — mit Stufen: welche Karten wiederholt werden dürfen (`worldmap/wmReview.ts`); `null`:
   * alle (wie bisher). Nur für Wiederholungen — ein Lauf zum Lernen oder Üben reicht nichts.
   */
  readonly review?: ReviewScope | null;
  /**
   * 2026-12-04 — MITGEWUSST (`implied.ts`, `impliedOfBase`): was der Lernende durch das kennt, was darauf aufbaut, wird nicht
   * genommen (ausser als Stichprobe). `null`/fehlt: wie bisher.
   */
  readonly implied?: ImpliedSetup | null;
  /**
   * 2026-12-26 — what the question of a card itself names as its base (`implied.ts` `namedBasics`): after a wrong answer ONE extra
   * question comes from there, if the learner has already met it. Missing, or an empty list: no extra question.
   */
  readonly names?: (card: Card) => readonly string[];
}

interface Internal extends Session {
  readonly all: readonly Card[];
  readonly fallback: (key: string) => readonly Mark[];
  readonly deps: readonly Dependency[];
  /** Die Reihenfolge des Lernens als Graph: die Ebenen für „najpierw ogólne". */
  readonly graph: PrerequisiteGraph;
  /** Gerechnetes, das sich im Lauf nicht ändert: die Karten des Plans (ohne doppelte), ihre Stelle, Ebene und der Zufall je Karte. */
  readonly fixed: Fixed;
  /** 2026-11-04 (Prompt 15) — die Abstände dieses Lernenden: jeder Schritt im Lauf rechnet mit ihnen. */
  readonly spacing: Spacing;
  /** 2026-12-04 — Mitgewusst (`null`: aus). */
  readonly implied: ImpliedSetup | null;
  /** 2026-12-26 — what a question names as its base (the source of the extra question). */
  readonly names: ((card: Card) => readonly string[]) | null;
  /** 2026-12-04 — die Nachprüfung, die als Nächstes kommt (nach einem Fehler oben). */
  readonly checking?: string;
  /** 2026-12-06 (Fassungen) — die eigenen Antworten jeder Karte (nicht die der Gruppe): welche Fassung gefragt wird. */
  readonly ownMarks: (key: string) => readonly Mark[];
  /** 2026-12-06 (Fassungen) — die letzte eigene Antwort je Fassung aus DIESEM Lauf. */
  readonly own: ReadonlyMap<string, OwnLast>;
  /** 2026-12-19 (Pomiń) — how often each unit was skipped in this run (`skip`). */
  readonly skipped?: ReadonlyMap<string, number>;
  /** 2026-12-19 (Pomiń) — skipped once: comes back only when nothing else is left in the stack/queue. */
  readonly later?: ReadonlySet<string>;
  /** 2026-12-19 (Pomiń) — skipped twice: left this run (not asked, not counted). */
  readonly dropped?: ReadonlySet<string>;
  /** 2026-12-19 (Pomiń) — the shown variants that were skipped (another variant of the group comes first when the unit returns). */
  readonly passed?: ReadonlySet<string>;
}

interface Fixed {
  readonly unique: readonly Card[];
  readonly byKey: ReadonlyMap<string, Card>;
  readonly index: ReadonlyMap<string, number>;
  readonly level: (key: string) => number;
  readonly tie: (key: string) => number;
  /** Der Zustand aus den gespeicherten Antworten, einmal je Karte abgespielt. */
  readonly stored: Map<string, CardState | null>;
  /**
   * 2026-11-09 (Weltkarte) — keine Wiederholung: schon gelernt (beim Beginn des Laufs) und zu keinem eroberten Ort gehörig.
   * Neues bleibt — Lernen ist keine Wiederholung; einmal beim Beginn bestimmt, damit eine eben falsch beantwortete Karte im
   * Lauf wiederkommt.
   */
  readonly blocked: ReadonlySet<string>;
  /**
   * 2026-12-06 (Fassungen, `variants.ts`) — der Vertreter jeder Einheit (eine Gruppe: ihre erste Fassung im Plan): Stapel, Folge, Stufen und
   * Zustände des Laufs stehen unter ihm; `members` je Vertreter die Fassungen, unter denen gewählt wird, wenn die Einheit dran ist.
   */
  readonly canon: ReadonlyMap<string, string>;
  readonly members: ReadonlyMap<string, readonly string[]>;
  /** 2026-12-04 — das Mitgewusste, gemerkt je Stand der Antworten dieses Laufs (`s.states`). */
  impliedMemo: { readonly states: ReadonlyMap<string, CardState>; readonly result: ImpliedResult } | null;
}

const rngAt = (seed: string, step: number) => rngOf(`${seed}#${step}`);

/** 2026-12-06 (Fassungen) — der Vertreter der Einheit einer Karte (ohne Gruppe: sie selbst). */
const canonOf = (s: Internal, key: string): string => s.fixed.canon.get(key) ?? key;

/**
 * 2026-12-06 (Fassungen) — WAS GEZEIGT WIRD, wenn die Einheit `key` dran ist: die am wenigsten gekonnte Fassung nach ihren eigenen
 * Antworten (`pickVariant`; Gleichstand: der Zufall dieses Laufs); eine in diesem Lauf schon gezeigte Fassung erst, wenn keine andere
 * bleibt. Ohne Gruppe: die Karte selbst.
 */
function shownOf(s: Internal, key: string | null): string | null {
  if (key === null) return null;
  const members = s.fixed.members.get(key);
  if (members === undefined || members.length < 2) return key;
  return pickVariant(members, (k) => s.own.get(k) ?? ownLast(s.ownMarks(k)), (k) => s.fixed.tie(`${k}#${s.step}`), new Set([...s.own.keys(), ...(s.passed ?? [])])) ?? key;
}

/** Der Zustand einer Karte jetzt: aus diesem Lauf — sonst aus den gespeicherten Antworten. In einer Gruppe: der der Gruppe. */
function stateIn(s: Internal, key0: string): CardState | null {
  const key = canonOf(s, key0);
  const own = s.states.get(key);
  if (own !== undefined) return own;
  if (!s.fixed.stored.has(key)) s.fixed.stored.set(key, stateOf(s.fallback(key), s.spacing));
  return s.fixed.stored.get(key) ?? null;
}

const gaugeIn = (s: Internal, now: number): Gauge => gauge(s.all, (key) => stateIn(s, key), s.deps, now, s.graph);

/** 2026-12-04 (Mitgewusst) — das Urteil über eine Karte jetzt (`null`: nicht mitgewusst, oder aus). Neu gerechnet nach jeder Antwort. */
function impliedIn(s: Internal, key: string, now: number): ImpliedVerdict | null {
  if (s.implied === null) return null;
  let memo = s.fixed.impliedMemo;
  if (memo === null || memo.states !== s.states) {
    memo = { states: s.states, result: impliedOf(s.all, (k) => stateIn(s, k), s.graph, s.implied, now) };
    s.fixed.impliedMemo = memo;
  }
  return memo.result.cards.get(key) ?? null;
}

/** Was jetzt in Frage kommt: die Karten des Plans, deren Bedingungen gelten (und die wiederholt werden dürfen, `reviewable`). */
function eligible(s: Internal, now: number): Card[] {
  const when = s.plan.when;
  /* 2026-12-19 (Pomiń) — a unit skipped twice has left this run. */
  const open = (c: Card) => !s.fixed.blocked.has(c.key) && s.dropped?.has(c.key) !== true;
  /* 2026-12-04 (Mitgewusst) — was der Lernende durch das kennt, was darauf aufbaut, kommt nicht (eine Stichprobe doch). */
  const asked = (c: Card) => open(c) && impliedIn(s, c.key, now) !== 'skip';
  if (when === undefined) return s.fixed.unique.filter(asked);
  const g = gaugeIn(s, now);
  return s.fixed.unique.filter((c) => { if (!asked(c)) return false; const gate = when[c.key]; return gate === undefined || gateHolds(gate, g); });
}

const cmp = (a: number, b: number): number => (a === b ? 0 : a < b ? -1 : 1);

/** Der Rang einer Karte in der gewählten Kolejność (kleiner zuerst), mit dem Gleichstand dahinter. */
function rankOf(s: Internal, key: string, now: number): readonly [number, number] {
  const f = s.fixed;
  const index = f.index.get(key) ?? Number.MAX_SAFE_INTEGER;
  switch (s.plan.order) {
    case 'general': return [f.level(key), f.tie(key)];
    case 'text':
    case 'date': return [s.plan.rank?.[key] ?? Number.MAX_SAFE_INTEGER, index];
    case 'due': { const st = stateIn(s, key); return [st === null ? Number.NEGATIVE_INFINITY : st.at + st.interval - now, index]; }
    case 'random': return [f.tie(key), index];
    default: return [index, 0];
  }
}

function ordered(s: Internal, keys: readonly string[], now: number): string[] {
  const ranked = keys.map((key) => ({ key, r: rankOf(s, key, now) }));
  ranked.sort((a, b) => cmp(a.r[0], b.r[0]) || cmp(a.r[1], b.r[1]));
  return ranked.map((x) => x.key);
}

/**
 * DER STAPEL NACH DEN DREI BÄNDERN (2026-11-01, fest — `knowness.ts`). Ein freier Platz nimmt zuerst, was DO POWTÓRKI
 * ist — das am wenigsten Gewusste zuerst —, dann aus NIEZNANE (neue, zuletzt falsche, vergessene) in der Kolejność der
 * Powtórka, und erst wenn beides aufgebraucht ist, aus ZNANE das am wenigsten Gewusste („na zapas", `plan.ahead`).
 * Vorher stand alles unter 1 in einem Haufen, das Schwächste zuerst: lange Vergessenes kam vor dem, was gerade fällig
 * ist, und das Fällige wurde darüber selbst vergessen.
 */
function fillTemporal(s: Internal, active: readonly string[], now: number): string[] {
  const out = active.slice();
  const taken = new Set(out);
  type Ranked = { key: string; k: number; r: readonly [number, number] };
  const due: Ranked[] = [];
  const unknown: string[] = [];
  const known: Ranked[] = [];
  /* 2026-12-19 (Pomiń) — skipped once: after everything due or unknown, before „na zapas”. */
  const deferred: string[] = [];
  for (const card of eligible(s, now)) {
    if (taken.has(card.key)) continue;
    const st = stateIn(s, card.key);
    /* 2026-11-21 — noch nicht Gefragtes: wie es in `horizon` stünde (was gleich fällig wird, kommt jetzt). */
    const when = s.plan.horizon !== undefined && !s.asked.has(card.key) ? now + s.plan.horizon : now;
    const k = st === null ? 0 : knownessAt(st, when);
    const level = st === null ? 'unseen' : levelOfKnowness(k);
    if (level !== 'known' && s.later?.has(card.key) === true) deferred.push(card.key);
    else if (level === 'unseen') unknown.push(card.key);
    else (level === 'learning' ? due : known).push({ key: card.key, k, r: rankOf(s, card.key, now) });
  }
  const weakest = (a: Ranked, b: Ranked) => a.k - b.k || cmp(a.r[0], b.r[0]) || cmp(a.r[1], b.r[1]);
  const fill = (keys: readonly string[]) => {
    for (const one of keys) {
      if (out.length >= s.plan.stackSize) break;
      out.push(one);
    }
  };
  fill(due.sort(weakest).map((d) => d.key));
  fill(ordered(s, unknown, now));
  if (out.length === 0) fill(ordered(s, deferred, now));
  /* Ist noch Platz, war beides aufgebraucht. */
  if (s.plan.ahead) fill(known.sort(weakest).map((d) => d.key));
  return out;
}

/**
 * Füllt den Stapel nach Stufen: die niedrigste zuerst, bei gleicher Stufe das noch nicht Gefragte, dann die
 * Kolejność. Was in DIESEM Lauf die höchste Stufe erreicht hat, kommt nicht zurück — so endet ein Lauf.
 */
function fillLevels(s: Internal, active: readonly string[], levels: ReadonlyMap<string, number>, asked: ReadonlySet<string>, now: number): string[] {
  const out = active.slice();
  const taken = new Set(out);
  const pool = eligible(s, now).filter((c) => !taken.has(c.key) && !(asked.has(c.key) && (levels.get(c.key) ?? 1) >= s.plan.levels));
  const ranked = pool
    .map((c) => ({ key: c.key, level: levels.get(c.key) ?? 1, asked: asked.has(c.key) ? 1 : 0, r: rankOf(s, c.key, now) }))
    .sort((a, b) => a.level - b.level || a.asked - b.asked || cmp(a.r[0], b.r[0]) || cmp(a.r[1], b.r[1]));
  /* 2026-12-19 (Pomiń) — skipped once: only when the stack would otherwise be empty. */
  const now0 = ranked.filter((x) => s.later?.has(x.key) !== true);
  for (const one of out.length === 0 && now0.length === 0 ? ranked : now0) {
    if (out.length >= s.plan.stackSize) break;
    out.push(one.key);
  }
  return out;
}

const DAY = 86_400_000;

/** Wie stark eine Karte im Stapel zieht: was schwächer sitzt und länger wartet, öfter; neu wie halb gekonnt. */
function weightOf(s: Internal, key: string, now: number): number {
  const st = stateIn(s, key);
  if (st === null) return 1.5;
  const overdue = Math.max(0, now - (st.at + st.interval)) / DAY;
  return 0.5 + 2 * (1 - shareOf(knownessAt(st, now))) + Math.min(2, overdue);
}

/**
 * 2026-11-04 (Prompt 10) — EIN PRZERYWNIK: bliebe nur die eben gefragte Karte, kommt zuerst eine gekonnte dazwischen —
 * vom selben Thema, sonst aus dem Plan, sonst irgendeine gekonnte. `null`: es gibt keine (dann eben dieselbe).
 */
function spacerFor(s: Internal, previous: string, now: number): string | null {
  const prev = s.fixed.byKey.get(previous);
  const topics = new Set(prev === undefined ? [] : cardEntities(prev).filter((e) => e !== (prev.entity ?? prev.question)));
  /* 2026-11-09 (Weltkarte) — ein Przerywnik ist eine Wiederholung: nur, was wiederholt werden darf. */
  const known = (k: string) => k !== previous && !s.fixed.blocked.has(k) && s.dropped?.has(k) !== true && !s.wrongSinceCorrect.has(k) && levelOfState(stateIn(s, k), now) === 'known';
  const all = [...s.fixed.byKey.values()];
  return all.find((c) => known(c.key) && cardEntities(c).some((e) => topics.has(e)))?.key
    ?? s.fixed.unique.find((c) => known(c.key))?.key
    ?? all.find((c) => known(c.key))?.key
    ?? null;
}

/**
 * Die nächste Karte aus dem Stapel — nicht dieselbe wie eben, wenn es eine andere gibt. Bei „najpierw ogólne" kommen
 * NEUE Karten nur aus der niedrigsten Ebene, auf der im Stapel noch neue liegen; schon gefragte (was falsch war, was
 * sich verwischt) stehen daneben — sonst hielte eine allgemeine Karte, die nicht sitzen will, alles Freigegebene
 * dahinter für immer auf. Dann streng die nächste nach der Kolejność — oder zufällig, gewogen.
 */
function pickFrom(s: Internal, active: readonly string[], previous: string | null, now: number, rng: () => number): { key: string | null; among: number; spacer?: true } {
  if (active.length === 0) return { key: null, among: 0 };
  const others = active.filter((k) => k !== previous);
  /* Nie dwa razy z rzędu to samo pytanie: zostało tylko to, na które właśnie była odpowiedź — najpierw przerywnik. */
  if (others.length === 0 && previous !== null && s.wrongSinceCorrect.has(previous)) {
    const sp = spacerFor(s, previous, now);
    if (sp !== null) return { key: sp, among: 1, spacer: true };
  }
  let from = others.length > 0 ? others : active.slice();
  /*
   * 2026-11-01 — was „na zapas" (znane) im Stapel liegt, kommt erst, wenn sonst nichts im Stapel ist. Eine Karte, die in
   * diesem Lauf nicht ganz richtig war, bleibt gefragt, auch wenn ihre Kenntnis schon über 1 liegt (teilweise richtig).
   */
  if (s.plan.ahead) {
    const needed = from.filter((k) => s.wrongSinceCorrect.has(k) || levelOfState(stateIn(s, k), now) !== 'known');
    if (needed.length > 0) from = needed;
    else {
      /* Nur noch Gewusstes: das am wenigsten Gewusste zuerst — nicht die Kolejność (sonst immer dieselben vorn). */
      const k = (key: string) => knownessAt(stateIn(s, key), now);
      return { key: from.slice().sort((a, b) => k(a) - k(b) || cmp(rankOf(s, a, now)[0], rankOf(s, b, now)[0]))[0], among: from.length };
    }
  }
  if (s.plan.order === 'general' && s.graph.edges.length > 0) {
    const fresh = from.filter((k) => stateIn(s, k) === null);
    if (fresh.length > 0) {
      const low = Math.min(...fresh.map(s.fixed.level));
      from = from.filter((k) => stateIn(s, k) !== null || s.fixed.level(k) === low);
    }
  }
  /*
   * 2026-11-01 — NICHT ZWEIMAL DIESELBE FRAGE HINTEREINANDER: die Karten eines Eintrags (die Paare einer langen Liste,
   * die Fragen einer Vorlage zu einem Eintrag) kommen nicht gleich nacheinander, wenn etwas anderes bereitliegt. Eine
   * bewusst gesetzte Folge (wie gegeben, nach Text, nach Datum — streng die nächste) bleibt, wie sie ist.
   */
  const sequence = s.plan.pick === 'next' && (s.plan.order === 'given' || s.plan.order === 'text' || s.plan.order === 'date');
  if (previous !== null && !sequence) {
    const familyOf = (k: string): string => s.fixed.byKey.get(k)?.entity ?? k;
    const was = familyOf(previous);
    const apart = from.filter((k) => familyOf(k) !== was);
    if (apart.length > 0) from = apart;
  }
  if (s.plan.pick === 'next' || s.plan.pick === 'sample') return { key: s.plan.order === 'random' ? from[0] : ordered(s, from, now)[0], among: from.length };
  const weights = from.map((k) => weightOf(s, k, now));
  let r = rng() * weights.reduce((sum, w) => sum + w, 0);
  for (let i = 0; i < from.length; i += 1) {
    r -= weights[i];
    if (r <= 0) return { key: from[i], among: from.length };
  }
  return { key: from[from.length - 1], among: from.length };
}

function whyOf(s: Internal, key: string | null, among: number, now: number, queue: boolean, spacer = false): Why | null {
  if (key === null) return null;
  const st = stateIn(s, key);
  const level = levelOfState(st, now);
  const reason: Why['reason'] = spacer ? 'spacer' : s.checking !== undefined && s.checking === canonOf(s, key) ? 'check' : impliedIn(s, key, now) === 'spot' ? 'spot' : queue ? 'queue' : s.wrongSinceCorrect.has(key) ? 'again' : st === null ? 'fresh'
    : level === 'known' ? 'ahead' : level === 'learning' ? 'weak' : gradeOf(st.q) === 'wrong' ? 'missed' : 'forgotten';
  return {
    reason, order: s.plan.order, pick: s.plan.pick,
    level: s.plan.order === 'general' && s.graph.edges.length > 0 ? s.fixed.level(key) : null,
    knowness: st === null ? null : knownessAt(st, now),
    due: st === null ? null : st.at + st.interval,
    among
  };
}

const seal = (s: Internal): Session => s;

export function start(input: Start): Session {
  const graph = prerequisiteGraph(input.deps);
  /* Ohne doppelte Karten (die erste gilt) — mit einer Menge, nicht quadratisch: ein Plan kann Tausende Karten haben. */
  const all0: Card[] = [];
  const seen = new Set<string>();
  for (const c of input.plan.cards) if (!seen.has(c.key)) { seen.add(c.key); all0.push(c); }
  /* 2026-11-05 (Prompt 23, C2) — eine Stichprobe je Thema (`pick: "sample"`), gezogen mit dem Zufall dieses Laufs. */
  /*
   * 2026-12-06 (Fassungen, `variants.ts`) — EINE EINHEIT JE GRUPPE: der Plan zählt eine Gruppe einmal (ihr Vertreter: die erste Fassung im
   * Plan); welche Fassung gezeigt wird, entscheidet sich erst, wenn sie dran ist (`shownOf`).
   */
  const sampled = input.plan.pick === 'sample' ? sampleByTopic(all0, input.plan.perTopic ?? 2, input.seed) : all0;
  const unique = oneEach(sampled);
  const canon = new Map<string, string>();
  const members = new Map<string, string[]>();
  const firstOfUnit = new Map<string, string>();
  for (const c of unique) if (c.group !== undefined) firstOfUnit.set(c.group, c.key);
  const planKeys = new Set(all0.map((c) => c.key));
  for (const c of [...all0, ...input.all]) {
    if (c.group === undefined) continue;
    if (!firstOfUnit.has(c.group)) firstOfUnit.set(c.group, c.key);
    const head = firstOfUnit.get(c.group)!;
    canon.set(c.key, head);
    const list = members.get(head);
    /* Gezeigt werden nur Fassungen aus dem Plan (eine Powtórka, die nur einige Fragen nimmt, zeigt keine anderen). */
    const inPlan = planKeys.has(c.key);
    if (list === undefined) members.set(head, inPlan ? [c.key] : []); else if (inPlan && !list.includes(c.key)) list.push(c.key);
  }
  const marks = canon.size === 0 ? input.marks : groupMarks([...all0, ...input.all], input.marks);
  const byKey = new Map<string, Card>();
  for (const c of [...unique, ...input.all]) if (!byKey.has(c.key)) byKey.set(c.key, c);
  const levelMemo = new Map<string, number>();
  const tieMemo = new Map<string, number>();
  const blocked = new Set<string>();
  if (input.review != null) for (const k of byKey.keys()) if (!reviewable(k, input.review) && marks(k).length > 0) blocked.add(canon.get(k) ?? k);
  const fixed: Fixed = {
    unique, byKey, blocked,
    index: new Map(unique.map((c, i) => [c.key, i])),
    level: (key) => {
      let at = levelMemo.get(key);
      if (at === undefined) { const c = byKey.get(key); at = c === undefined ? 0 : cardLevel(c, graph); levelMemo.set(key, at); }
      return at;
    },
    tie: (key) => {
      let t = tieMemo.get(key);
      if (t === undefined) { t = parseInt(hashOf(`${input.seed}|${key}`), 16) / 4294967296; tieMemo.set(key, t); }
      return t;
    },
    stored: new Map(),
    canon, members,
    impliedMemo: null
  };
  const base: Internal = {
    plan: input.plan, seed: input.seed, step: 0, queue: [], active: [], asked: new Set(),
    levels: new Map(input.levelsBefore ?? []), wrongSinceCorrect: new Set(), states: new Map(), current: null, why: null,
    all: input.all, fallback: marks, deps: input.deps, graph, fixed, spacing: input.spacing ?? DEFAULT_SPACING, implied: input.implied ?? null, names: input.names ?? null,
    ownMarks: input.marks, own: new Map()
  };
  const rng = rngAt(input.seed, 0);

  if (input.plan.mode === 'random' || input.plan.mode === 'once') {
    const keys = ordered(base, eligible(base, input.now).map((c) => c.key), input.now);
    const queue = input.plan.mode === 'random' ? keys.slice(0, input.plan.count) : keys;
    const first = queue[0] ?? null;
    return seal({ ...base, queue: queue.slice(1), current: shownOf(base, first), why: whyOf(base, first, queue.length, input.now, true) });
  }

  const active = input.plan.mode === 'levels'
    ? fillLevels(base, [], base.levels, base.asked, input.now)
    : fillTemporal(base, [], input.now);
  const next = pickFrom(base, active, null, input.now, rng);
  return seal({ ...base, active, current: shownOf(base, next.key), why: whyOf(base, next.key, next.among, input.now, false) });
}

interface Answered {
  readonly session: Session;
  /** Was für die beantwortete Karte gespeichert wird (COGITA.md §7). */
  readonly snapshot: Snapshot | null;
}

/** 2026-11-01 — eine Antwort, die auf derselben Karte für eine andere Karte mitgegeben wurde (ein Paar einer langen Liste). */
interface AlsoAnswered {
  readonly key: string;
  readonly correctness: number;
}

/**
 * EINE ANTWORT auf die aktuelle Karte. `correctness` ist die Teilrichtigkeit der Prüfung (0–1); als „richtig" für die
 * Stufen und den Stapel gilt sie ab `plan.minCorrectness`. Der Zustand der Karte geht EINEN Schritt weiter.
 * 2026-11-01 — `also`: was dieselbe Antwort über andere Karten sagt (die anderen gezeigten Paare, gleiche Fakten — `answerEvidence`) —
 * jede geht ebenfalls einen Schritt weiter; was dabei richtig war, verlässt den Stapel (und die Folge), was falsch war,
 * kommt wie jede schwache Karte wieder. Gezählt wird im Lauf nur die gefragte Karte.
 */
export function answer(session: Session, correctness: number, at: number, also: readonly AlsoAnswered[] = []): Answered {
  const s0 = session as Internal;
  const shown = s0.current;
  if (shown === null) return { session, snapshot: null };
  /* 2026-12-06 (Fassungen) — die gezeigte Fassung bekommt die Antwort; der Lauf führt ihre Einheit (den Vertreter). */
  const card = s0.fixed.byKey.get(shown);
  const key = canonOf(s0, shown);
  const q = Math.max(0, Math.min(1, correctness));
  const own = new Map(s0.own);
  own.set(shown, { at, wrong: gradeOf(q) === 'wrong' });
  const s: Internal = { ...s0, own };
  if (s.why?.reason === 'spacer' && q >= s.plan.minCorrectness - 1e-9) {
    const rngS = rngAt(s.seed, s.step + 0.5);
    const chosen = pickFrom(s, s.active, key, at, rngS);
    return { session: seal({ ...s, current: shownOf(s, chosen.key), why: whyOf(s, chosen.key, chosen.among, at, false, chosen.spacer === true) }), snapshot: null };
  }
  const state = step(stateIn(s, key), { at, correctness: q }, s.spacing);
  const states = new Map(s.states);
  states.set(key, state);
  const asked = new Set(s.asked);
  asked.add(key);
  const stepNo = s.step + 1;
  const rng = rngAt(s.seed, stepNo);
  const snapshot = card === undefined ? null : snapshotOfState(card.question, card.direction, state, at);
  const good = q >= s.plan.minCorrectness - 1e-9;
  const wrong = new Set(s.wrongSinceCorrect);
  if (good) wrong.delete(key); else wrong.add(key);
  const levels = new Map(s.levels);
  const raise = (k: string, right: boolean) => {
    const level = levels.get(k) ?? 1;
    levels.set(k, right ? (s.wrongSinceCorrect.has(k) ? 1 : Math.min(level + 1, s.plan.levels)) : 1);
  };
  raise(key, good);
  /* Was dieselbe Karte über andere sagte: jede ihren eigenen Schritt. */
  const settled = new Set<string>();
  const handled = new Set<string>([key]);
  for (const one0 of also) {
    if (!s.fixed.byKey.has(one0.key)) continue;
    /* Eine mitgezählte Antwort derselben Gruppe ist dieselbe Antwort (die Gruppe ging eben einen Schritt). */
    const oneKey = canonOf(s, one0.key);
    if (handled.has(oneKey)) continue;
    handled.add(oneKey);
    const oq = Math.max(0, Math.min(1, one0.correctness));
    states.set(oneKey, step(stateIn(s, oneKey), { at, correctness: oq }, s.spacing));
    asked.add(oneKey);
    const right = oq >= s.plan.minCorrectness - 1e-9;
    if (right) { wrong.delete(oneKey); settled.add(oneKey); } else wrong.add(oneKey);
    raise(oneKey, right);
  }
  /*
   * 2026-12-04 (Mitgewusst) — FALSCH OBEN straft die Grundlage nicht, prüft sie aber: EINE Karte kommt als Nächstes — die am
   * wenigsten gewusste; eine je falscher Antwort. 2026-12-26 — only from what the question itself names ("needs", "covers"), and
   * in a repetition only something already answered: nothing new is asked as a check.
   */
  const pending = new Set([...s.active, ...s.queue]);
  const checkCard = good || s.implied === null || s.names === null || card === undefined ? null
    : checkCardFor(card, s.names(card), [...s.fixed.byKey.values()], (k) => (canonOf(s, k) === key ? state : stateIn(s, k)), at, {
      metOnly: true,
      skip: (k) => canonOf(s, k) === key || s.fixed.blocked.has(canonOf(s, k)) || pending.has(canonOf(s, k)) || s.dropped?.has(canonOf(s, k)) === true
    });
  const check = checkCard === null ? null : { key: canonOf(s, checkCard.key) };
  const next: Internal = { ...s, step: stepNo, states, asked, wrongSinceCorrect: wrong, checking: check?.key, ...(s.later?.has(key) === true ? { later: new Set([...s.later].filter((k) => k !== key)) } : {}) };

  if (s.plan.mode === 'random') {
    const queue = [...(check === null ? [] : [check.key]), ...s.queue.filter((k) => !settled.has(k))];
    const first = queue[0] ?? null;
    return { session: seal({ ...next, current: shownOf(next, first), queue: queue.slice(1), why: whyOf(next, first, queue.length, at, true) }), snapshot };
  }
  if (s.plan.mode === 'once') {
    /* Was inzwischen in Frage kommt (eine Bedingung gilt jetzt), reiht sich nach der Kolejność ein. */
    const waitingNow = s.queue.filter((k) => !settled.has(k));
    const queued = new Set(waitingNow);
    const fresh = s.plan.when === undefined ? [] : eligible(next, at).map((c) => c.key).filter((k) => !asked.has(k) && !queued.has(k));
    const queue0 = fresh.length === 0 ? waitingNow : ordered(next, [...waitingNow, ...fresh], at);
    const queue = check === null ? queue0 : [check.key, ...queue0.filter((k) => k !== check.key)];
    const first = queue[0] ?? null;
    return { session: seal({ ...next, current: shownOf(next, first), queue: queue.slice(1), why: whyOf(next, first, queue.length, at, true) }), snapshot };
  }

  if (s.plan.mode === 'levels') {
    const kept = s.active.filter((k) => !(good && k === key) && !settled.has(k));
    const done: Internal = { ...next, levels };
    const active0 = good || kept.length < s.active.length ? fillLevels(done, kept, levels, asked, at) : kept;
    const active = check === null || active0.includes(check.key) ? active0 : [...active0, check.key];
    const chosen = check === null ? pickFrom(done, active, key, at, rng) : { key: check.key, among: 1 };
    return { session: seal({ ...done, active, current: shownOf(done, chosen.key), why: whyOf(done, chosen.key, chosen.among, at, false, chosen.spacer === true) }), snapshot };
  }

  /*
   * Nach dem Lauf entscheidet die Antwort selbst: was falsch war, bleibt im Stapel und kommt wieder; was richtig war,
   * geht und kommt zurück, wenn seine Kenntnis unter 1 gefallen ist. Neu Freigegebenes füllt den Platz.
   */
  const kept = s.active.filter((k) => !(good && k === key) && !settled.has(k));
  const active0 = fillTemporal(next, kept, at);
  const active = check === null || active0.includes(check.key) ? active0 : [...active0, check.key];
  const chosen = check === null ? pickFrom(next, active, key, at, rng) : { key: check.key, among: 1 };
  return { session: seal({ ...next, active, current: shownOf(next, chosen.key), why: whyOf(next, chosen.key, chosen.among, at, false, chosen.spacer === true) }), snapshot };
}

/**
 * 2026-12-19 (owner: "skip a question without any bad consequences") — WHAT A SKIP DOES TO A UNIT, the one rule for every run:
 * <code>
 *   first skip   → 'later': the question goes to the end of the run (queue: last; stack: only when nothing else is left)
 *   second skip  → 'leave': it leaves this run — not asked again, not counted (the run's total shrinks, its share is not hurt)
 * </code>
 * A skip is never an answer: nothing is recorded, no state, no level, no "wrong", no streak change.
 */
export const skipFate = (timesBefore: number): 'later' | 'leave' => (timesBefore < 1 ? 'later' : 'leave');

/**
 * 2026-12-19 — „POMIŃ” on the current card (before answering). `step` does not grow (it counts answers). A spacer that is skipped
 * simply leaves (it is a known card that only stood in between); so does the extra question after a mistake (2026-12-26). When the unit comes back, another variant of its group comes
 * first (`passed`, `shownOf`).
 */
export function skip(session: Session, at: number): Session {
  const s0 = session as Internal;
  const shown = s0.current;
  if (shown === null) return session;
  const key = canonOf(s0, shown);
  const before = s0.skipped?.get(key) ?? 0;
  /* 2026-12-26 (owner) — "Continue without this question": an extra question leaves without a trace (it may come later as itself). */
  const extra = s0.why?.reason === 'check';
  const skipped = new Map(s0.skipped ?? []);
  if (!extra) skipped.set(key, before + 1);
  const passed = new Set(s0.passed ?? []);
  passed.add(shown);
  const spacer = s0.why?.reason === 'spacer';
  const leave = spacer || extra || skipFate(before) === 'leave';
  const later = new Set(s0.later ?? []);
  const dropped = new Set(s0.dropped ?? []);
  if (leave) { later.delete(key); if (!spacer && !extra) dropped.add(key); } else later.add(key);
  const s: Internal = { ...s0, skipped, passed, later, dropped, checking: s0.checking === key ? undefined : s0.checking };
  if (s.plan.mode === 'random' || s.plan.mode === 'once') {
    const rest = s.queue.filter((k) => k !== key);
    const queue = leave ? rest : [...rest, key];
    const first = queue[0] ?? null;
    return seal({ ...s, current: shownOf(s, first), queue: queue.slice(1), why: whyOf(s, first, queue.length, at, true) });
  }
  const kept = s.active.filter((k) => k !== key);
  const active = s.plan.mode === 'levels' ? fillLevels(s, kept, s.levels, s.asked, at) : fillTemporal(s, kept, at);
  const chosen = pickFrom(s, active, key, at, rngAt(s.seed, s.step + 0.25 + 0.01 * (before + skipped.size)));
  return seal({ ...s, active, current: shownOf(s, chosen.key), why: whyOf(s, chosen.key, chosen.among, at, false, chosen.spacer === true) });
}

/** 2026-12-19 — how many questions this run skipped (each press of „Pomiń”). */
export const skippedIn = (session: Session): number => { let n = 0; for (const v of (session as Internal).skipped?.values() ?? []) n += v; return n; };

/** Eine Dauer, kurz: „5 min", „3 h", „2 dni". */
function span(ms: number, t: T): string {
  const min = Math.max(1, Math.round(ms / 60_000));
  if (min < 60) return t('cogitaEditRevision.span.min', { n: min });
  const h = Math.round(min / 60);
  if (h < 48) return t('cogitaEditRevision.span.h', { n: h });
  return t('cogitaEditRevision.span.days', { n: Math.round(h / 24) });
}

/**
 * 2026-10-31 — WARUM DIESE KARTE, kurz und menschlich (unter der Karte): „Nowa karta · poziom 2". Die ganze Erklärung —
 * nach welcher Ordnung, unter wie vielen, wie lange überfällig — gibt `whyDetail` (als Hinweis daneben).
 * 2026-12-26 — `lang`: the language of the screen that shows it (a run speaks the language of its base; without it: the app's).
 */
export function whyText(why: Why, _now: number, lang: Lang = appLang()): string {
  const t = tFor(lang);
  const level = why.level === null ? '' : why.level === 0 ? t('cogitaEditRevision.why.levelBasics') : t('cogitaEditRevision.why.level', { n: why.level + 1 });
  const pct = `${Math.round((why.knowness ?? 0) * 100)} %`;
  switch (why.reason) {
    case 'queue': return t('cogitaEditRevision.why.queue', { level });
    case 'fresh': return t('cogitaEditRevision.why.fresh', { level });
    case 'again': return t('cogitaEditRevision.why.again');
    case 'missed': return t('cogitaEditRevision.why.missed');
    case 'forgotten': return t('cogitaEditRevision.why.forgotten', { pct });
    case 'ahead': return t('cogitaEditRevision.why.ahead', { pct });
    case 'spacer': return t('cogitaEditRevision.why.spacer');
    case 'check': return t('cogitaEditRevision.why.check');
    case 'spot': return t('cogitaEditRevision.why.spot');
    default: return t('cogitaEditRevision.why.due', { pct });
  }
}

/** 2026-10-30 — WARUM DIESE KARTE, ganz: die Ordnung, die Ebene, unter wie vielen, wie lange überfällig. */
export function whyDetail(why: Why, now: number, lang: Lang = appLang()): string {
  const t = tFor(lang);
  const level = why.level === null ? '' : why.level === 0 ? t('cogitaEditRevision.whyDetail.levelBasics') : t('cogitaEditRevision.whyDetail.level', { n: why.level + 1 });
  const pickText = why.reason === 'queue' || why.among <= 1 ? ''
    : why.pick === 'weighted' ? t('cogitaEditRevision.whyDetail.pickWeighted', { n: why.among })
    : t('cogitaEditRevision.whyDetail.pickNext', { n: why.among });
  const pct = `${Math.round((why.knowness ?? 0) * 100)} %`;
  const late = why.due !== null && why.due <= now ? t('cogitaEditRevision.whyDetail.late', { span: span(now - why.due, t) }) : '';
  const order = t(`cogitaEditRevision.orderWhy.${why.order}`);
  switch (why.reason) {
    case 'queue': return t('cogitaEditRevision.whyDetail.queue', { order, level });
    case 'fresh': return t('cogitaEditRevision.whyDetail.fresh', { order, level, pick: pickText });
    case 'again': return t('cogitaEditRevision.whyDetail.again', { pick: pickText });
    case 'missed': return t('cogitaEditRevision.whyDetail.missed', { pick: pickText });
    case 'forgotten': return t('cogitaEditRevision.whyDetail.forgotten', { pct, late, pick: pickText });
    case 'ahead': return t('cogitaEditRevision.whyDetail.ahead', { pct, pick: pickText });
    case 'spacer': return t('cogitaEditRevision.whyDetail.spacer');
    case 'check': return t('cogitaEditRevision.whyDetail.check');
    case 'spot': return t('cogitaEditRevision.whyDetail.spot');
    default: return t('cogitaEditRevision.whyDetail.due', { pct, late, pick: pickText });
  }
}

/**
 * 2026-10-30 — WAS NOCH WARTET: Karten des Plans, die nicht gefragt wurden, weil ihre Bedingung (noch) nicht gilt —
 * die Einträge, die zuerst sitzen müssen (das Häufigste zuerst), und die übrigen Bedingungen. Für das Ende eines Laufs.
 */
export function waiting(session: Session, now: number): { readonly cards: number; readonly needs: readonly string[]; readonly conditions: readonly Condition[] } {
  const s = session as Internal;
  const when = s.plan.when;
  if (when === undefined) return { cards: 0, needs: [], conditions: [] };
  const g = gaugeIn(s, now);
  const count = new Map<string, number>();
  const conditions = new Map<string, Condition>();
  const shown = new Set([...s.active, ...s.queue, ...(s.current === null ? [] : [canonOf(s, s.current)]), ...(s.dropped ?? [])]);
  let cards = 0;
  for (const card of s.fixed.unique) {
    const gate = when[card.key];
    if (gate === undefined || s.asked.has(card.key) || shown.has(card.key) || gateHolds(gate, g)) continue;
    cards += 1;
    const by = waitsFor(gate, g);
    for (const id of by.ids) if (!id.startsWith(CARD_REF)) count.set(id, (count.get(id) ?? 0) + 1);
    for (const c of by.conditions) conditions.set(JSON.stringify(c), c);
  }
  return { cards, needs: [...count].sort((a, b) => b[1] - a[1]).map(([id]) => id), conditions: [...conditions.values()] };
}

/** Wie weit der Lauf ist. `total` gibt es nur bei fester Folge. */
export function progress(session: Session): { readonly answered: number; readonly total: number | null; readonly done: boolean } {
  const fixed = session.plan.mode === 'random' || session.plan.mode === 'once';
  return {
    answered: session.step,
    total: fixed ? session.step + session.queue.length + (session.current === null ? 0 : 1) : null,
    done: session.current === null
  };
}

/**
 * 2026-11-01 — WIE WEIT EINE LEKTION IST: „x z y kart" für einen Lauf, der von selbst endet — `temporal` mit
 * „Kończ, gdy nic nie czeka" (`endWhenDone`, also ohne „na zapas") und `levels`. `null`: ein Lauf mit fester Folge
 * (dort zählt `progress`) oder einer, der nie von selbst endet.
 *
 * <code>
 *   done    nicht im Stapel und erledigt: temporal — im Band „znane" (eine richtige Antwort, in diesem Lauf oder früher;
 *           der Lauf nimmt sie nicht mehr, bis sie wieder fällig wird); levels — gefragt und auf der höchsten Stufe
 *   held    nicht im Stapel, nicht erledigt und nicht wählbar: wartet auf eine Bedingung („Filtr znajomości"), die noch
 *           nicht gilt — gehört NICHT zu y; gilt sie im Lauf, kommt die Karte dazu (y wächst)
 *   total   alles andere: y = erledigt + was noch kommt (im Stapel oder wählbar)
 * </code>
 *
 * So steht der Balken genau dann am Ende, wenn der Lauf von selbst endet: dann ist der Stapel leer und nichts Wählbares
 * mehr fällig oder unbekannt — jede Karte ist erledigt oder wartet. Eine Karte, deren Zeit im Lauf wieder kommt
 * (15 Minuten nach der ersten richtigen Antwort), zählt wieder als offen: der Balken sagt, was jetzt gilt.
 */
export interface LessonProgress {
  readonly done: number;
  readonly total: number;
  readonly held: number;
}

const LESSON_MEMO = new WeakMap<Session, { readonly at: number; readonly value: LessonProgress }>();

export function lessonProgress(session: Session, now: number): LessonProgress | null {
  const s = session as Internal;
  const levels = s.plan.mode === 'levels';
  /* 2026-11-04 (Prompt 10) — jede Powtórka nach den Bändern zählt, was noch kommt (auch eine, die danach „na zapas" übt). */
  if (!levels && s.plan.mode !== 'temporal') return null;
  /* Die Wählbarkeit rechnet die Kenntnis aller Karten — einmal je Stand und halber Minute genügt. */
  const had = LESSON_MEMO.get(session);
  if (had !== undefined && Math.abs(now - had.at) < 30_000) return had.value;
  /* Ein Przerywnik zählt nicht mit (er ist gekonnt und kommt nur dazwischen). */
  const stack = new Set([...s.active, ...(s.current === null || s.why?.reason === 'spacer' ? [] : [canonOf(s, s.current)])]);
  const open = new Set(eligible(s, now).map((c) => c.key));
  let done = 0;
  let held = 0;
  let total = 0;
  for (const card of s.fixed.unique) {
    /* 2026-12-19 (Pomiń) — a unit that left the run is not counted at all (the share is not hurt). */
    if (s.dropped?.has(card.key) === true) continue;
    const inStack = stack.has(card.key);
    const settled = !inStack && (levels
      ? s.asked.has(card.key) && (s.levels.get(card.key) ?? 1) >= s.plan.levels
      : !s.wrongSinceCorrect.has(card.key) && levelOfState(stateIn(s, card.key), now) === 'known');
    if (settled) { done += 1; total += 1; continue; }
    if (!inStack && !open.has(card.key)) { held += 1; continue; }
    total += 1;
  }
  const value = { done, total, held };
  LESSON_MEMO.set(session, { at: now, value });
  return value;
}

/**
 * 2026-11-01 — ÜBEN, WAS NICHT SASS: ein Plan aus genau diesen Karten (`Ćwicz te jeszcze raz`). Stufen mit zwei
 * Stufen: eine Karte ist erledigt, wenn sie richtig beantwortet ist — falsch bleibt sie im Stapel, und nach einem Fehler
 * braucht sie zwei richtige Antworten (`answer`, „levels"). Nicht „nach der Kenntnis": eine Karte, die im Lauf erst
 * falsch und dann richtig war, ist jetzt „znana" — sie käme dort gar nicht.
 */
export function practicePlan(cards: readonly Card[]): Plan {
  return readPlan(cards, { mode: 'levels', levels: 2, stackSize: Math.max(1, cards.length), order: 'given', pick: 'next', minCorrectness: 1 });
}

/** Der Stand jeder Karte des Plans — für die Übersicht vor und nach dem Lauf. */
export function levelsOf(plan: Plan, marks: (key: string) => readonly Mark[], now: number, spacing: Spacing = DEFAULT_SPACING): Record<Level, number> {
  const out: Record<Level, number> = { unseen: 0, learning: 0, known: 0 };
  /* 2026-12-06 (Fassungen) — eine Gruppe zählt einmal, mit den Antworten der ganzen Gruppe. */
  const m = groupMarks(plan.cards, marks);
  for (const card of oneEach(plan.cards)) out[levelOf(m(card.key), now, spacing)] += 1;
  return out;
}

/**
 * 2026-12-19 (owner: „Powtórz (13)" opened a review that ended at once with „0 cards, all at 100 %") — WHY A RUN ASKED NOTHING
 * although some of its units still wait (below 100 %): left out as not reviewable (`blocked`, a tower that is not conquered for
 * the run's scope), known through what builds on them (`implied`), held by a condition (`waiting`) or skipped twice (`skipped`).
 * The reason with the most units wins. `null`: the run asked something, or nothing waits (then „all at 100 %" is true).
 */
export type EmptyReason = 'notReviewable' | 'implied' | 'waiting' | 'skipped';
export function emptyReason(session: Session, now: number): EmptyReason | null {
  const s = session as Internal;
  if (s.current !== null || s.asked.size > 0) return null;
  const n: Record<EmptyReason, number> = { notReviewable: 0, implied: 0, waiting: 0, skipped: 0 };
  const when = s.plan.when;
  const g = when === undefined ? null : gaugeIn(s, now);
  for (const c of s.fixed.unique) {
    const st = stateIn(s, c.key);
    if (st !== null && levelOfKnowness(knownessAt(st, now)) === 'known') continue;
    const gate = when?.[c.key];
    if (s.fixed.blocked.has(c.key)) n.notReviewable += 1;
    else if (s.dropped?.has(c.key) === true) n.skipped += 1;
    else if (impliedIn(s, c.key, now) === 'skip') n.implied += 1;
    else if (g !== null && gate !== undefined && !gateHolds(gate, g)) n.waiting += 1;
  }
  const best = (Object.keys(n) as EmptyReason[]).sort((a, b) => n[b] - n[a])[0];
  return n[best] > 0 ? best : null;
}
