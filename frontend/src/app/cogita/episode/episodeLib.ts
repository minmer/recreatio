/**
 * 2026-12-11 — EIN ODCINEK IN SEINER BAZA (ohne React): Verweise auflösen (eine Kennung, sonst ein bleibender Name `@…` eines
 * Imports), die Medien der Baza, und welche Fassung je Gruppe gefragt wird (`variantFor`, D12).
 */

import type { Card } from '../cardBasics';
import type { MarksOf } from '../layers/contextAsk';
import { groupKey, variantFor } from '../layers/contextAsk';
import { renamer } from '../learn';
import { ownLast, pickVariant } from '../variants';
import { NO_LINKS, readEpisode, readMediaDoc, type Episode, type Links, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { readFlow, type Flow } from '../flow';
import { episodeBindingsOf, flowStepLinks, lookupOfLib } from '../story/storyCore';
import { bareGroup, walkModel, type WalkModel } from './episodeModel';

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

/** Das Modell des Weges eines Odcinek auf seinem Ablauf (Verweise der Schritte aus der Baza). */
export function walkModelOf(lib: CogitaLibrary, e: Episode, flow: Pick<Flow, 'id' | 'graph'>): WalkModel {
  const links = flowStepLinks(flow.graph, lookupOfLib(lib));
  return walkModel(e, flow.id, flow.graph.nodes, (s) => links.get(s) ?? NO_LINKS);
}

/* == 2026-12-13 (S16) — DIE POWTÓRKA AM ENDE: jede getroffene Gruppe mit einer Frage der Basis ==================================== */

/** Eine Frage nur für den Unterricht (`"use": "lesson"` — Abstimmung, Vorhersage der Klasse)? Sie gehört nie in eine Powtórka. */
const lessonOnly = (lib: CogitaLibrary, c: Card): boolean => c.entity !== undefined && lib.entity(c.entity)?.data.use === 'lesson';

/**
 * WAS DIE POWTÓRKA FRAGT, je Gruppe in dieser Reihenfolge (S16): EINE Fassung der BASIS — nie eine gebundene (Geschichte, Arkusz,
 * Zajęcia; sie stehen ohnehin nicht in `lib.cards()`, `scope` prüft es noch einmal) und nie eine nur für den Unterricht; so braucht die
 * Antwort nichts aus der Geschichte. Gewählt wie überall (`pickVariant`: nie beantwortet → zuletzt falsch → am längsten her), nur kommen
 * Fassungen, die die Geschichte schon zeigte (`shown`: Einträge oder Kartenschlüssel), zuletzt — ohne Lernenden: die erste nicht
 * gezeigte. Eine Gruppe ohne Basisfrage fällt weg (der Import meldet sie: `layer.boundNoBase`).
 */
export function revisionAsks(lib: CogitaLibrary, cards: readonly Card[], groups: readonly string[], learner?: MarksOf | null, shown: ReadonlySet<string> = new Set()): Ask[] {
  const rename = learner == null ? undefined : renamer(lib.merges());
  return [...new Set(groups.map(bareGroup))].filter((g) => g !== '').flatMap((group) => {
    const key = groupKey(group);
    const pool = cards.filter((c) => c.group === key && c.scope === undefined && c.owner === undefined && !lessonOnly(lib, c));
    if (pool.length === 0) return [];
    const seen = new Set(pool.filter((c) => shown.has(c.key) || (c.entity !== undefined && shown.has(c.entity))).map((c) => c.key));
    let card: Card | undefined;
    if (learner == null) card = pool.find((c) => !seen.has(c.key));
    else {
      const byKey = new Map(pool.map((c) => [c.key, c] as const));
      const picked = pickVariant(pool.map((c) => c.key), (k) => ownLast(learner.marks(k, byKey.get(k)?.fingerprint, rename)), () => Math.random(), seen);
      card = picked === null ? undefined : byKey.get(picked);
    }
    return [{ group, card: card ?? pool[0]! }];
  });
}
