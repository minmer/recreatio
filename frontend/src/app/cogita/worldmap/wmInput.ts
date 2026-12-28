/**
 * 2026-11-09 — VON DER BAZA ZUM EINGANG DER WELTKARTE: Einträge mit den Rollen ihrer Verweisfelder („prerequisite",
 * „part", „structure"), die Karten (eine Frage: worüber sie ist; eine Vorlage: ihr Eintrag), die Abläufe (Vorlagen
 * aufgelöst). Einmal je Stand der Baza und Kartensatz gerechnet.
 *
 * Eine Präsentation (`look: "scenes"`) hat ihren Graphen in ihrer Seite: sie kommt nur mit, wenn er gereicht wird
 * (`flows`); sonst bleibt sie aussen vor (statt als „Ablauf ohne Ort" gemeldet zu werden).
 */

import type { Card } from '../cardBasics';
import { readFlow, resolveFlow, type Flow } from '../flow';
import { readUse } from '../modeWords';
import { fieldsOf, labelOf, valuesOf } from '../schema';
import type { CogitaLibrary } from '../store';
import { episodeBindingsOf, isEpisodeFlow } from '../story/storyCore';
import type { ViewDoc } from '../views';
import { readBefore } from '../worlds/cut/before';
import type { WmCardInput, WmEntry, WmRef, WorldInput } from './wmTypes';

/**
 * Welche Arten Orte sind: die Quellen des Widoku (`source.kind`) — leer: abgeleitet (Entscheidung 1). Hier (und nicht in
 * `wmExport.ts`), damit die Regel der Wiederholungen (`wmReview.ts`) dieselben Orte nimmt wie die Karte, ohne die Gestalt zu laden.
 */
export const placeKindsOf = (view: Pick<ViewDoc, 'steps'>): string[] =>
  (view.steps ?? []).filter((s) => s.type === 'source.kind').map((s) => String((s.config as Record<string, unknown>).kind ?? '')).filter((k) => k !== '');

interface InputOptions {
  /** Die Arten der Orte, wenn der Widok sie nennt (`source.kind`). */
  readonly placeKinds?: readonly string[];
  /** Aufgelöste Präsentationen (Ablauf-Kennung → Ablauf mit Graph). */
  readonly flows?: ReadonlyMap<string, Flow>;
}

const MEMO = new WeakMap<object, { revision: number; cards: readonly Card[]; key: string; input: WorldInput }>();

/**
 * Die Abläufe einer Baza, Vorlagen aufgelöst; Präsentationen nur mit gereichtem Graphen. 2026-12-13 (Geschichten,
 * documentation/cogita-stories DESIGN.md §3) — OHNE die Abläufe der Odcinki (gebunden über `episode.flow` oder `"use": "episode"`):
 * sie sind keine Pfade eines Turms — keine Linie der Karte, kein Pfad einer Einheit, keine Eroberung, keine Pfad-Prüfungen.
 */
export function flowsOf(lib: CogitaLibrary, given?: ReadonlyMap<string, Flow>): Flow[] {
  const raw = lib.docs('flow').map((d) => readFlow(d.id, d.data));
  const byId = new Map(raw.map((f) => [f.id, f] as const));
  const bindings = episodeBindingsOf(lib);
  const out: Flow[] = [];
  for (const f of raw) {
    if (isEpisodeFlow(bindings, f.id)) continue;
    const resolved = given?.get(f.id) ?? resolveFlow(f, (id) => byId.get(id));
    if (resolved.presentation !== undefined && resolved.graph.nodes.length === 0) continue;
    out.push(resolved);
  }
  return out;
}

export function worldInputOf(lib: CogitaLibrary, cards: readonly Card[], opts: InputOptions = {}): WorldInput {
  const key = `${(opts.placeKinds ?? []).join(',')}|${opts.flows === undefined ? '' : [...opts.flows.keys()].join(',')}`;
  const had = MEMO.get(lib.store);
  if (had !== undefined && had.revision === lib.revision && had.cards === cards && had.key === key) return had.input;
  const look = lib.look;
  const entries: WmEntry[] = [];
  /* 2026-12-26 — what an addition needs in its home, written as a plain id, binds like "@@home:…" (`CogitaLibrary.intoHome`). */
  const into = lib.intoHome();
  for (const e of lib.learningEntities()) {
    const refs: WmRef[] = [];
    for (const f of fieldsOf(e, look)) {
      if (f.type !== 'ref') continue;
      for (const v of valuesOf(e, f)) {
        if (typeof v.value !== 'string' || v.value === '') continue;
        refs.push({
          field: f.key, to: into(v.value),
          ...(f.prerequisite === undefined ? {} : { prerequisite: f.prerequisite }),
          ...(f.part === undefined ? {} : { part: f.part }),
          ...(f.structure === undefined ? {} : { structure: f.structure }),
          ...(f.tag === undefined ? {} : { tag: f.tag })
        });
      }
    }
    /* 2026-11-22 (I4) — für wen die Folie oder Frage spielt (die Linien zählen nur, was der Modus spielt). */
    const use = readUse(e.data.use);
    entries.push({ id: e.id, kinds: e.kinds, label: labelOf(e, look), refs, ...(use === 'self' || use === 'lesson' ? { use } : {}) });
  }
  const byId = new Map(entries.map((e) => [e.id, e] as const));
  const wmCards: WmCardInput[] = [];
  for (const c of cards) {
    const fromTemplate = c.template !== undefined;
    const about = fromTemplate ? (c.entity === undefined ? [] : [c.entity]) : (c.about ?? []).filter((a) => a !== c.question);
    if (about.length === 0) continue;
    /* 2026-11-26 (Eigentümer) — eine Frage nur für den Unterricht (eine Abstimmung der Klasse) gehört in keinen Turm: weder in seine Läufe noch in seine Stufen. */
    /* 2026-12-26 — die Karten einer langen Liste (`"show"`) heissen `<Frage>:<Variante>`: gefragt ist immer die Frage selbst. */
    const own = byId.get(c.question) ?? byId.get(c.question.split(':')[0]!);
    if (own?.use === 'lesson') continue;
    wmCards.push({
      key: c.key, question: c.question, about, explain: c.explain,
      ...(fromTemplate ? { fromTemplate: true } : { needs: (own?.refs ?? []).filter((r) => r.field === 'needs').map((r) => r.to) }),
      ...(c.core === true ? { core: true } : {})
    });
  }
  const questionKinds = ['question', ...lib.refKinds.filter((k) => k.system === 'question').map((k) => k.id)];
  const before = readBefore(lib.settingsEntry()?.data);
  const input: WorldInput = lib.shapeWorld({
    entries, cards: wmCards, flows: flowsOf(lib, opts.flows),
    questionKinds: [...new Set(questionKinds)],
    ...(opts.placeKinds === undefined || opts.placeKinds.length === 0 ? {} : { placeKinds: opts.placeKinds }),
    dependencies: lib.settings().dependencies.filter((d) => d.kind === 'prerequisite' && d.proposed !== true).map((d) => ({ parent: d.parent, child: d.child })),
    ...(before === null ? {} : { before })
  });
  MEMO.set(lib.store, { revision: lib.revision, cards, key, input });
  return input;
}
