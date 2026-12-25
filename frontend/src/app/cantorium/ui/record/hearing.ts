/**
 * 2026-12-25 — WHAT I HEAR IN MY HEADPHONES WHILE I SING (documentation/CANTORIUM.md "Recording engine", decision 47): the singer's
 * choice of sources, one switch and one level each —
 *
 *   me        my own voice, live (the soft monitor, `engine/monitor.ts`);
 *   part      my part: the guide synth of the voice I sing (the "podkład" of my voice);
 *   others    the score's other voices (their guide synth; a voice already recorded is heard as its take while `tracks` is on);
 *   tracks    the other tracks already recorded (their playing take);
 *   earlier   my earlier take: the armed track's playing take (for a retake or a double that follows it);
 *   reference a reference tone, the first note of my voice, before the count-in.
 *
 * Five presets set the five voice switches at once (`PRESETS`); any other mix is "my own mix". The levels stay as they were set,
 * a preset only turns sources on and off. The click is not here: it is the session's metronome (the transport bar), shown beside
 * the choice. The count-in always sounds. Playback outside a take is not changed by the choice: it plays the whole session at
 * these levels (`playbackLevels`).
 *
 * Kept per device in localStorage (the headphones belong to the device), never sent. Pure apart from `loadHearing`/`saveHearing`.
 */

import type { HeadphoneLevels } from './rig';

const KEY = 'cantorium.hearing.v1';

export interface Hearing {
  readonly me: boolean;
  readonly meDb: number;
  readonly part: boolean;
  readonly partDb: number;
  readonly others: boolean;
  readonly othersDb: number;
  readonly tracks: boolean;
  readonly tracksDb: number;
  readonly earlier: boolean;
  readonly earlierDb: number;
  readonly reference: boolean;
}

/** The sources a preset switches, in the order they are shown. */
export const VOICE_SOURCES = ['me', 'part', 'others', 'tracks', 'earlier'] as const;
export type VoiceSource = typeof VOICE_SOURCES[number];

/** The level field of each source. */
export const LEVEL_OF: Readonly<Record<VoiceSource, 'meDb' | 'partDb' | 'othersDb' | 'tracksDb' | 'earlierDb'>> = {
  me: 'meDb', part: 'partDb', others: 'othersDb', tracks: 'tracksDb', earlier: 'earlierDb'
};

/** The mix before anyone chose: the other voices and the recorded tracks, without the monitor (as it always was). */
export const HEARING_DEFAULT: Hearing = {
  me: false, meDb: -6, part: false, partDb: -18, others: true, othersDb: -12, tracks: true, tracksDb: -6, earlier: false, earlierDb: -12, reference: false
};

export const PRESETS = ['me', 'part', 'choir', 'all', 'backing'] as const;
export type HearPreset = typeof PRESETS[number];

type Switches = Readonly<Record<VoiceSource, boolean>>;

const PRESET_SWITCHES: Readonly<Record<HearPreset, Switches>> = {
  /** Only my voice. */
  me: { me: true, part: false, others: false, tracks: false, earlier: false },
  /** My voice and my part. */
  part: { me: true, part: true, others: false, tracks: false, earlier: false },
  /** My voice and the others (the choir without my part). */
  choir: { me: true, part: false, others: true, tracks: true, earlier: false },
  /** Everything: my voice, my part, the other voices, the recorded tracks. */
  all: { me: true, part: true, others: true, tracks: true, earlier: false },
  /** Only the others, without my voice. */
  backing: { me: false, part: false, others: true, tracks: true, earlier: false }
};

/** The preset this mix is, or 'custom'. Pure. */
export function presetOf(h: Hearing): HearPreset | 'custom' {
  for (const p of PRESETS) if (VOICE_SOURCES.every((s) => h[s] === PRESET_SWITCHES[p][s])) return p;
  return 'custom';
}

/** The mix with a preset's switches (the levels kept). Pure. */
export const withPreset = (h: Hearing, p: HearPreset): Hearing => ({ ...h, ...PRESET_SWITCHES[p] });

/** What a take plays (`rig.ts` `headphoneSources`): a source switched off is left out. Pure. */
export function takeLevels(h: Hearing): HeadphoneLevels {
  return {
    guideDb: h.others ? h.othersDb : null,
    ownGuideDb: h.part ? h.partDb : null,
    tracksDb: h.tracks ? h.tracksDb : null,
    ownTakeDb: h.earlier ? h.earlierDb : null,
    reference: h.reference
  };
}

/** What playback outside a take plays: the whole session at the chosen levels (no voice is "mine" there). Pure. */
export function playbackLevels(h: Hearing): HeadphoneLevels {
  return { guideDb: h.othersDb, ownGuideDb: null, tracksDb: h.tracksDb, ownTakeDb: null, reference: false };
}

const DB_MIN = -40;
const dbOr = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(DB_MIN, Math.min(0, Math.round(v))) : d);
const onOr = (v: unknown, d: boolean): boolean => (typeof v === 'boolean' ? v : d);

/** A stored value read back, every field checked (an unknown or broken field takes the default). Pure. */
export function cleanHearing(v: unknown): Hearing {
  const o = typeof v === 'object' && v !== null ? v as Partial<Record<keyof Hearing, unknown>> : {};
  const d = HEARING_DEFAULT;
  return {
    me: onOr(o.me, d.me), meDb: dbOr(o.meDb, d.meDb),
    part: onOr(o.part, d.part), partDb: dbOr(o.partDb, d.partDb),
    others: onOr(o.others, d.others), othersDb: dbOr(o.othersDb, d.othersDb),
    tracks: onOr(o.tracks, d.tracks), tracksDb: dbOr(o.tracksDb, d.tracksDb),
    earlier: onOr(o.earlier, d.earlier), earlierDb: dbOr(o.earlierDb, d.earlierDb),
    reference: onOr(o.reference, d.reference)
  };
}

export function loadHearing(): Hearing {
  try {
    const raw = localStorage.getItem(KEY);
    return cleanHearing(raw === null ? null : JSON.parse(raw));
  } catch {
    return HEARING_DEFAULT;
  }
}

export function saveHearing(h: Hearing): void {
  try { localStorage.setItem(KEY, JSON.stringify(h)); } catch { /* storage full or closed: only this device forgets */ }
}
