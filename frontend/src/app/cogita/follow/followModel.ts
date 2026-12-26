/**
 * 2026-11-24 (Eigentümer: „Tryb prowadzony") — DIE KLASSE FOLGT DER LEHRERIN: eine dauernde Stunde (Sitzung `lesson` im Bereich der
 * Klasse, config `{ follow: true }`), bis die Lehrerin sie beendet. Ihr Gerät schickt NUR Inhalt — die Karte (Widok, Kamera, das
 * Gewählte, der Modus, der Tag-Ausschnitt), eine Folie, eine Frage (eine Abstimmung wie in jeder Stunde), einen Schritt einer
 * Erzählung — nie ihre eigenen Werkzeuge (QR-Code, Konsole, Menüs). Darum behalten die Schüler das zuletzt Geschickte, solange sie
 * etwas anderes zeigt („angeheftet"). Rein: dieselbe Rechnung für Schüler, Leinwand und Prüfung (`scripts/app-follow-check.mjs`).
 *
 * <code>
 *   follow-map    { view, cam: SharedCam | null, chosen: { kind, id } | null, mode, slice: [tag…], at }   die Karte (nur bei Änderung,
 *                 nach dem Stillstand der Kamera)
 *   follow-show   { kind: 'map', at }                                                                      zurück zur Karte
 *   step          wie jede Stunde (`LessonStepEvent`): eine Folie (show) mit ihrem Eintrag, das Ende, …
 *   follow-pupils { show: 'front' | 'same' }                                                               what the pupils' devices show
 *   question      wie jede Stunde: eine Frage öffnet die Abstimmung; `answer` (versiegelt für die Przyjęcia), `reveal`
 * </code>
 * Was gezeigt wird: das jüngere von `follow-show` und `step` (nach seq). Die Kamera wird als Ausschnitt geschickt (Mitte, Drehung,
 * Neigung, wie viel Boden in Breite und Höhe zu sehen ist) — jedes Gerät rechnet daraus seinen Zoom.
 */

import type { Opened } from '../sessionEvents';

export const FOLLOW_MAP = 'follow-map';
export const FOLLOW_SHOW = 'follow-show';
/**
 * 2026-12-07 (Eigentümer: „ein Panel, in dem ich entscheide, was die Live-Ansicht tut") — WAS DIE KLASSE GERADE TUT:
 *   mirror   gespiegelt: die Schüler sehen genau, was die Lehrerin zeigt (Karte, Folie, Frage) — bisher das Einzige;
 *   explore  selbst erkunden: die eigene Karte in voller Grösse, zum Bedienen, mit dem eigenen Fortschritt — dort, wohin die
 *            Lehrerin sie gestellt hat (`focus`: ihre Karte, ihr gewählter Turm oder Weg); „Alle hierher" stellt sie neu hin;
 *   path     ab hier selbst (2026-12-07, Eigentümer: „sie müssen von einer bestimmten Folie aus anfangen, sich die Folie aber selbst
 *            ansehen können"): jeder Schüler hat DEN WEG DER LEHRERIN offen, an IHRER Folie (`run`), und geht selbst weiter —
 *            vor, zurück, mit eigenen Antworten, die für ihn zählen. Schliesst er den Weg, ist er auf seiner Karte (wie explore).
 *            „Alle hierher" öffnet ihn bei allen neu an der jetzigen Folie der Lehrerin;
 *   free     frei: nichts liegt über der Seite der Klasse.
 * <code>follow-mode { mode, focus: FollowMapState | null, run: { flow, step } | null, at }</code> — der jüngste gilt; ohne einen: mirror.
 */
export const FOLLOW_MODE = 'follow-mode';
export type FollowMode = 'mirror' | 'path' | 'explore' | 'free';
export const FOLLOW_MODES: readonly FollowMode[] = ['mirror', 'path', 'explore', 'free'];
/**
 * 2026-12-26 (COGITA-ORDER F4) — WHAT THE PUPILS' DEVICES SHOW between questions: `front` — "Look to the front" (a big screen is there),
 * `same` — what the big screen shows (also every lesson from before). The youngest of `config.pupils` (a lesson begins) and
 * `follow-pupils` (the teacher changes it) holds. A question always comes by itself.
 */
export const FOLLOW_PUPILS = 'follow-pupils';
export type PupilsShow = 'front' | 'same';
export const PUPILS_SHOWS: readonly PupilsShow[] = ['front', 'same'];
export const readPupilsShow = (v: unknown): PupilsShow | null => ((PUPILS_SHOWS as readonly unknown[]).includes(v) ? v as PupilsShow : null);
/** Do the pupils' devices follow this word yet (package 5, `PupilFront.tsx`)? Until then the desk does not offer the choice. */
export const PUPILS_FRONT_BUILT: boolean = false;

/**
 * Wo die Schüler im Modus `path` beginnen: der Weg und die Folie der Lehrerin; `at`: wann (jede neue Meldung öffnet neu).
 * 2026-12-26 (F5) — optional: `episode` (the story is played by its own player), `lab` (a laboratory instead of a flow), `resume` (who has
 * a place of their own goes on there; `step` is for the others).
 */
export interface FollowRun { readonly flow: string; readonly step: string; readonly at: number; readonly episode?: string; readonly lab?: string; readonly resume?: true }
export const readRun = (v: unknown, at: number): FollowRun | null => {
  if (typeof v !== 'object' || v === null) return null;
  const r = v as { flow?: unknown; step?: unknown; episode?: unknown; lab?: unknown; resume?: unknown };
  return typeof r.flow === 'string' && r.flow !== '' && typeof r.step === 'string' && r.step !== '' ? {
    flow: r.flow, step: r.step, at,
    ...(typeof r.episode === 'string' && r.episode !== '' ? { episode: r.episode } : {}),
    ...(typeof r.lab === 'string' && r.lab !== '' ? { lab: r.lab } : {}),
    ...(r.resume === true ? { resume: true as const } : {})
  } : null;
};
export const readFollowMode = (v: unknown): FollowMode | null => (FOLLOW_MODES as readonly unknown[]).includes(v) ? v as FollowMode : null;

/** Die Kamera als Ausschnitt des Bodens — unabhängig von der Grösse des Bildschirms. */
export interface SharedCam {
  readonly cx: number;
  readonly cy: number;
  readonly rot: number;
  readonly fore: number;
  /** Wie viele Bodeneinheiten in der Breite und Höhe zu sehen sind. */
  readonly spanW: number;
  readonly spanH: number;
}

interface FollowChosen { readonly kind: string; readonly id: string }

export interface FollowMapState {
  readonly view: string;
  readonly cam: SharedCam | null;
  readonly chosen: FollowChosen | null;
  readonly mode: string;
  readonly slice: readonly string[];
  readonly at: number;
}

export interface FollowConfig {
  readonly title: string;
  readonly follow: true;
  readonly classArea: string;
  readonly library: string;
}

export const isFollowConfig = (c: unknown): c is FollowConfig =>
  typeof c === 'object' && c !== null && (c as { follow?: unknown }).follow === true;

/** Was die Schüler gerade sehen. */
type FollowContent = 'none' | 'map' | 'slide' | 'question' | 'choice';

interface FollowNow {
  readonly config: FollowConfig | null;
  readonly map: FollowMapState | null;
  readonly content: FollowContent;
  readonly mode: FollowMode;
  /** Modus `path`: der Weg und die Folie, an der jeder selbst beginnt. */
  readonly run: FollowRun | null;
  /** Die Nummer des jüngsten `follow-mode` (-1: keiner). */
  readonly modeSeq: number;
  /** What the pupils' devices show between questions. */
  readonly pupils: PupilsShow;
  /** Wann (Uhr des Dienstes, ms) die Lehrerin der Klasse zuletzt etwas gezeigt hat — wer zuletzt kam, liegt oben (`classes/stage.ts`). */
  readonly lastAt: number;
}

const num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

/** Eine Kamera aus einem Ereignis — duldsam (was nicht stimmt, gilt nicht). */
export function readCam(v: unknown): SharedCam | null {
  if (typeof v !== 'object' || v === null) return null;
  const c = v as Record<string, unknown>;
  if (![c.cx, c.cy, c.rot, c.fore, c.spanW, c.spanH].every(num) || (c.spanW as number) <= 0 || (c.spanH as number) <= 0) return null;
  return { cx: c.cx as number, cy: c.cy as number, rot: c.rot as number, fore: c.fore as number, spanW: c.spanW as number, spanH: c.spanH as number };
}

export function readMapState(v: unknown): FollowMapState | null {
  if (typeof v !== 'object' || v === null) return null;
  const m = v as Record<string, unknown>;
  if (typeof m.view !== 'string' || m.view === '') return null;
  const ch = m.chosen as Record<string, unknown> | null | undefined;
  return {
    view: m.view,
    cam: readCam(m.cam),
    chosen: ch !== null && typeof ch === 'object' && typeof ch.kind === 'string' && typeof ch.id === 'string' ? { kind: ch.kind, id: ch.id } : null,
    mode: typeof m.mode === 'string' ? m.mode : 'all',
    slice: Array.isArray(m.slice) ? m.slice.filter((x): x is string => typeof x === 'string') : [],
    at: num(m.at) ? m.at : 0
  };
}

/** Der Zoom eines Geräts aus dem Ausschnitt: so viel Boden wie bei der Lehrerin — ganz zu sehen. */
export const zoomFor = (cam: SharedCam, w: number, h: number): number => Math.max(0.01, Math.min(w / cam.spanW, h / cam.spanH));

/** Zwei Kameras gleich (für „nur bei Änderung")? */
function sameCam(a: SharedCam | null, b: SharedCam | null): boolean {
  if (a === null || b === null) return a === b;
  const near = (x: number, y: number, eps: number) => Math.abs(x - y) <= eps;
  const span = Math.max(a.spanW, a.spanH);
  return near(a.cx, b.cx, span * 0.005) && near(a.cy, b.cy, span * 0.005) && near(a.rot, b.rot, 0.5) && near(a.fore, b.fore, 0.005)
    && near(a.spanW, b.spanW, a.spanW * 0.01) && near(a.spanH, b.spanH, a.spanH * 0.01);
}

/** Zwei Zustände der Karte gleich (die Zeit zählt nicht)? */
const sameMap = (a: FollowMapState | null, b: FollowMapState | null): boolean =>
  a === null || b === null ? a === b
    : a.view === b.view && a.mode === b.mode && a.slice.join('|') === b.slice.join('|')
      && (a.chosen?.kind ?? '') === (b.chosen?.kind ?? '') && (a.chosen?.id ?? '') === (b.chosen?.id ?? '') && sameCam(a.cam, b.cam);

/**
 * WAS GERADE GILT — aus den Ereignissen der Sitzung (geöffnet). Die Karte: der letzte `follow-map`. Der Inhalt: das jüngere von
 * `follow-show` (zurück zur Karte) und `step` (eine Folie, eine Frage, eine Wahl; das Ende einer Erzählung → Karte).
 */
export function followNow(opened: readonly Opened[], closed = false): FollowNow {
  let config: FollowConfig | null = null;
  let map: FollowMapState | null = null;
  let lastShowSeq = -1;
  let lastStep: { seq: number; kind: string } | null = null;
  let mode: FollowMode = 'mirror';
  let modeSeq = -1;
  let focus: FollowMapState | null = null;
  let run: FollowRun | null = null;
  let lastAt = 0;
  let pupils: PupilsShow | null = null;
  for (const o of opened) {
    const body = o.body;
    if (o.event.kind === FOLLOW_MAP || o.event.kind === FOLLOW_SHOW || o.event.kind === FOLLOW_MODE || o.event.kind === 'step') {
      const at = Date.parse(o.event.createdAt);
      if (Number.isFinite(at)) lastAt = Math.max(lastAt, at);
    }
    switch (o.event.kind) {
      case FOLLOW_MODE: {
        const b = (typeof body === 'object' && body !== null ? body : {}) as { mode?: unknown; focus?: unknown; run?: unknown; at?: unknown };
        const m = readFollowMode(b.mode);
        if (m !== null && o.event.seq > modeSeq) {
          mode = m; modeSeq = o.event.seq; focus = readMapState(b.focus);
          run = m === 'path' ? readRun(b.run, num(b.at) ? b.at : o.event.seq) : null;
          /* Ohne Weg und Folie ist „ab hier selbst" nur „selbst erkunden". */
          if (m === 'path' && run === null) mode = 'explore';
        }
        break;
      }
      case 'config': if (isFollowConfig(body)) { config = body; pupils = readPupilsShow((body as { pupils?: unknown }).pupils) ?? pupils; } break;
      case FOLLOW_PUPILS: pupils = readPupilsShow((body as { show?: unknown } | null)?.show) ?? pupils; break;
      case FOLLOW_MAP: { const m = readMapState(body); if (m !== null) map = m; break; }
      case FOLLOW_SHOW: lastShowSeq = Math.max(lastShowSeq, o.event.seq); break;
      case 'step': if (typeof body === 'object' && body !== null && typeof (body as { kind?: unknown }).kind === 'string') lastStep = { seq: o.event.seq, kind: (body as { kind: string }).kind }; break;
      default: break;
    }
  }
  const show: PupilsShow = pupils ?? 'same';
  if (closed || config === null) return { config, map, content: 'none', mode, run, modeSeq, pupils: show, lastAt };
  /* Selbst erkunden: nur die Karte, dort, wohin die Lehrerin sie gestellt hat; frei: nichts. */
  if (mode === 'explore' || mode === 'path') { const at = focus ?? map; return { config, map: at, content: at === null ? 'none' : 'map', mode, run, modeSeq, pupils: show, lastAt }; }
  if (mode === 'free') return { config, map, content: 'none', mode, run, modeSeq, pupils: show, lastAt };
  let content: FollowContent = map === null ? 'none' : 'map';
  if (lastStep !== null && lastStep.seq > lastShowSeq && lastStep.seq > modeSeq) {
    content = lastStep.kind === 'show' ? 'slide' : lastStep.kind === 'question' ? 'question' : lastStep.kind === 'choice' || lastStep.kind === 'chapters' ? 'choice' : content;
  }
  return { config, map, content, mode, run, modeSeq, pupils: show, lastAt };
}

/**
 * DAS VERÖFFENTLICHEN der Lehrerin (rein): was sie gerade zeigt (`current`) und was die Klasse zuletzt bekam (`sent`). Ist das Bild
 * angehalten, geht nichts hinaus; „Pokaż uczniom" (`force`) schickt trotzdem. Nur Änderungen gehen hinaus.
 */
interface PublishState {
  readonly frozen: boolean;
  readonly currentMap: FollowMapState | null;
  readonly sentMap: FollowMapState | null;
}

export function mapToSend(s: PublishState, force = false): FollowMapState | null {
  if (s.currentMap === null) return null;
  if (s.frozen && !force) return null;
  if (!force && sameMap(s.currentMap, s.sentMap)) return null;
  return s.currentMap;
}
