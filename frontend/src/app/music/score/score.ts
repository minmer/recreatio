/**
 * 2026-12-25 — THE SHARED SCORE CORE: what a score says, read from MusicXML (`musicxml.ts`, `.mxl` in `mxl.ts`). The Cantorium
 * records against it; the music feature of the Scriptorium (not built yet) will build on the same model and parser
 * (documentation/MUSIC.md). Times inside a score are in quarter notes from its start; the tempo map (`tempo.ts`) turns them into
 * seconds. Pure types.
 */

export type Syllabic = 'single' | 'begin' | 'middle' | 'end';

export interface ScoreLyric {
  readonly text: string;
  readonly syllabic: Syllabic;
  /** A melisma line follows (the syllable is held over the next notes). */
  readonly extend?: boolean;
}

export interface ScoreNote {
  /** Stable within the score: `<part>/<voice>/<index of the note in that voice>`. */
  readonly id: string;
  /** 1-based measure index (the n-th measure, not the printed number) and the printed number. */
  readonly measure: number;
  readonly measureLabel: string;
  /** Quarter notes from the start of the score. */
  readonly start: number;
  readonly duration: number;
  /** MIDI number with alterations (60 = C4); `null` for a rest. A microtonal alter gives a fraction. */
  readonly midi: number | null;
  /** Unpitched (percussion, vocal percussion): the display step decides the line, `midi` is that position's pitch. */
  readonly unpitched?: boolean;
  readonly tieStart: boolean;
  readonly tieStop: boolean;
  readonly grace?: boolean;
  /** Further notes of a chord written in the same voice (the first, highest note is this one). */
  readonly chord?: readonly number[];
  readonly lyric?: ScoreLyric;
  /** The dynamics mark in force (`p`, `mf`, `ff` …), if any. */
  readonly dynamic?: string;
  /** Instrument or sound name on percussion staves (kick, snare …), when the file says it. */
  readonly sound?: string;
  /** 2026-12-27 — The writing lets the singer breathe after this note: a breath mark, a caesura, a fermata on it, a double bar behind it. */
  readonly breakAfter?: BreakMark;
}

export type BreakMark = 'breath' | 'caesura' | 'fermata' | 'bar';

export interface ScoreVoice {
  readonly partId: string;
  readonly voice: string;
  readonly staff?: number;
  /** A readable name: the part's name, with the voice when the part has several. */
  readonly name: string;
  readonly notes: readonly ScoreNote[];
}

export interface ScorePart {
  readonly id: string;
  readonly name: string;
  readonly abbreviation?: string;
  readonly voices: readonly ScoreVoice[];
  /** A percussion part (vocal percussion is written this way). */
  readonly percussion: boolean;
  /** Written → sounding, in semitones (`<transpose>`; −12 for a tenor written in the treble clef with 8 below). */
  readonly transpose?: number;
}

/** Quarter notes per minute from `at` (quarters) on. */
export interface TempoPoint {
  readonly at: number;
  readonly bpm: number;
}

export interface TimeSignature {
  readonly at: number;
  readonly measure: number;
  readonly beats: number;
  readonly beatType: number;
}

export interface KeySignature {
  readonly at: number;
  readonly fifths: number;
  readonly mode: string;
}

export interface DynamicMark {
  readonly at: number;
  readonly partId: string;
  readonly value: string;
}

export interface Measure {
  readonly index: number;
  readonly label: string;
  readonly start: number;
  readonly length: number;
}

export interface Score {
  readonly title: string;
  readonly composer?: string;
  readonly lyricist?: string;
  readonly parts: readonly ScorePart[];
  readonly tempo: readonly TempoPoint[];
  readonly times: readonly TimeSignature[];
  readonly keys: readonly KeySignature[];
  readonly dynamics: readonly DynamicMark[];
  readonly measures: readonly Measure[];
  /** Length in quarter notes. */
  readonly length: number;
}

/**
 * A sounding note of one voice in seconds, ties merged (`timedNotes` in `tempo.ts`): what a singer is expected to sing.
 * Rests are not notes; a chord counts with its first note.
 */
export interface TimedNote {
  readonly id: string;
  /** Index among the timed notes of this voice. */
  readonly index: number;
  readonly start: number;
  readonly end: number;
  readonly startQ: number;
  readonly endQ: number;
  readonly midi: number;
  readonly measure: number;
  /** 1-based beat inside the measure, fractional (2.5 = the "and" of beat 2). */
  readonly beat: number;
  readonly lyric?: string;
  readonly syllabic?: Syllabic;
  readonly dynamic?: string;
  readonly unpitched?: boolean;
  /** `ScoreNote.breakAfter` (of the last of tied notes). */
  readonly breakAfter?: BreakMark;
}
