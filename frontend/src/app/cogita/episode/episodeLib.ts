/**
 * 2026-12-11 — EIN ODCINEK IN SEINER BAZA (ohne React): Verweise auflösen (eine Kennung, sonst ein bleibender Name `@…` eines
 * Imports), die Medien der Baza, und welche Fassung je Gruppe gefragt wird (`variantFor`, D12).
 */

import { lines, type Card } from '../cardBasics';
import { baseMembers } from '../layers/baseHelp';
import type { MarksOf } from '../layers/contextAsk';
import { groupKey, variantFor } from '../layers/contextAsk';
import { renamer } from '../learn';
import { ownLast, pickVariant } from '../variants';
import { NO_LINKS, readEpisode, readMediaDoc, type Episode, type Links, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { readFlow, type Flow } from '../flow';
import { longFileOf, stepSound } from '../story/listenModel';
import { episodeBindingsOf, flowStepLinks, lookupOfLib, mediaDocOf, shownSlideOf } from '../story/storyCore';
import { bareGroup, walkModel, type Timeline, type WalkModel } from './episodeModel';
import { isInteractionStep } from '../story/storyCore';

/** Ein Eintrag: seine Kennung, sonst der bleibende Name eines Imports (`@…`), sonst wie gegeben. */
export function entityRef(lib: CogitaLibrary, r: string): string {
  if (lib.entity(r) !== undefined) return r;
  return lib.byImportRef(r.replace(/^@/, ''), 'entity')?.id ?? r;
}

/** Ein Medium (Dokument `media`): seine Kennung, sonst sein bleibender Name. */
export function mediaRef(lib: CogitaLibrary, r: string): string {
  if (lib.docs('media').some((e) => e.id === r)) return r;
  return lib.byImportRef(r.replace(/^@/, ''), 'media')?.id ?? r;
}

const links = (lib: CogitaLibrary, l: Links): Links => ({ towers: l.towers.map((x) => entityRef(lib, x)), groups: l.groups.map(bareGroup), slides: l.slides.map((x) => entityRef(lib, x)) });

/** Das Odcinek mit aufgelösten Verweisen (Türme, Folien, Fragen, Medien) — die Gruppen ohne `group:`. */
export function resolveEpisode(lib: CogitaLibrary, e: Episode): Episode {
  return {
    ...e,
    towers: e.towers.map((x) => entityRef(lib, x)),
    ...(e.needs === undefined ? {} : { needs: e.needs.map((x) => entityRef(lib, x)) }),
    ...(e.introduces === undefined ? {} : { introduces: e.introduces.map((x) => entityRef(lib, x)) }),
    ...(e.media === undefined ? {} : { media: mediaRef(lib, e.media) }),
    segments: e.segments.map((s) => ({ ...s, ...(s.media === undefined ? {} : { media: mediaRef(lib, s.media) }), slides: s.slides.map((x) => entityRef(lib, x)), links: links(lib, s.links) })),
    markers: e.markers.map((m) => ({ ...m, links: links(lib, m.links) })),
    checkpoints: e.checkpoints.map((c) => (c.groups === undefined ? c : { ...c, groups: c.groups.map(bareGroup) })),
    questions: e.questions.map((q) => ({ ...q, question: entityRef(lib, q.question) }))
  };
}

/** Die Odcinki der Baza (gelesen, Verweise aufgelöst). */
export const episodesOf = (lib: CogitaLibrary): Episode[] => lib.docs('episode').map((d) => resolveEpisode(lib, readEpisode(d.id, d.data)));

/** Die Medien der Baza nach Kennung. */
export const mediaOf = (lib: CogitaLibrary): Map<string, MediaDoc> => new Map(lib.docs('media').map((d) => [d.id, readMediaDoc(d.id, d.data)] as const));

/** Die Dauer eines Mediums (für die Zeitleiste). */
export const durationIn = (media: ReadonlyMap<string, MediaDoc>) => (id: string): number | null => media.get(id)?.duration ?? null;

/** Eine Gruppe mit der Fassung, die gefragt wird. */
export interface Ask {
  readonly group: string;
  readonly card: Card;
}

/**
 * WAS GEFRAGT WIRD, je Gruppe in dieser Reihenfolge (D12): die eigene gebundene Fassung des Odcinek, sonst eine Basisfassung
 * (`pickVariant`); Gruppen ohne Fassung fallen weg. `shown`: in diesem Durchgang schon gezeigte Karten (kommen zuletzt).
 */
export function asksFor(lib: CogitaLibrary, cards: readonly Card[], bound: readonly Card[], groups: readonly string[], owner: string, learner?: MarksOf | null, shown?: ReadonlySet<string>): Ask[] {
  return groups.flatMap((group) => {
    const card = variantFor(lib, cards, bound, group, owner, learner ?? null, shown);
    return card === null ? [] : [{ group: bareGroup(group), card }];
  });
}

/** Die Karte einer an einem Zeitpunkt gestellten Frage: eine Basisfrage oder eine eigene gebundene (nie die eines anderen Besitzers). */
export function questionCard(cards: readonly Card[], bound: readonly Card[], question: string, owner: string): Card | null {
  return bound.find((c) => c.entity === question && c.owner === owner) ?? cards.find((c) => c.entity === question && c.scope === undefined) ?? null;
}

/* -- 2026-12-13 — ein Odcinek auf einem Ablauf (documentation/cogita-stories, P3) ------------------------------------------------- */

/** Der Ablauf, den ein Odcinek spielt (die Bindung `episode.flow`, aufgelöst wie überall: `episodeBindingsOf`) — `null`: keiner / fehlt. */
export function episodeFlowOf(lib: CogitaLibrary, e: Pick<Episode, 'id' | 'flow'>): Flow | null {
  if (e.flow === undefined) return null;
  const id = episodeBindingsOf(lib).byEpisode.get(e.id) ?? e.flow;
  const doc = lib.docs('flow').find((d) => d.id === id);
  return doc === undefined ? null : readFlow(doc.id, doc.data);
}

/** 2026-12-20 — was ein Odcinek von sich sagt: Voraussetzungen und Neues (Namen; fehlt: nicht angegeben), und ob es unterwegs fragt. */
export interface EpisodeFacts {
  readonly needs?: readonly string[];
  readonly introduces?: readonly string[];
  /** Fragen, Wahlen oder Haltepunkte VOR dem Ende — sonst ist es in einem Zug zu hören (ein Podcast). */
  readonly asksOnWay: boolean;
}

export function episodeFacts(lib: CogitaLibrary, e: Episode, flow: Pick<Flow, 'graph'> | null): EpisodeFacts {
  const names = (refs: readonly string[]) => refs.flatMap((r) => { const x = lib.entity(entityRef(lib, r)); return x === undefined ? [] : [lib.label(x)]; });
  const last = e.segments[e.segments.length - 1]?.id;
  const ends = (step: string) => flow !== null && flow.graph.edges.filter((x) => x.from === step).every((x) => flow.graph.nodes.find((n) => n.id === x.to)?.type === 'end');
  const asksOnWay = flow !== null
    ? flow.graph.nodes.some(isInteractionStep) || e.checkpoints.some((c) => c.after !== undefined && !ends(c.after))
    : e.questions.length > 0 || e.checkpoints.some((c) => c.at !== undefined || (c.after !== undefined && c.after !== last));
  return { ...(e.needs === undefined ? {} : { needs: names(e.needs) }), ...(e.introduces === undefined ? {} : { introduces: names(e.introduces) }), asksOnWay };
}

/** Das Modell des Weges eines Odcinek auf seinem Ablauf (Verweise der Schritte aus der Baza). */
export function walkModelOf(lib: CogitaLibrary, e: Episode, flow: Pick<Flow, 'id' | 'graph'>): WalkModel {
  const links = flowStepLinks(flow.graph, lookupOfLib(lib));
  return walkModel(e, flow.id, flow.graph.nodes, (s) => links.get(s) ?? NO_LINKS);
}

/* == 2026-12-20 (Eigentümer) — NACH DER GESCHICHTE: was die Wahl „alle · nur falsche und nicht gestellte · keine" fragt ================= */

/** Eine Frage nur für den Unterricht (`"use": "lesson"` — Abstimmung, Vorhersage der Klasse)? Sie wird hier nie gefragt. */
const lessonOnly = (lib: CogitaLibrary, c: Card): boolean => c.entity !== undefined && lib.entity(c.entity)?.data.use === 'lesson';

const wasShown = (c: Card, shown: ReadonlySet<string>): boolean => shown.has(c.key) || (c.entity !== undefined && shown.has(c.entity));

/** Eine Fassung wie überall (`pickVariant`), schon gezeigte zuletzt — ohne Lernenden: die erste nicht gezeigte. `null`: es gibt keine. */
function pickFrom(lib: CogitaLibrary, pool: readonly Card[], learner: MarksOf | null | undefined, shown: ReadonlySet<string>): Card | null {
  if (pool.length === 0) return null;
  const seen = new Set(pool.filter((c) => wasShown(c, shown)).map((c) => c.key));
  if (learner == null) return pool.find((c) => !seen.has(c.key)) ?? pool[0]!;
  const rename = renamer(lib.merges());
  const byKey = new Map(pool.map((c) => [c.key, c] as const));
  const picked = pickVariant(pool.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint, rename)), () => Math.random(), seen);
  return (picked === null ? undefined : byKey.get(picked)) ?? pool[0]!;
}

/** Die Fragen der BASIS einer Gruppe: keine gebundene (Geschichte, Arkusz, Zajęcia), keine nur für den Unterricht. */
const basePool = (lib: CogitaLibrary, cards: readonly Card[], group: string): Card[] =>
  cards.filter((c) => c.group === groupKey(group) && c.scope === undefined && c.owner === undefined && !lessonOnly(lib, c));

/**
 * WAS NACH DER GESCHICHTE GEFRAGT WIRD, je Gruppe in dieser Reihenfolge EINE Frage — nie dieselbe noch einmal, solange es eine andere
 * gibt (`shown`: Einträge oder Kartenschlüssel, die die Geschichte schon zeigte): zuerst eine neue EIGENE des Odcinek
 * (`scope: "narrative"`, `owner` = dieses Odcinek), dann eine neue der Basis, dann eine schon gezeigte. Fragen, die die Geschichte als
 * Vorhersage stellt (`predicted`), nur, wenn die Gruppe sonst nichts hat. Nie eine nur für den Unterricht; eine Gruppe ohne Frage fällt weg.
 */
export function endAsks(lib: CogitaLibrary, cards: readonly Card[], bound: readonly Card[], groups: readonly string[], owner: string, learner?: MarksOf | null, shown: ReadonlySet<string> = new Set(), predicted: ReadonlySet<string> = new Set()): Ask[] {
  const fresh = (cs: readonly Card[]) => cs.filter((c) => !wasShown(c, shown));
  return [...new Set(groups.map(bareGroup))].filter((g) => g !== '').flatMap((group) => {
    const own = bound.filter((c) => c.group === groupKey(group) && c.scope === 'narrative' && c.owner === owner && !lessonOnly(lib, c));
    const told = own.filter((c) => c.entity === undefined || !predicted.has(c.entity));
    const base = basePool(lib, cards, group);
    const pool = [fresh(told), fresh(base), told, base, own].find((p) => p.length > 0);
    const card = pool === undefined ? null : pickFrom(lib, pool, learner, shown);
    return card === null ? [] : [{ group, card }];
  });
}

/**
 * DIE GRUPPEN DER EINGEFÜHRTEN TÜRME, die die Geschichte selbst nirgends nennt (`named`): ein Podcast, der nur `introduces` angibt, hat so
 * seine Fragen am Ende. Nennt die Geschichte eine Gruppe eines Turms, gilt für ihn, was sie nennt.
 */
export function introducedGroups(cards: readonly Card[], e: Pick<Episode, 'introduces'>, named: ReadonlySet<string>): string[] {
  return [...new Set((e.introduces ?? []).flatMap((tower) => {
    const own = [...new Set(cards.filter((c) => c.scope === undefined && c.owner === undefined && c.group !== undefined && (c.about ?? []).includes(tower)).map((c) => bareGroup(c.group!)))];
    return own.some((g) => named.has(g)) ? [] : own;
  }))];
}

/** Wo eine Folie in der Geschichte steht: was ihr Schritt (oder Segment) dazu zeigt und spielt. */
export interface SlidePlace {
  /** `step:<id>` oder `seg:<id>`. */
  readonly place?: string;
  /** Der Text des Segments (bei einem Schritt ist sein Text die Folie selbst). */
  readonly text?: string;
  readonly image?: { readonly media: MediaDoc; readonly alt: string };
  /** Der Ton dieser Stelle (Sekunden der Datei; `to: null` — bis zum Ende). */
  readonly clip?: { readonly media: MediaDoc; readonly from: number; readonly to: number | null };
}
export interface EndSlide extends SlidePlace { readonly id: string }

/** Die Folien der Schritte eines Ablaufs (gegangene Schritte zuerst: zeigen zwei dieselbe Folie, gilt der gegangene). */
export function flowSlidePlaces(lib: CogitaLibrary, e: Episode, flow: Pick<Flow, 'graph'>, walked: readonly string[]): Map<string, SlidePlace> {
  const nodes = flow.graph.nodes;
  const long = longFileOf(e, nodes, mediaDocOf(lib, e.media)?.duration ?? null);
  const playable = (ref: string) => mediaDocOf(lib, ref)?.file !== undefined;
  const on = new Set(walked);
  const out = new Map<string, SlidePlace>();
  for (const n of [...nodes.filter((x) => on.has(x.id)), ...nodes.filter((x) => !on.has(x.id))]) {
    const ref = shownSlideOf(n);
    const slide = ref === null ? undefined : lib.entity(entityRef(lib, ref));
    if (slide === undefined || out.has(slide.id)) continue;
    const sound = stepSound(n, slide.data, long, playable);
    const image = mediaDocOf(lib, sound.media.image);
    const heard = sound.clip === null ? null : mediaDocOf(lib, sound.clip.media);
    out.set(slide.id, {
      place: `step:${n.id}`,
      ...(image?.file === undefined ? {} : { image: { media: image, alt: sound.media.alt ?? '' } }),
      ...(heard === null || sound.clip === null ? {} : { clip: { media: heard, from: sound.clip.from, to: sound.clip.to } })
    });
  }
  return out;
}

/** Dasselbe für ein Odcinek aus Segmenten: Text und Ton des Segments, das die Folie zeigt. */
export function segmentSlidePlaces(lib: CogitaLibrary, tl: Timeline): Map<string, SlidePlace> {
  const media = mediaOf(lib);
  const out = new Map<string, SlidePlace>();
  for (const s of tl.spans) {
    const doc = s.media === undefined ? undefined : media.get(s.media);
    for (const id of s.segment.slides) {
      if (out.has(id)) continue;
      out.set(id, {
        place: `seg:${s.segment.id}`,
        ...(s.segment.text === undefined ? {} : { text: s.segment.text }),
        ...(doc?.file === undefined ? {} : { clip: { media: doc, from: s.offset, to: tl.mode === 'single' && s.length !== null ? s.offset + s.length : null } })
      });
    }
  }
  return out;
}

/**
 * DIE FOLIEN, DIE EINE FRAGE ERKLÄREN („Zobacz slajd"): ihre eigenen ("explain"), bei einer Frage der Geschichte dazu die der
 * Basisfragen ihrer Gruppe. Hat sie gar keine: `fallback` — die Folien der Stelle, an der die Gruppe in der Geschichte vorkam.
 */
export function endSlides(lib: CogitaLibrary, ask: Ask, places: ReadonlyMap<string, SlidePlace>, fallback: readonly string[] = []): EndSlide[] {
  const base = ask.card.scope === 'narrative' && ask.group !== '' ? baseMembers(lib, ask.group, ask.card.entity).flatMap((m) => lines(m.data.explain)) : [];
  const known = (refs: readonly string[]) => [...new Set(refs.map((r) => entityRef(lib, r)))].filter((id) => lib.entity(id) !== undefined);
  const named = known([...ask.card.explain, ...base]);
  return (named.length > 0 ? named : known(fallback)).map((id) => ({ ...places.get(id), id }));
}
