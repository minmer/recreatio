/**
 * 2026-12-13 — HÖREN UND LESEN EINES ABLAUFS (documentation/cogita-stories/SPEC.md §2–§4, DESIGN.md §2.7, Paket P2): rein — was auf
 * einem Schritt erklingt, wann der Spieler von selbst weitergeht, welche Musik nach jedem Schritt läuft, wo ein Fortsetzen beginnt und
 * wie die Spannen einer Folie auf ihrem Text liegen. Kein React, kein Ton (der Spieler `story/StoryStage.tsx` steuert damit
 * `media/storyAudio.ts`).
 * <code>
 *   stepSound     der Ausschnitt eines Schrittes: sein "audio" (ganz), sonst sein Stück der EINEN langen Aufnahme ("at" → `longFileSpans`);
 *                 die Spannen relativ zum Ausschnitt (eigene "sync" des Schrittes, sonst die der Folge in seinem Stück)
 *   wait          auto   — eine Folie: nach dem Ausschnitt und der Pause weiter ("next")
 *                 answer — Frage (auch Vorhersage), Wahl, Kapitel, Przegląd, Einstufung, Abstecher: der Ausschnitt, dann wartet er
 *                 tap    — kein Ausschnitt: der Text steht da und wartet auf „Dalej" (keine künstliche Stimme)
 *   musicAt       die Musik eines Weges ("music" setzt, "music": null hört auf, fehlt: weiter)
 *   karaokePieces der Text der Folie in Stücke: gesprochene Spannen (mit ihrem Index) und Text dazwischen — bei Text, den das Mitlesen
 *                 treu zeigen kann (`isKaraokeMarkup`: Absätze aus Text, Zeilenumbrüchen, **fett** und *kursiv* — 2026-12-23, Eigentümer:
 *                 Gesprächsfolien „**Maja:** …" sollen mitlesen); mit anderer Auszeichnung ($TeX$, Zäune, Tabellen, Links, Listen,
 *                 Überschriften …) zeigt der Spieler die Folie wie bisher, ohne Mitlesen (P7: das Mitlesen würde sie wegwerfen)
 *   emphasisOf    fett/kursiv je Zeichen des Textes (die Zeichen `**`, `*`, `_` selbst verborgen) — damit ein Stück seine Auszeichnung
 *                 behält, auch wenn eine Spanne mitten in einer fetten Stelle beginnt oder endet
 * </code>
 */

import { parseMarkup, type Block, type Inline } from '../../library/libraryMarkup';
import { readPlaceTarget, splitPlace, type PlaceTarget } from '../../library/placeLink';
import type { GraphNode } from '../graph';
import { isInteractionStep, longFileSpans, musicAfter, readStepMedia, shownSlideOf, type StepMedia } from './storyCore';
import { matchSync, spanAt, spansWithin, type SyncSpan } from './sync';

type Data = Readonly<Record<string, unknown>>;
type Node = Pick<GraphNode, 'id' | 'type' | 'config'>;

/**
 * Die Pause zwischen zwei Schritten beim Hören, wenn der Odcinek keine nennt (Sekunden). 2026-12-24: nur noch, wo nicht früh umgeblättert
 * wird (vor dem Ende, nach einem Film) — zwischen zwei gesprochenen Folien gibt es keine Lücke mehr (`OVERLAP`).
 */
export const DEFAULT_PAUSE = 1;
/** Geschwindigkeiten (wie der Medienspieler). */
export const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2] as const;
export const clampSpeed = (r: number): number => (Number.isFinite(r) ? Math.min(2, Math.max(0.75, r)) : 1);
/** Die Pause eines Odcinek (0–10 s; fehlt: die Vorgabe). */
export const pauseOf = (p: number | undefined): number => (p === undefined || !Number.isFinite(p) ? DEFAULT_PAUSE : Math.min(10, Math.max(0, p)));

/** Die EINE lange Aufnahme eines Odcinek: das Medium, sein Stück je Schritt und seine Spannen (Sekunden der ganzen Datei). */
export interface LongFile {
  readonly media: string;
  readonly spans: ReadonlyMap<string, { readonly from: number; readonly to: number | null }>;
  readonly sync: readonly SyncSpan[];
}

/**
 * Die lange Aufnahme über die Schritte eines Graphen (`slideOf`: die Daten der Folie, die ein Schritt zeigt — `at` kommt aber nur vom
 * Schritt). `null`: der Odcinek hat keine (`media` fehlt).
 */
export function longFileOf(
  episode: { readonly media?: string; readonly sync?: readonly SyncSpan[] } | null,
  nodes: readonly Node[],
  duration: number | null
): LongFile | null {
  if (episode === null || episode.media === undefined || episode.media === '') return null;
  const steps = nodes.map((n) => { const m = readStepMedia(n.config); return { id: n.id, ...(m.at === undefined ? {} : { at: m.at }) }; });
  return { media: episode.media, spans: longFileSpans(steps, duration), sync: episode.sync ?? [] };
}

export type StepWait = 'auto' | 'answer' | 'tap';

/** Was auf einem Schritt erklingt. */
export interface StepSound {
  readonly media: StepMedia;
  /** Der Ausschnitt (Medium: Kennung oder "@name"; Sekunden der Datei) — `null`: nichts zu hören. */
  readonly clip: { readonly media: string; readonly from: number; readonly to: number | null } | null;
  /** Die Spannen RELATIV zum Ausschnitt (Sekunde 0 = `clip.from`). */
  readonly sync: readonly SyncSpan[];
  readonly wait: StepWait;
  /** Der Ausgang, den das Hören nach dem Ausschnitt nimmt ("next"), `null` bei `answer` / `tap`. */
  readonly exit: string | null;
}

/** Schritte, nach deren Ausschnitt das Hören von selbst über "next" weitergeht. */
const AUTO_STEPS: ReadonlySet<string> = new Set(['show', 'line', 'expand', 'opening', 'scene']);

const shift = (spans: readonly SyncSpan[], by: number): SyncSpan[] =>
  by === 0 ? [...spans] : spans.map((s) => ({ t: [Math.max(0, s.t[0] - by), Math.max(0, s.t[1] - by)] as const, text: s.text }));

/**
 * WAS EIN SCHRITT SPIELT. Sein eigenes "audio" (oder das seiner Folie) gewinnt über sein Stück der langen Aufnahme; die Spannen sind die
 * eigenen (bei der langen Aufnahme in Sekunden der Datei) oder die der Folge in seinem Stück — immer relativ zurückgegeben.
 */
export function stepSound(node: Node, slide: Data | null, long: LongFile | null, playable: (ref: string) => boolean = () => true): StepSound {
  const media = readStepMedia(node.config, slide);
  const interaction = isInteractionStep(node);
  let clip: StepSound['clip'] = null;
  let sync: SyncSpan[] = [];
  /* S15 — ein erklärtes Medium ohne Datei (noch nicht angehängt): wie ohne Ton (Text und „Dalej"). */
  if (media.audio !== undefined && playable(media.audio)) {
    clip = { media: media.audio, from: 0, to: null };
    sync = [...(media.sync ?? [])];
  } else if (media.audio === undefined && long !== null && long.spans.has(node.id) && playable(long.media)) {
    const span = long.spans.get(node.id)!;
    clip = { media: long.media, from: span.from, to: span.to };
    sync = shift(media.sync ?? spansWithin(long.sync, span.from, span.to), span.from);
  }
  const wait: StepWait = interaction ? 'answer' : clip !== null && AUTO_STEPS.has(node.type) && !(node.type === 'scene' && node.config.question === true) ? 'auto' : 'tap';
  return { media, clip, sync, wait, exit: wait === 'auto' ? 'next' : null };
}

/** Die Folie eines Schrittes, wie `stepSound` sie braucht (ihre Daten), aus einer Nachschlage. */
export const slideDataOf = (node: Pick<GraphNode, 'type' | 'config'>, entity: (ref: string) => { readonly data: Data } | undefined): Data | null => {
  const s = shownSlideOf(node);
  return s === null ? null : entity(s)?.data ?? null;
};

/** Hat dieser Ablauf überhaupt etwas zu hören (ein "audio" oder "music" an einem Schritt oder seiner Folie, ein Stück der langen Aufnahme)? */
export function flowHasSound(nodes: readonly Node[], slideOf: (node: Pick<GraphNode, 'type' | 'config'>) => Data | null, long: LongFile | null, playable: (ref: string) => boolean = () => true): boolean {
  const longOk = long !== null && playable(long.media);
  return nodes.some((n) => {
    const m = readStepMedia(n.config, slideOf(n));
    return (m.audio !== undefined && playable(m.audio)) || (typeof m.music === 'string' && playable(m.music)) || (longOk && long!.spans.has(n.id));
  });
}

/** Trägt ein Schritt des Ablaufs Musik (dann gibt es den Schalter „Muzyka")? */
export const flowHasMusic = (nodes: readonly Node[], slideOf: (node: Pick<GraphNode, 'type' | 'config'>) => Data | null, playable: (ref: string) => boolean = () => true): boolean =>
  nodes.some((n) => { const m = readStepMedia(n.config, slideOf(n)).music; return typeof m === 'string' && playable(m); });

/* -- Hören: wann es weitergeht -------------------------------------------------------------------------------------------------- */

export type ListenEvent = 'enter' | 'clipEnded' | 'clipFailed' | 'answered';
export type ListenAction =
  | { readonly kind: 'play' }
  | { readonly kind: 'advance'; readonly exit: string; readonly delay: number }
  | { readonly kind: 'wait' };

/**
 * DIE REGEL DES HÖRENS. Beim Betreten: spielen, wenn es etwas gibt (auch die vorgelesene Frage); nach dem Ausschnitt einer Folie: nach
 * der Pause (Millisekunden) weiter; eine Frage, Wahl, … wartet auf die Antwort, danach auf den Tipp („Dalej" — der Ausgang folgt aus der
 * Antwort, wie beim Lesen); ohne Ausschnitt oder wenn er sich nicht spielen lässt: warten. Beim Lesen spielt nichts von selbst.
 */
export function listenAction(sound: StepSound, event: ListenEvent, mode: 'read' | 'listen', pause: number): ListenAction {
  if (mode !== 'listen') return { kind: 'wait' };
  switch (event) {
    case 'enter': return sound.clip === null ? { kind: 'wait' } : { kind: 'play' };
    case 'clipEnded': return sound.wait === 'auto' && sound.exit !== null ? { kind: 'advance', exit: sound.exit, delay: Math.round(pauseOf(pause) * 1000) } : { kind: 'wait' };
    default: return { kind: 'wait' };
  }
}

/**
 * P7 (2026-12-13) — EINE FOLIE NUR MIT FILM (kein Ausschnitt, ein "video" mit Datei): beim Hören beginnt der Film von selbst und nach
 * seinem Ende (+ Pause) geht es über "next" weiter wie nach einem Ausschnitt. Fragen, Wahlen … warten wie immer; beim Lesen nichts.
 * `hasVideo`: der Film hat eine Datei (S15).
 */
export function videoEndAction(node: Node, sound: StepSound, hasVideo: boolean, mode: 'read' | 'listen', pause: number): ListenAction {
  if (mode !== 'listen' || !hasVideo || sound.clip !== null || sound.media.video === undefined) return { kind: 'wait' };
  if (!AUTO_STEPS.has(node.type) || isInteractionStep(node) || (node.type === 'scene' && node.config.question === true)) return { kind: 'wait' };
  return { kind: 'advance', exit: 'next', delay: Math.round(pauseOf(pause) * 1000) };
}

/** Wo ein Ausschnitt beginnt: die gemerkte Sekunde, wenn sie zu DIESEM Schritt gehört, sonst 0 — nie hinter seinem Ende. */
export function startSecond(step: string, resume: { readonly step: string | null; readonly second: number } | null, length: number | null): number {
  if (resume === null || resume.step !== step || !Number.isFinite(resume.second) || resume.second <= 0) return 0;
  const s = resume.second;
  return length === null ? s : Math.max(0, Math.min(s, length - 0.5));
}

/** Die Länge eines Ausschnitts (Sekunden) aus der Dauer des Mediums — `null`: unbekannt. */
export const clipLength = (clip: StepSound['clip'], duration: number | null): number | null => {
  if (clip === null) return null;
  const end = clip.to ?? duration;
  return end === null ? null : Math.max(0, end - clip.from);
};

/**
 * 2026-12-21 — DARF DIE NÄCHSTE SEITE SCHON KOMMEN, während der Ausschnitt noch ausklingt? Ja, wenn über `exit` auf jeden Fall ein
 * gezeigter Schritt folgt (auch hinter Bedingungen und Werten) — nicht das Ende: das schliesst den Spieler und schnitte den Ton ab.
 */
export function turnsEarly(graph: { readonly nodes: readonly Pick<GraphNode, 'id' | 'type'>[]; readonly edges: readonly { readonly from: string; readonly out: string; readonly to: string }[] }, from: string, exit: string): boolean {
  const shown = (id: string | undefined, depth: number): boolean => {
    const n = id === undefined ? undefined : graph.nodes.find((x) => x.id === id);
    if (n === undefined || n.type === 'end' || depth > 12) return false;
    if (SHOWN_TYPES.has(n.type)) return true;
    const outs = graph.edges.filter((e) => e.from === n.id);
    return outs.length > 0 && outs.every((e) => shown(e.to, depth + 1));
  };
  return shown(graph.edges.find((e) => e.from === from && e.out === exit)?.to, 0);
}

const SHOWN_TYPES: ReadonlySet<string> = new Set(['show', 'expand', 'opening', 'question', 'choice', 'chapters', 'line', 'detour', 'scene', 'review']);

/** Sekunden (gehörte Zeit, aufgerundet), bis es von selbst weitergeht — `null`: die Länge ist unbekannt. `early`: die nächste Seite kommt `lead` Sekunden vor dem Ende (2026-12-24: `OVERLAP`), sonst nach der Pause. */
export function secondsToNext(length: number | null, second: number, rate: number, early: boolean, lead: number, pause: number): number | null {
  if (length === null) return null;
  const left = Math.max(0, length - second) / (rate > 0 ? rate : 1);
  return Math.max(0, Math.ceil(early ? left - lead : left + pauseOf(pause)));
}

/** „10 s zurück" (nie vor den Anfang). */
export const back10 = (second: number): number => Math.max(0, second - 10);

/** Die Sekunde, die nach aussen gemeldet wird (`onSecond`): höchstens einmal je ganzer Sekunde. */
export const secondChanged = (last: number | null, now: number): boolean => last === null || Math.floor(now) !== Math.floor(last);

/* -- Musik ---------------------------------------------------------------------------------------------------------------------- */

/** Die Musik nach einem Weg von Schritten (in der gegangenen Reihenfolge). */
export function musicAt(path: readonly string[], musicOf: (step: string) => Pick<StepMedia, 'music'>): string | null {
  let now: string | null = null;
  for (const s of path) now = musicAfter(now, musicOf(s));
  return now;
}

/**
 * Die Musik beim Wechsel auf einen Schritt: ging der Lernende einfach weiter, gilt die laufende plus dieser Schritt — auch ein zweiter
 * Besuch (eine Schleife) setzt seine Musik wieder, ein Abstecher behält die laufende; beim Öffnen, nach „Od początku" oder einem Sprung
 * zurück (`refold`) neu über den gegangenen Weg bis zu diesem Schritt.
 */
export function musicOnStep(
  running: string | null, step: string, visited: readonly string[], refold: boolean, musicOf: (step: string) => Pick<StepMedia, 'music'>
): string | null {
  if (!refold) return musicAfter(running, musicOf(step));
  const path = visited.includes(step) ? visited.slice(0, visited.indexOf(step) + 1) : [...visited, step];
  return musicAt(path, musicOf);
}

/* -- Mitlesen ------------------------------------------------------------------------------------------------------------------- */

export interface KaraokePiece {
  readonly text: string;
  /** Der Index der Spanne (`sync`), `-1`: Text zwischen den Spannen. */
  readonly span: number;
}

/**
 * DER TEXT EINER FOLIE IN STÜCKEN: jede zugeordnete Spanne ihr Stück, der Text dazwischen ungesprochen. `null`: keine Spanne fand sich
 * (dann zeigt der Spieler die Folie wie bisher — nicht gefundene Spannen hält das Spielen nie auf).
 */
export function karaokePieces(text: string, spans: readonly Pick<SyncSpan, 'text'>[]): KaraokePiece[] | null {
  if (spans.length === 0 || text.trim() === '' || !isKaraokeMarkup(text)) return null;
  const m = matchSync(text, spans);
  if (m.matched.length === 0) return null;
  const out: KaraokePiece[] = [];
  let at = 0;
  for (const p of m.matched) {
    if (p.from > at) out.push({ text: text.slice(at, p.from), span: -1 });
    out.push({ text: text.slice(p.from, p.to), span: p.span });
    at = p.to;
  }
  if (at < text.length) out.push({ text: text.slice(at), span: -1 });
  return out;
}

const plainInline = (i: Inline): boolean => i.t === 'text' || i.t === 'br';
const plainBlock = (b: Block): boolean => b.t === 'p' && b.c.every(plainInline);

/**
 * P7 (2026-12-13) — IST DER TEXT SCHLICHT? Nur Absätze aus Text und Zeilenumbrüchen (der Leser `parseMarkup`, derselbe wie `Markup`).
 * Jede Auszeichnung (fett, kursiv, Farbe, $TeX$, Link, Verweis, Fussnote, Überschrift, Liste, Zitat, Zaun, Tabelle …) → `false`:
 * das Mitlesen zeigt Text als Text und würde sie verlieren, also bleibt die Folie dann wie bisher.
 */
export function isPlainMarkup(text: string): boolean {
  try { return parseMarkup(text).every(plainBlock); } catch { return false; }
}

const emphasisInline = (i: Inline): boolean => i.t === 'text' || i.t === 'br' || ((i.t === 'b' || i.t === 'i' || i.t === 'place') && i.c.every(emphasisInline));
const emphasisBlock = (b: Block): boolean => b.t === 'p' && b.c.every(emphasisInline);

/**
 * 2026-12-23 (Eigentümer) — KANN DAS MITLESEN DIESEN TEXT TREU ZEIGEN? Wie `isPlainMarkup`, dazu **fett** und *kursiv* (auch
 * verschachtelt): die zeigt das Mitlesen mit (`emphasisOf`). So lesen Gesprächsfolien mit, deren Absätze mit „**Maja:**" beginnen.
 * 2026-12-26 — auch ein Ort (`[[Kock|map:…]]`): sein Name bleibt beim Mitlesen antippbar.
 * Alles andere (TeX, Link, Verweis, Fussnote, Farbe, Überschrift, Liste, Zitat, Zaun, Tabelle …) → `false`: die Folie bleibt wie bisher.
 */
export function isKaraokeMarkup(text: string): boolean {
  try { return parseMarkup(text).every(emphasisBlock); } catch { return false; }
}

/** Auszeichnung eines Zeichens beim Mitlesen: 0 schlicht, `BOLD`, `ITALIC` (auch beide); `HIDDEN`: ein Zeichen der Auszeichnung selbst. */
export const BOLD = 1;
export const ITALIC = 2;
export const HIDDEN = 4;

const wordChar = (c: string | undefined): boolean => c !== undefined && /[\p{L}\p{N}]/u.test(c);

/**
 * FETT UND KURSIV JE ZEICHEN — nach denselben Regeln wie der Leser `parseMarkup` (`**…**` fett, `*…*` und `_…_` kursiv, `_` nicht mitten
 * im Wort, ein schliessendes Zeichen nie nach einem Leerzeichen), je Absatz (eine Auszeichnung reicht nie über eine Leerzeile).
 * Ein Zeichen ohne Partner bleibt Text, wie im Leser. 2026-12-26: von einem Ort `[[Kock|map:…]]` bleiben die Worte; `places` bekommt, wo sie
 * stehen und wohin sie führen.
 */
export function emphasisOf(text: string, places?: PlaceStretch[]): number[] {
  const out: number[] = new Array<number>(text.length).fill(0);
  const scan = (from: number, to: number, flags: number): void => {
    let i = from;
    while (i < to) {
      const c = text[i];
      if (c === '[' && text[i + 1] === '[') {
        const end = text.indexOf(']]', i + 2);
        const p = end < 0 || end + 2 > to ? null : splitPlace(text.slice(i + 2, end));
        if (p !== null) {
          const target = readPlaceTarget(p.raw);
          const words = i + 2 + p.words.length;
          out[i] = out[i + 1] = HIDDEN;
          scan(i + 2, words, flags);
          for (let k = words; k < end + 2; k += 1) out[k] = HIDDEN;
          if (typeof target !== 'string') places?.push({ from: i + 2, to: words, target });
          i = end + 2;
          continue;
        }
      }
      if (c === '*' && text[i + 1] === '*') {
        const end = text.indexOf('**', i + 2);
        if (end > i + 2 && end + 2 <= to) {
          out[i] = out[i + 1] = out[end] = out[end + 1] = HIDDEN;
          scan(i + 2, end, flags | BOLD);
          i = end + 2;
          continue;
        }
      }
      if ((c === '*' || (c === '_' && !wordChar(text[i - 1]))) && i + 1 < to && text[i + 1] !== ' ') {
        let end = i + 1;
        while ((end = text.indexOf(c, end)) !== -1 && end < to && (text[end - 1] === ' ' || (c === '_' && wordChar(text[end + 1])))) end += 1;
        if (end > i + 1 && end !== -1 && end < to) {
          out[i] = out[end] = HIDDEN;
          scan(i + 1, end, flags | ITALIC);
          i = end + 1;
          continue;
        }
      }
      out[i] = flags;
      i += 1;
    }
  };
  const para = /\n[ \t]*\n/g;
  let at = 0;
  for (let m = para.exec(text); ; m = para.exec(text)) {
    const end = m === null ? text.length : m.index;
    scan(at, end, 0);
    if (m === null) break;
    for (let k = m.index; k < m.index + m[0].length; k += 1) out[k] = 0;
    at = m.index + m[0].length;
  }
  return out;
}

/** 2026-12-26 — the words of a place in the text and where they lead. */
export interface PlaceStretch {
  readonly from: number;
  readonly to: number;
  readonly target: PlaceTarget;
}

/** Ein Lauf gleich ausgezeichneter Zeichen eines Stücks (die Zeichen der Auszeichnung selbst fehlen). */
export interface EmphasisRun {
  readonly text: string;
  readonly bold: boolean;
  readonly italic: boolean;
  /** 2026-12-26 — the run stands in the name of a place: its number in the text, its target, its whole name. */
  readonly place?: { readonly n: number; readonly target: PlaceTarget; readonly words: string };
}

/** Die Läufe jedes Stücks (`pieces` in der Reihenfolge des Textes, wie `karaokePieces` sie gibt). */
export function piecesRuns(pieces: readonly KaraokePiece[]): EmphasisRun[][] {
  const whole = pieces.map((p) => p.text).join('');
  const places: PlaceStretch[] = [];
  const marks = emphasisOf(whole, places);
  const placeAt = (k: number): number => places.findIndex((p) => k >= p.from && k < p.to);
  const wordsOf = (p: PlaceStretch): string => { let s = ''; for (let k = p.from; k < p.to; k += 1) if (marks[k] !== HIDDEN) s += whole[k]; return s.trim(); };
  const out: EmphasisRun[][] = [];
  let at = 0;
  for (const p of pieces) {
    const runs: EmphasisRun[] = [];
    let buf = '';
    let flag = -1;
    let place = -1;
    const flush = () => {
      if (buf !== '') runs.push({ text: buf, bold: (flag & BOLD) !== 0, italic: (flag & ITALIC) !== 0, ...(place < 0 ? {} : { place: { n: place, target: places[place]!.target, words: wordsOf(places[place]!) } }) });
      buf = '';
    };
    for (let k = 0; k < p.text.length; k += 1) {
      const f = marks[at + k]!;
      if (f === HIDDEN) continue;
      const on = places.length === 0 ? -1 : placeAt(at + k);
      if (f !== flag || on !== place) { flush(); flag = f; place = on; }
      buf += p.text[k];
    }
    flush();
    out.push(runs);
    at += p.text.length;
  }
  return out;
}

/** Die Spanne, die zur Sekunde läuft (relativ zum Ausschnitt) — `-1`: keine. */
export const liveSpan = (sync: readonly SyncSpan[], second: number): number => spanAt(sync, second);

/** Einfache Auszeichnung eines Stücks weg (`**`, `__`, `#` am Zeilenanfang) — ein Stück wird als Text gezeigt. */
export const plainPiece = (s: string): string => s.replace(/\*\*|__/g, '').replace(/(^|\n)#{1,6}\s+/g, '$1');

/* -- Ohne Lücke (2026-12-24) ------------------------------------------------------------------------------------------------------ */

/*
  2026-12-24 (owner: "Czytaj / Słuchaj is completely unnecessary — only the possibility to pause, and only if there is something to
  hear"; "the new audio starts 1 second earlier, so that it is fluently connected") — there is no reading mode any more: a story with
  sound plays, and pausing is the way to read in silence (`'read'` in `listenAction` / `videoEndAction` now means "held"). The choice
  this device kept (`cg-story-mode`, also "read") is no longer read; it breaks nothing.
*/

/**
 * The next narration starts this long before the current one ends (heard seconds) — the page turns at that moment. 2026-12-25
 * (owner: "make the overlapping from one slide to the next 0.4 seconds"): 0.4 s, before 1 s.
 */
export const OVERLAP = 0.4;

/**
 * THE STEPS WHOSE SOUND IS LOADED AHEAD: the shown steps one further (`next` — the one behind the exit "next" first) and two further
 * (`then`), through steps that are not shown (conditions, values); at most `max` of each.
 */
export function stepsAhead(
  graph: { readonly nodes: readonly Pick<GraphNode, 'id' | 'type'>[]; readonly edges: readonly { readonly from: string; readonly out: string; readonly to: string }[] },
  from: string,
  max = 3
): { readonly next: string[]; readonly then: string[] } {
  const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
  const outs = (id: string) => graph.edges.filter((e) => e.from === id).sort((a, b) => (b.out === 'next' ? 1 : 0) - (a.out === 'next' ? 1 : 0));
  const shownAfter = (id: string): string[] => {
    const found: string[] = [];
    const seen = new Set<string>([id]);
    const walk = (to: string, depth: number) => {
      if (depth > 12 || seen.has(to)) return;
      seen.add(to);
      const n = byId.get(to);
      if (n === undefined || n.type === 'end') return;
      if (SHOWN_TYPES.has(n.type)) { found.push(n.id); return; }
      for (const e of outs(n.id)) walk(e.to, depth + 1);
    };
    for (const e of outs(id)) walk(e.to, 0);
    return found;
  };
  const next = shownAfter(from).slice(0, max);
  const then = [...new Set(next.flatMap(shownAfter))].filter((id) => id !== from && !next.includes(id)).slice(0, max);
  return { next, then };
}

/**
 * 2026-12-28 (owner: "if there's a question in the story, you don't know what will be the next slide") — THE STEP THAT COMES FOR SURE
 * after `from`: `null` at a step that waits for an answer, and where a condition leads to different steps or to the end. Only its
 * sound may be laid ready; every other possible one is just opened.
 */
export function sureNext(
  graph: { readonly nodes: readonly Pick<GraphNode, 'id' | 'type' | 'config'>[]; readonly edges: readonly { readonly from: string; readonly out: string; readonly to: string }[] },
  from: string
): string | null {
  const byId = new Map(graph.nodes.map((n) => [n.id, n] as const));
  const start = byId.get(from);
  if (start === undefined || isInteractionStep(start)) return null;
  const reached = new Set<string | null>();
  const seen = new Set<string>([from]);
  const walk = (id: string) => {
    if (seen.has(id)) return;
    seen.add(id);
    const n = byId.get(id);
    if (n !== undefined && SHOWN_TYPES.has(n.type)) { reached.add(id); return; }
    const outs = graph.edges.filter((e) => e.from === id);
    if (n === undefined || n.type === 'end' || outs.length === 0) { reached.add(null); return; }
    for (const e of outs) walk(e.to);
  };
  for (const e of graph.edges) if (e.from === from) walk(e.to);
  return reached.size === 1 ? [...reached][0]! : null;
}
