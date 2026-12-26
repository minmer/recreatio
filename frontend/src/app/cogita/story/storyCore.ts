/**
 * 2026-12-13 — ODCINKI AUF ABLÄUFEN (documentation/cogita-stories/SPEC.md §1–§2, DESIGN.md §2/§3, „P0 as built"): der Kern, auf dem
 * Medien, Spieler, Import, Prüfungen und MCP aufbauen — rein (kein React, keine Anfrage; auch im Jint-Bündel des Dienstes).
 * <code>
 *   Bindung       ein Odcinek nennt seinen Ablauf ("flow": "@…/f/sowa") — das ist die Quelle der Wahrheit; `"use": "episode"` am Ablauf
 *                 markiert ihn zusätzlich. Ein Ablauf eines Odcinek ist KEIN Pfad eines Turms: keine Linie der Karte, kein Pfad einer
 *                 Einheit, keine Eroberung, keine Pfad-Prüfungen (`worldmap/wmInput.ts` `flowsOf` lässt ihn weg)
 *   Fragen        darin dürfen die gebundenen Fragen (scope narrative) DIESES Odcinek gefragt werden (`askableInFlow`)
 *   Verweise      ein Schritt verlinkt, was er fragt (die Gruppe seiner Frage) und zeigt (die Folie und worüber sie ist), dazu
 *                 "links" in seiner Einstellung (`stepLinks`); Haltepunkte "after": "<schritt>" (`checkpointsAfter`, `walkGroups`)
 *   Medien        audio / music / video / image + alt / sync / syncFile / at / speaker am Schritt (oder an der Folie, die er zeigt)
 *   Stelle        Schritt und Sekunde in ihm: "<schritt>@<sekunde>" in der Stelle `episode:<id>` (`storySpotOf` / `storySpotText`)
 * </code>
 */

import type { GraphNode } from '../graph';
import type { CogitaLibrary } from '../store';
import { mergeLinks, NO_LINKS, readLinks, readMediaDoc, readTime, type Checkpoint, type Episode, type Links, type MediaDoc } from '../layers/layers';
import { isEpisodeUse } from '../modeWords';
import { fieldsOf, valuesOf } from '../schema';
import { readSync, type SyncSpan } from './sync';

type Data = Readonly<Record<string, unknown>>;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');
const strings = (v: unknown): string[] => [...new Set((Array.isArray(v) ? v : typeof v === 'string' ? [v] : [])
  .map((x) => (typeof x === 'string' ? x.trim() : isObj(x) && typeof x.value === 'string' ? x.value.trim() : '')).filter((x) => x !== ''))];

/* -- Bindung: welcher Ablauf ein Odcinek spielt --------------------------------------------------------------------------------- */

/** Ist dieser Wert "use" eines Ablaufs die Markierung „Ablauf eines Odcinek"? ("episode", auch "odcinek" / "folge") */
export { isEpisodeUse };

/** Ein Dokument, wie die Bindung es braucht: Kennung und Daten (mit `_ref`, dem bleibenden Namen). */
export interface DocLike {
  readonly id: string;
  readonly data: Data;
}

export interface EpisodeBindings {
  /** Ablauf → die Odcinki, die ihn spielen (meist einer). */
  readonly byFlow: ReadonlyMap<string, readonly string[]>;
  /** Odcinek → sein Ablauf (aufgelöst). */
  readonly byEpisode: ReadonlyMap<string, string>;
  /** Abläufe mit `"use": "episode"` (auch ungebundene). */
  readonly marked: ReadonlySet<string>;
  /** Odcinek → der Verweis, der sich nicht auflösen liess (die Prüfung meldet ihn). */
  readonly unresolved: ReadonlyMap<string, string>;
}

export const NO_BINDINGS: EpisodeBindings = { byFlow: new Map(), byEpisode: new Map(), marked: new Set(), unresolved: new Map() };

/**
 * DIE BINDUNGEN. Ein Verweis "flow" ist eine Kennung, ein bleibender Name ("@…" oder ohne @, wie `_ref`) oder — über `byRef` — ein Name,
 * den die Baza kennt (`lib.byImportRef`).
 */
export function episodeBindings(episodes: readonly DocLike[], flows: readonly DocLike[], byRef?: (name: string) => string | undefined): EpisodeBindings {
  const ids = new Set(flows.map((f) => f.id));
  const refs = new Map<string, string>();
  for (const f of flows) { const r = text(f.data._ref).replace(/^@/, '').toLowerCase(); if (r !== '') refs.set(r, f.id); }
  const byFlow = new Map<string, string[]>();
  const byEpisode = new Map<string, string>();
  const unresolved = new Map<string, string>();
  for (const e of episodes) {
    const raw = text(e.data.flow);
    if (raw === '') continue;
    const bare = raw.replace(/^@/, '');
    const id = ids.has(raw) ? raw : refs.get(bare.toLowerCase()) ?? byRef?.(bare);
    if (id === undefined || !ids.has(id)) { unresolved.set(e.id, raw); continue; }
    byEpisode.set(e.id, id);
    byFlow.set(id, [...(byFlow.get(id) ?? []), e.id]);
  }
  const marked = new Set(flows.filter((f) => isEpisodeUse(f.data.use)).map((f) => f.id));
  return { byFlow, byEpisode, marked, unresolved };
}

/** Spielt ein Odcinek diesen Ablauf — oder ist er als Ablauf eines Odcinek markiert? */
export const isEpisodeFlow = (b: EpisodeBindings, flowId: string): boolean => b.byFlow.has(flowId) || b.marked.has(flowId);

/** Die Odcinki, die diesen Ablauf spielen. */
export const episodesOfFlow = (b: EpisodeBindings, flowId: string): readonly string[] => b.byFlow.get(flowId) ?? [];

const MEMO = new WeakMap<object, { readonly revision: number; readonly b: EpisodeBindings }>();

/** Die Bindungen einer Baza — einmal je Stand gerechnet. */
export function episodeBindingsOf(lib: Pick<CogitaLibrary, 'store' | 'revision' | 'docs' | 'byImportRef'>): EpisodeBindings {
  const had = MEMO.get(lib.store);
  if (had !== undefined && had.revision === lib.revision) return had.b;
  const episodes = lib.docs('episode');
  const flows = lib.docs('flow');
  const b = episodes.length === 0 && !flows.some((f) => isEpisodeUse(f.data.use))
    ? NO_BINDINGS
    : episodeBindings(episodes, flows, (name) => lib.byImportRef(name, 'flow')?.id);
  MEMO.set(lib.store, { revision: lib.revision, b });
  return b;
}

/** Spielt dieser Odcinek einen Ablauf (statt Segmenten)? */
export const isFlowEpisode = (e: Pick<Episode, 'flow'>): boolean => e.flow !== undefined;

/**
 * DARF EIN ABLAUF DIESE FRAGE STELLEN? Eine Frage der Basis immer; eine gebundene (`scope` narrative) nur in einem Ablauf, den ihr
 * Besitzer spielt. Gebundene anderer Kontexte (Arkusz, Zajęcia) nie.
 */
export function askableInFlow(question: { readonly scope?: string; readonly owner?: string }, flowId: string, b: EpisodeBindings): boolean {
  const scope = question.scope ?? 'base';
  if (scope === 'base') return true;
  if (scope !== 'narrative' || question.owner === undefined) return false;
  return episodesOfFlow(b, flowId).includes(question.owner);
}

/* -- Medien und Sprecher am Schritt ------------------------------------------------------------------------------------------- */

/** Die Schlüssel, die ein Schritt (oder die Folie, die er zeigt) für Medien trägt. */
export const STEP_MEDIA_KEYS = ['audio', 'music', 'video', 'image', 'alt', 'sync', 'syncFile', 'at', 'speaker', 'links'] as const;

export interface StepMedia {
  /** Erzählung oder Dialog dieses Schrittes (ein Medium: Kennung oder "@name"). Bei Frage / Wahl: die Frage vorgelesen. */
  readonly audio?: string;
  /** Musik ab hier: ein Medium; `null` — "music": null, die Musik hört auf; fehlt: wie bisher (`musicAfter`). */
  readonly music?: string | null;
  readonly video?: string;
  readonly image?: string;
  /** Was das Bild zeigt (für Leser ohne Bild). */
  readonly alt?: string;
  /** Text–Ton-Spannen (bei einer langen Datei: in Sekunden der ganzen Datei). */
  readonly sync?: readonly SyncSpan[];
  /** Eine WebVTT-Datei im Paket ("media/sowa-03.vtt") — der Import liest sie in `sync`. */
  readonly syncFile?: string;
  /** Beginn dieses Schrittes in der EINEN langen Aufnahme des Odcinek (Sekunden). */
  readonly at?: number;
  /** Wer spricht: ein Eintrag (eine Gestalt der Geschichte). 2026-12-26 (owner) — read, kept and exported, no longer shown: the text says who speaks. */
  readonly speaker?: string;
  /** Was der Schritt ausdrücklich verlinkt ("links": {towers, groups, slides}). */
  readonly links: Links;
}

function mediaFrom(o: Data): Omit<StepMedia, 'links'> {
  const sync = readSync(o.sync);
  const at = readTime(o.at);
  const music = o.music === null ? null : text(o.music);
  return {
    ...(text(o.audio) === '' ? {} : { audio: text(o.audio) }),
    ...('music' in o && (music === null || music !== '') ? { music } : {}),
    ...(text(o.video) === '' ? {} : { video: text(o.video) }),
    ...(text(o.image) === '' ? {} : { image: text(o.image) }),
    ...(text(o.alt) === '' ? {} : { alt: text(o.alt) }),
    ...(sync.length === 0 ? {} : { sync }),
    ...(text(o.syncFile) === '' ? {} : { syncFile: text(o.syncFile) }),
    ...(at === null ? {} : { at }),
    ...(text(o.speaker) === '' ? {} : { speaker: text(o.speaker) })
  };
}

/**
 * DIE MEDIEN EINES SCHRITTES: seine Einstellung, Schlüssel für Schlüssel vor der Folie, die er zeigt (`slide`: die Daten ihres Eintrags —
 * eine Folie darf audio, image … selbst tragen). `at` und `links` kommen nur vom Schritt (die Folie kann in mehreren Abläufen stehen).
 */
export function readStepMedia(config: Data, slide?: Data | null): StepMedia {
  const own = mediaFrom(config);
  const from = slide === undefined || slide === null ? {} : mediaFrom(slide);
  const { at: _at, ...fromSlide } = from;
  return { ...fromSlide, ...own, links: readLinks(config.links) };
}

/** Trägt der Schritt etwas zum Hören, Sehen oder Mitlesen? */
export const hasStepMedia = (m: StepMedia): boolean =>
  m.audio !== undefined || m.music !== undefined || m.video !== undefined || m.image !== undefined || m.sync !== undefined || m.syncFile !== undefined || m.at !== undefined;

/** Die Musik nach diesem Schritt: ein neues Medium, `null` (aus), sonst die laufende. */
export const musicAfter = (current: string | null, m: Pick<StepMedia, 'music'>): string | null => (m.music === undefined ? current : m.music);

/** Die Medien, die ein Schritt nennt (ohne Doppelte; `syncFile` ist eine Datei im Paket, kein Medium). */
export const mediaRefsOf = (m: StepMedia): string[] =>
  [...new Set([m.audio, m.music ?? undefined, m.video, m.image].filter((x): x is string => x !== undefined && x !== ''))];

/** 2026-12-13 — Rasterbilder (und bereinigtes SVG) als Medien: versiegelt, offline, im ZIP wie Ton (SPEC §2). */
export const IMAGE_MIMES: readonly string[] = ['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'];
export const isImageMime = (mime: string): boolean => IMAGE_MIMES.includes(mime.trim().toLowerCase());

/** Was ein Medium ist — nach seiner Art (`mime`). */
export type MediaKind = 'audio' | 'video' | 'image' | 'other';
export const mediaKindOf = (mime: string): MediaKind => {
  const m = mime.trim().toLowerCase();
  return m.startsWith('audio/') ? 'audio' : m.startsWith('video/') ? 'video' : isImageMime(m) ? 'image' : 'other';
};

/** Welche Art ein Schlüssel eines Schrittes verlangt (die Prüfung meldet ein Bild unter "audio"). */
export const KIND_OF_KEY: Readonly<Record<'audio' | 'music' | 'video' | 'image', readonly MediaKind[]>> = {
  audio: ['audio', 'video'], music: ['audio'], video: ['video'], image: ['image']
};

/** Ein Medium-Dokument aus einem Verweis eines Schrittes (Kennung oder "@name") — `null`: keines. */
export function mediaDocOf(lib: Pick<CogitaLibrary, 'docs' | 'byImportRef'>, ref: string | null | undefined): MediaDoc | null {
  const r = (ref ?? '').trim();
  if (r === '') return null;
  const direct = lib.docs('media').find((d) => d.id === r);
  const doc = direct ?? (() => { const hit = lib.byImportRef(r.replace(/^@/, ''), 'media'); return hit === undefined ? undefined : lib.docs('media').find((d) => d.id === hit.id); })();
  return doc === undefined ? null : readMediaDoc(doc.id, doc.data);
}

/**
 * ALLE MEDIEN EINES ODCINEK (für „offline", das Paket, die Prüfungen, die Übersicht des MCP): die lange Aufnahme, die Medien der
 * Segmente — und bei einem Ablauf die jedes Schrittes (mit der Folie, die er zeigt) und das Bild jedes Sprechers ("image" seiner Daten).
 * Verweise, wie sie geschrieben stehen (Kennung oder "@name"), ohne Doppelte, in der Reihenfolge der Schritte.
 */
export function episodeMediaRefs(
  episode: Pick<Episode, 'media' | 'segments' | 'flow'>,
  graph: { readonly nodes: readonly Pick<GraphNode, 'type' | 'config'>[] } | null,
  look: StepLookup
): string[] {
  const out: string[] = [];
  if (episode.media !== undefined) out.push(episode.media);
  for (const s of episode.segments) if (s.media !== undefined) out.push(s.media);
  for (const n of graph?.nodes ?? []) {
    const slide = shownSlideOf(n);
    const m = readStepMedia(n.config, slide === null ? null : look.entity(slide)?.data ?? null);
    out.push(...mediaRefsOf(m));
    const who = m.speaker === undefined ? undefined : look.entity(m.speaker);
    if (who !== undefined && text(who.data.image) !== '') out.push(text(who.data.image));
  }
  return [...new Set(out)];
}

/** Schritte, an denen das Hören anhält und auf eine Antwort, Wahl oder einen Tipp wartet (eine Vorhersage ist eine Frage). */
export const INTERACTION_STEPS: ReadonlySet<string> = new Set(['question', 'choice', 'chapters', 'review', 'explore', 'detour']);

/** Hält das Hören an diesem Schritt an? (Eine Szene mit Frage auch.) */
export const isInteractionStep = (node: Pick<GraphNode, 'type' | 'config'>): boolean =>
  INTERACTION_STEPS.has(node.type) || (node.type === 'scene' && node.config.question === true);

/**
 * EINE LANGE AUFNAHME: wo jeder Schritt in ihr liegt — von seinem `at` bis zum nächsten grösseren `at` irgendeines Schrittes (die Datei
 * erzählt alle Zweige nacheinander), der letzte bis `duration` (`null`: unbekannt).
 */
export function longFileSpans(steps: readonly { readonly id: string; readonly at?: number }[], duration: number | null): Map<string, { readonly from: number; readonly to: number | null }> {
  const timed = steps.filter((s) => s.at !== undefined).map((s) => ({ id: s.id, at: s.at! }));
  const starts = [...new Set(timed.map((s) => s.at))].sort((a, b) => a - b);
  const out = new Map<string, { from: number; to: number | null }>();
  for (const s of timed) {
    const next = starts.find((x) => x > s.at);
    out.set(s.id, { from: s.at, to: next ?? duration });
  }
  return out;
}

/* -- Verweise der Schritte ------------------------------------------------------------------------------------------------------ */

/** Was die Verweise eines Schrittes nachschlagen: ein Eintrag nach Kennung oder "@name". */
export interface StepLookup {
  readonly entity: (ref: string) => { readonly id: string; readonly kinds: readonly string[]; readonly data: Data } | undefined;
  /**
   * Worüber ein Eintrag ist (eine Folie): die Werte seiner Verweisfelder ohne Rolle (nicht prerequisite/part/structure/tag — wie die Karte
   * den Ort einer Folie findet), dazu "about". Fehlt es: nur "about".
   */
  readonly about?: (id: string) => readonly string[];
}

/** Die Nachschlage einer Baza (Kennung oder bleibender Name). */
export function lookupOfLib(lib: Pick<CogitaLibrary, 'entity' | 'byImportRef' | 'look'>): StepLookup {
  const entity = (ref: string) => {
    const r = ref.trim();
    if (r === '') return undefined;
    const direct = lib.entity(r);
    if (direct !== undefined) return direct;
    const hit = lib.byImportRef(r.replace(/^@/, ''), 'entity');
    return hit === undefined ? undefined : lib.entity(hit.id);
  };
  return {
    entity,
    about: (id) => {
      const e = lib.entity(id);
      if (e === undefined) return [];
      const out: string[] = [];
      for (const f of fieldsOf(e, lib.look)) {
        if (f.type !== 'ref' || f.prerequisite !== undefined || f.part !== undefined || f.structure !== undefined || f.tag !== undefined) continue;
        for (const v of valuesOf(e, f)) if (typeof v.value === 'string' && v.value !== '') out.push(v.value);
      }
      return [...new Set([...out, ...strings(e.data.about)])];
    }
  };
}

/** Die Gruppe einer Frage (ohne `group:`) — `null`: keine. */
const groupOfData = (d: Data): string | null => { const g = text(d.group).replace(/^group:/, ''); return g === '' ? null : g; };

/** Die Folie, die ein Schritt zeigt (show, line, expand, opening, eine Wahl mit Folie). */
export function shownSlideOf(node: Pick<GraphNode, 'type' | 'config'>): string | null {
  const c = node.config;
  switch (node.type) {
    case 'show': case 'line': case 'opening': case 'choice': return text(c.of) || null;
    case 'expand': return text(c.explain) || text(c.of) || null;
    default: return null;
  }
}

/** Die Fragen, die ein Schritt stellt (question: "of"/"card"; eine Szene mit Frage: "asks"). */
export function askedOf(node: Pick<GraphNode, 'type' | 'config'>): string[] {
  const c = node.config;
  if (node.type === 'question') return [text(c.of) || text(c.card)].filter((x) => x !== '');
  if (node.type === 'scene' && c.question === true) return strings(c.asks);
  return [];
}

/**
 * WAS EIN SCHRITT VERLINKT (SPEC §1): eine Frage die Gruppe ihrer Frage; eine Folie sich selbst und, worüber sie ist ("about" → Türme);
 * dazu "links" der Einstellung. Kennungen aufgelöst, wo der Eintrag bekannt ist (sonst bleibt der Verweis stehen).
 */
export function stepLinks(node: Pick<GraphNode, 'type' | 'config'>, look: StepLookup): Links {
  const groups: string[] = [];
  const towers: string[] = [];
  const slides: string[] = [];
  for (const q of askedOf(node)) {
    const e = look.entity(q);
    const g = e === undefined ? null : groupOfData(e.data);
    if (g !== null) groups.push(g);
  }
  const slide = shownSlideOf(node);
  if (slide !== null) {
    const e = look.entity(slide);
    slides.push(e?.id ?? slide);
    if (e !== undefined) for (const a of look.about?.(e.id) ?? strings(e.data.about)) towers.push(look.entity(a)?.id ?? a);
  }
  const own = readLinks(node.config.links);
  return mergeLinks({ towers, groups, slides }, { towers: own.towers.map((x) => look.entity(x)?.id ?? x), groups: own.groups.map((g) => g.replace(/^group:/, '')), slides: own.slides.map((x) => look.entity(x)?.id ?? x) });
}

/** Die Verweise aller Schritte eines Graphen. */
export function flowStepLinks(graph: { readonly nodes: readonly Pick<GraphNode, 'id' | 'type' | 'config'>[] }, look: StepLookup): Map<string, Links> {
  return new Map(graph.nodes.map((n) => [n.id, stepLinks(n, look)] as const));
}

/* -- Haltepunkte nach Schritten ------------------------------------------------------------------------------------------------- */

/** Die Haltepunkte, die nach diesem Schritt angeboten werden ("after": "<schritt>"). */
export const checkpointsAfter = (episode: Pick<Episode, 'checkpoints'>, step: string): Checkpoint[] => episode.checkpoints.filter((c) => c.after === step);

/**
 * DIE GRUPPEN EINES HALTEPUNKTS AUF DEM GEGANGENEN WEG (D10 der Schichten, für Abläufe): die genannten, sonst alles, was die Schritte seit
 * dem vorigen Haltepunkt des Weges bis zu seinem Schritt (einschliesslich) verlinkten — in der Reihenfolge des ersten Verweises.
 * `walked`: die Schritte in der Reihenfolge des ersten Besuchs (`FlowPosition.visited`).
 */
export function walkGroups(episode: Pick<Episode, 'checkpoints'>, cp: Checkpoint, walked: readonly string[], linksOf: (step: string) => Links): string[] {
  if (cp.groups !== undefined) return [...new Set(cp.groups.map((g) => g.replace(/^group:/, '')))];
  const at = cp.after === undefined ? walked.length - 1 : walked.indexOf(cp.after);
  if (at < 0) return [];
  let from = 0;
  for (const other of episode.checkpoints) {
    if (other === cp || other.after === undefined) continue;
    const i = walked.indexOf(other.after);
    if (i >= 0 && i < at && i + 1 > from) from = i + 1;
  }
  return [...new Set(walked.slice(from, at + 1).flatMap((s) => (linksOf(s) ?? NO_LINKS).groups))];
}

/**
 * „POSŁUCHAJ JESZCZE RAZ" IN EINEM ABLAUF: der letzte gegangene Schritt, der die Gruppe verlinkt (oder einen der Türme der Frage) — der
 * Spieler springt dorthin zurück; `null`: keiner.
 */
export function latestLinkingStep(walked: readonly string[], group: string | null, linksOf: (step: string) => Links, towers: readonly string[] = []): string | null {
  const g = group === null ? null : group.replace(/^group:/, '');
  const tw = new Set(towers);
  for (let i = walked.length - 1; i >= 0; i -= 1) {
    const l = linksOf(walked[i]!) ?? NO_LINKS;
    if ((g !== null && l.groups.includes(g)) || l.towers.some((x) => tw.has(x))) return walked[i]!;
  }
  return null;
}

/* -- Die Stelle: Schritt und Sekunde -------------------------------------------------------------------------------------------- */

/** Wo der Lernende im Ablauf eines Odcinek steht: der Schritt und die Sekunde der Wiedergabe in ihm. */
export interface StorySpot {
  readonly step: string | null;
  readonly second: number;
}

/** "<schritt>@<sekunde>" → Stelle (der Schritt darf selbst ein "@" enthalten — die letzte Stelle gilt). */
export function storySpotOf(step: string | undefined): StorySpot {
  const s = step ?? '';
  if (s === '') return { step: null, second: 0 };
  const k = s.lastIndexOf('@');
  if (k < 0) return { step: s, second: 0 };
  const sec = Number(s.slice(k + 1));
  return { step: s.slice(0, k) || null, second: Number.isFinite(sec) && sec > 0 ? Math.floor(sec * 10) / 10 : 0 };
}

/** Stelle → "<schritt>@<sekunde>" (Zehntelsekunden). */
export const storySpotText = (spot: StorySpot): string => `${spot.step ?? ''}@${Math.max(0, Math.floor(spot.second * 10) / 10)}`;

/* -- Der Spieler eines Ablaufs als Odcinek (Vertrag mit `FlowPlayer`) --------------------------------------------------------------- */

/** Was der Ablauf-Spieler bei jedem neuen Schritt eines Odcinek meldet. */
export interface StoryStepEvent {
  /** Der Ablauf, der läuft (in einem Abstecher ein anderer). */
  readonly flow: string;
  readonly step: string | null;
  /** Der Schritt davor (`null`: der Anfang, eine gemerkte Stelle, ein Sprung). */
  readonly from: string | null;
  /** Die gegangenen Schritte des laufenden Ablaufs (Reihenfolge des ersten Besuchs). */
  readonly visited: readonly string[];
  readonly ended: boolean;
}

/** Lesen oder Hören (SPEC §4) — 2026-12-24: no longer chosen (a story with sound plays, ❚❚ reads in silence); kept for old callers. */
export type StoryMode = 'read' | 'listen';

/**
 * DER RAHMEN EINES ODCINEK FÜR `FlowPlayer` (Prop `story`). Fehlt er, spielt der Ablauf wie bisher.
 * <code>
 *   episode       der Besitzer: seine gebundenen Fragen werden gefragt (mit `contentOfLibrary(…, {owner})`), Antworten mit via episode:<id>;
 *                 eine gekonnte Frage wird NICHT still übersprungen (ein Dialog der Geschichte bleibt ganz)
 *   paused        ein Haltepunkt liegt über dem Spieler: das Hören hält an
 *   mode          2026-12-24: ignored (there is no mode any more; `onMode` is never called)
 *   second        die Sekunde im Schritt, an dem er beginnt (Fortsetzen)
 *   onStep        jeder neue Schritt (der Odcinek prüft seine Haltepunkte "after")
 *   onSecond      die Sekunde der Wiedergabe im laufenden Schritt (höchstens jede Sekunde)
 * </code>
 */
export interface StoryPlay {
  readonly episode: string;
  readonly paused?: boolean;
  readonly mode?: StoryMode;
  readonly second?: number;
  readonly onStep?: (e: StoryStepEvent) => void;
  readonly onSecond?: (step: string, second: number) => void;
  readonly onMode?: (mode: StoryMode) => void;
  /** 2026-12-24 — how far the episode is walked ("Przebyto: 15%"): shown in the player's header, at the top with the sound. */
  readonly walked?: { readonly label: string; readonly share: number };
}
