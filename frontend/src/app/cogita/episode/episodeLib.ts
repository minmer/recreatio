/**
 * 2026-12-11 — EIN ODCINEK IN SEINER BAZA (ohne React): Verweise auflösen (eine Kennung, sonst ein bleibender Name `@…` eines
 * Imports), die Medien der Baza, und welche Fassung je Gruppe gefragt wird (`variantFor`, D12).
 */

import type { Card } from '../cardBasics';
import type { MarksOf } from '../layers/contextAsk';
import { variantFor } from '../layers/contextAsk';
import { readEpisode, readMediaDoc, type Episode, type Links, type MediaDoc } from '../layers/layers';
import type { CogitaLibrary } from '../store';
import { bareGroup } from './episodeModel';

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
