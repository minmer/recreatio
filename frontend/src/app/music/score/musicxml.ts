/**
 * 2026-12-25 — MUSICXML → THE SCORE MODEL (documentation/MUSIC.md, "What is read"). Partwise MusicXML 3.1/4.0; a timewise file is
 * turned partwise first. DOM-free (`xml.ts`), so it runs in a worker and in Node.
 *
 * Read: the part list (names, abbreviations, score instruments), divisions and their changes, notes (pitch → MIDI with alter,
 * unpitched display position → MIDI with `unpitched`, rests, chords, grace and cue notes, ties from `<tie>` and `<tied>`,
 * `<time-modification>` through the durations), `<backup>`/`<forward>`, voices and staves, lyrics (the first verse; syllabic,
 * text, extend; elisions join with their text or "‿"), dynamics (`<dynamics>` and `<sound dynamics>` as the nearest mark),
 * wedges (marks `crescendo`, `diminuendo`, `wedge-stop`), tempo (`<sound tempo>`, else `<metronome>` with beat unit and dots;
 * 120 before the first mark unless it stands in the first measure), time and key signatures (keys at concert pitch), measure
 * numbers (an implicit pickup keeps its label "0"; a measure is as long as its parts fill it), transposing parts
 * (`<transpose>`: notes are stored at SOUNDING pitch, the part keeps `transpose`), title, composer and lyricist. Not read:
 * repeats and jumps (not expanded), articulations, slurs, layout. Errors are stable codes: `score.badXml`, `score.notMusicXml`.
 */

import type { BreakMark, DynamicMark, KeySignature, Measure, Score, ScoreLyric, ScoreNote, ScorePart, ScoreVoice, Syllabic, TempoPoint, TimeSignature } from './score';
import { child, childrenOf, numberOf, parseXml, textOf, type XmlElement } from './xml';

type Mutable<T> = { -readonly [K in keyof T]: T[K] };

const STEP: Readonly<Record<string, number>> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
/** Beat units of `<metronome>` in quarter notes. */
const UNIT: Readonly<Record<string, number>> = {
  maxima: 32, long: 16, breve: 8, whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125, '64th': 0.0625, '128th': 0.03125
};
/** MIDI velocities of the marks (`<sound dynamics>` is a percentage of forte = 90). */
const VELOCITY: readonly (readonly [string, number])[] = [['ppp', 16], ['pp', 33], ['p', 49], ['mp', 64], ['mf', 80], ['f', 96], ['ff', 112], ['fff', 126]];
const WEDGE: Readonly<Record<string, string>> = { crescendo: 'crescendo', diminuendo: 'diminuendo', stop: 'wedge-stop' };
const WEDGE_VALUES = new Set(Object.values(WEDGE));
const EPS = 1e-9;

interface Member { readonly midi: number | null; readonly tieStart: boolean; readonly tieStop: boolean }

/** A note while reading: its place as (measure, offset in quarters) until the measures are laid out. */
interface RawNote {
  readonly voice: string;
  readonly staff: number;
  readonly mi: number;
  readonly offset: number;
  readonly duration: number;
  readonly unpitched: boolean;
  readonly grace: boolean;
  readonly members: Member[];
  lyrics?: { readonly key: string; readonly lyric: ScoreLyric }[];
  sound?: string;
  breakAfter?: BreakMark;
}

/** Something placed in time inside one part. */
interface Placed<T> { readonly mi: number; readonly offset: number; readonly value: T }

interface PartRead {
  readonly id: string;
  readonly name: string;
  readonly abbreviation?: string;
  readonly notes: RawNote[];
  readonly tempo: Placed<number>[];
  readonly dynamics: Placed<string>[];
  readonly times: Placed<{ beats: number; beatType: number }>[];
  readonly keys: Placed<{ fifths: number; mode: string }>[];
  /** Measures with a double (or final) bar at their end. */
  readonly closed: Set<number>;
  percussion: boolean;
  transpose?: number;
}

interface MeasureHead { label: string; content: number }

const finite = (x: number): boolean => Number.isFinite(x);

/** `<per-minute>` may say "c. 92" or "92-96": the first number. */
function firstNumber(s: string): number {
  let i = 0;
  while (i < s.length && !(s.charCodeAt(i) >= 48 && s.charCodeAt(i) <= 57)) i++;
  const v = parseFloat(s.slice(i));
  return Number.isFinite(v) ? v : NaN;
}

/** Quarters per minute of a `<metronome>`, or NaN (metric modulations and complex metronomes are not tempi). */
function metronomeBpm(m: XmlElement): number {
  const units = childrenOf(m, 'beat-unit');
  if (units.length !== 1 || child(m, 'per-minute') === undefined) return NaN;
  const unit = UNIT[units[0]!.text.trim()];
  if (unit === undefined) return NaN;
  const dots = childrenOf(m, 'beat-unit-dot').length;
  return firstNumber(textOf(m, 'per-minute')) * unit * (2 - 2 ** -dots);
}

function nearestMark(percent: number): string {
  const velocity = percent * 0.9;
  let best = VELOCITY[0]!;
  for (const v of VELOCITY) if (Math.abs(v[1] - velocity) < Math.abs(best[1] - velocity)) best = v;
  return best[0];
}

const asSyllabic = (s: string): Syllabic => (s === 'begin' || s === 'middle' || s === 'end' ? s : 'single');

/** One `<lyric>`: syllables joined over elisions; `undefined` for a lyric without text (an extend line alone). */
function readLyric(el: XmlElement): ScoreLyric | undefined {
  let text = '';
  let first: Syllabic | undefined;
  let last: Syllabic = 'single';
  let syllabic: Syllabic | undefined;
  let joiner = '';
  let extend = false;
  let any = false;
  for (const c of el.children) {
    if (c.name === 'syllabic') syllabic = asSyllabic(c.text.trim());
    else if (c.name === 'text') {
      const s = syllabic ?? 'single';
      text += joiner + c.text.trim();
      joiner = '';
      if (first === undefined) first = s;
      last = s;
      syllabic = undefined;
      any = true;
    } else if (c.name === 'elision') joiner = c.text.trim() === '' ? '\u203f' : c.text.trim();
    else if (c.name === 'extend') { const type = c.attrs.type; extend = type === undefined || type === 'start'; }
  }
  if (!any || first === undefined) return undefined;
  const begins = first === 'single' || first === 'begin';
  const ends = last === 'single' || last === 'end';
  const combined: Syllabic = begins ? (ends ? 'single' : 'begin') : ends ? 'end' : 'middle';
  return extend ? { text, syllabic: combined, extend: true } : { text, syllabic: combined };
}

/** What the reader uses of a `<note>`, found in one pass over its children. */
interface NoteFields {
  grace: boolean;
  chord: boolean;
  cue: boolean;
  /** In divisions. */
  duration: number;
  pitch?: XmlElement;
  unpitched?: XmlElement;
  tieStart: boolean;
  tieStop: boolean;
  voice: string;
  staff: number;
  lyrics?: XmlElement[];
  instrument?: string;
  breakAfter?: BreakMark;
}

/** The bar styles that close a section, and what a `<notations>` child says about a breath after its note. */
const CLOSING = new Set(['light-light', 'light-heavy', 'heavy-light', 'heavy-heavy']);
function breakOf(n: XmlElement): BreakMark | undefined {
  if (n.name === 'fermata') return 'fermata';
  if (n.name !== 'articulations') return undefined;
  return child(n, 'caesura') !== undefined ? 'caesura' : child(n, 'breath-mark') !== undefined ? 'breath' : undefined;
}

function noteFields(el: XmlElement): NoteFields {
  const f: NoteFields = { grace: false, chord: false, cue: false, duration: 0, tieStart: false, tieStop: false, voice: '1', staff: 1 };
  const tie = (type: string | undefined): void => {
    if (type === 'start' || type === 'continue') f.tieStart = true;
    if (type === 'stop' || type === 'continue') f.tieStop = true;
  };
  for (const c of el.children) {
    switch (c.name) {
      case 'grace': f.grace = true; break;
      case 'chord': f.chord = true; break;
      case 'cue': f.cue = true; break;
      case 'duration': { const d = Number(c.text.trim()); if (finite(d)) f.duration = d; break; }
      case 'pitch': f.pitch = c; break;
      case 'unpitched': f.unpitched = c; break;
      case 'tie': tie(c.attrs.type); break;
      case 'notations': for (const t of c.children) if (t.name === 'tied') tie(t.attrs.type); else f.breakAfter ??= breakOf(t); break;
      case 'voice': { const v = c.text.trim(); if (v !== '') f.voice = v; break; }
      case 'staff': { const st = Number(c.text.trim()); if (c.text.trim() !== '' && finite(st)) f.staff = st; break; }
      case 'lyric': (f.lyrics ??= []).push(c); break;
      case 'instrument': if (c.attrs.id !== undefined) f.instrument = c.attrs.id; break;
      default: break;
    }
  }
  return f;
}

/** The part list: names, abbreviations and the instrument names of each part. */
function readPartList(root: XmlElement): Map<string, { name: string; abbreviation?: string; instruments: Map<string, string> }> {
  const out = new Map<string, { name: string; abbreviation?: string; instruments: Map<string, string> }>();
  for (const sp of childrenOf(child(root, 'part-list'), 'score-part')) {
    const id = sp.attrs.id ?? '';
    const instruments = new Map<string, string>();
    for (const si of childrenOf(sp, 'score-instrument')) {
      const name = textOf(si, 'instrument-name');
      if (si.attrs.id !== undefined && name !== '') instruments.set(si.attrs.id, name);
    }
    const abbreviation = textOf(sp, 'part-abbreviation');
    out.set(id, abbreviation === '' ? { name: textOf(sp, 'part-name'), instruments } : { name: textOf(sp, 'part-name'), abbreviation, instruments });
  }
  return out;
}

/** A timewise score's measures regrouped per part (the same element trees, no copy of their contents). */
function partsOfTimewise(root: XmlElement): { id: string; measures: XmlElement[] }[] {
  const byId = new Map<string, XmlElement[]>();
  for (const m of childrenOf(root, 'measure')) {
    for (const p of childrenOf(m, 'part')) {
      const id = p.attrs.id ?? '';
      let list = byId.get(id);
      if (list === undefined) { list = []; byId.set(id, list); }
      list.push({ name: 'measure', attrs: m.attrs, children: p.children, text: '' });
    }
  }
  return [...byId].map(([id, measures]) => ({ id, measures }));
}

/** Walk one part's measures: notes, directions, attributes, with a cursor in quarters per measure. */
function readPart(id: string, measures: readonly XmlElement[], head: MeasureHead[], info: { name: string; abbreviation?: string; instruments: Map<string, string> } | undefined): PartRead {
  const part: PartRead = {
    id, name: info?.name ?? id, notes: [], tempo: [], dynamics: [], times: [], keys: [], closed: new Set(), percussion: false,
    ...(info?.abbreviation !== undefined ? { abbreviation: info.abbreviation } : {})
  };
  let divisions = 1;
  let transpose = 0;
  for (let mi = 0; mi < measures.length; mi++) {
    const measure = measures[mi]!;
    let h = head[mi];
    if (h === undefined) { h = { label: measure.attrs.number ?? String(mi + 1), content: 0 }; head[mi] = h; }
    let cursor = 0;
    let reach = 0;
    let last: RawNote | undefined;
    const direction = (el: XmlElement, at: number): void => {
      const off = numberOf(el, 'offset');
      const pos = Math.max(0, at + (finite(off) ? off / divisions : 0));
      let bpm = NaN;
      let marked = false;
      for (const dt of childrenOf(el, 'direction-type')) {
        for (const c of dt.children) {
          if (c.name === 'dynamics') {
            for (const d of c.children) {
              const value = d.name === 'other-dynamics' ? d.text.trim() : d.name;
              if (value !== '') { part.dynamics.push({ mi, offset: pos, value }); marked = true; }
            }
          } else if (c.name === 'wedge') {
            const value = WEDGE[c.attrs.type ?? ''];
            if (value !== undefined) part.dynamics.push({ mi, offset: pos, value });
          } else if (c.name === 'metronome' && !finite(bpm)) bpm = metronomeBpm(c);
        }
      }
      const sound = child(el, 'sound');
      if (sound !== undefined) {
        const tempo = Number(sound.attrs.tempo);
        if (sound.attrs.tempo !== undefined && finite(tempo) && tempo > 0) bpm = tempo;
        const dyn = Number(sound.attrs.dynamics);
        if (!marked && sound.attrs.dynamics !== undefined && finite(dyn) && dyn >= 0) part.dynamics.push({ mi, offset: pos, value: nearestMark(dyn) });
      }
      if (finite(bpm) && bpm > 0) part.tempo.push({ mi, offset: pos, value: bpm });
    };
    for (const el of measure.children) {
      switch (el.name) {
        case 'attributes': {
          const div = numberOf(el, 'divisions');
          if (finite(div) && div > 0) divisions = div;
          const key = child(el, 'key');
          const fifths = numberOf(key, 'fifths');
          if (finite(fifths)) part.keys.push({ mi, offset: cursor, value: { fifths, mode: textOf(key, 'mode') || 'major' } });
          const time = child(el, 'time');
          if (time !== undefined && child(time, 'senza-misura') === undefined) {
            const beats = textOf(time, 'beats').split('+').reduce((s, b) => s + Number(b), 0);
            const beatType = numberOf(time, 'beat-type');
            if (finite(beats) && beats > 0 && finite(beatType) && beatType > 0) part.times.push({ mi, offset: cursor, value: { beats, beatType } });
          }
          const tr = child(el, 'transpose');
          if (tr !== undefined) {
            const chromatic = numberOf(tr, 'chromatic');
            const octave = numberOf(tr, 'octave-change');
            transpose = (finite(chromatic) ? chromatic : 0) + 12 * (finite(octave) ? octave : 0);
            if (part.transpose === undefined) part.transpose = transpose;
          }
          for (const clef of childrenOf(el, 'clef')) if (textOf(clef, 'sign') === 'percussion') part.percussion = true;
          break;
        }
        case 'note': {
          const f = noteFields(el);
          const isChord = f.chord && last !== undefined;
          const dur = f.grace ? 0 : Math.max(0, f.duration / divisions);
          if (f.cue) { if (!isChord) { cursor += dur; reach = Math.max(reach, cursor); } break; }
          let midi: number | null = null;
          let unpitched = false;
          if (f.pitch !== undefined) {
            const step = STEP[textOf(f.pitch, 'step')] ?? 0;
            const alter = numberOf(f.pitch, 'alter');
            const octave = numberOf(f.pitch, 'octave');
            midi = (finite(octave) ? octave + 1 : 5) * 12 + step + (finite(alter) ? alter : 0) + transpose;
          } else if (f.unpitched !== undefined) {
            unpitched = true;
            part.percussion = true;
            const octave = numberOf(f.unpitched, 'display-octave');
            const step = textOf(f.unpitched, 'display-step');
            midi = step === '' || !finite(octave) ? 71 : (octave + 1) * 12 + (STEP[step] ?? 0);
          }
          const member: Member = { midi, tieStart: f.tieStart, tieStop: f.tieStop };
          let note: RawNote;
          if (isChord) {
            note = last!;
            note.members.push(member);
          } else {
            note = { voice: f.voice, staff: f.staff, mi, offset: cursor, duration: dur, unpitched, grace: f.grace, members: [member] };
            part.notes.push(note);
            last = note;
            cursor += dur;
            reach = Math.max(reach, cursor);
          }
          for (const l of f.lyrics ?? []) {
            const lyric = readLyric(l);
            if (lyric === undefined) continue;
            (note.lyrics ??= []).push({ key: l.attrs.number ?? '1', lyric });
          }
          if (f.breakAfter !== undefined) note.breakAfter ??= f.breakAfter;
          if (note.sound === undefined && f.instrument !== undefined) {
            const name = info?.instruments.get(f.instrument);
            if (name !== undefined) note.sound = name;
          }
          break;
        }
        case 'backup': {
          const d = numberOf(el, 'duration');
          if (finite(d)) cursor = Math.max(0, cursor - d / divisions);
          last = undefined;
          break;
        }
        case 'forward': {
          const d = numberOf(el, 'duration');
          if (finite(d)) { cursor += d / divisions; reach = Math.max(reach, cursor); }
          last = undefined;
          break;
        }
        case 'direction': direction(el, cursor); break;
        case 'barline':
          if (CLOSING.has(textOf(el, 'bar-style'))) { if (el.attrs.location === 'left') part.closed.add(mi - 1); else if (el.attrs.location !== 'middle') part.closed.add(mi); }
          break;
        case 'sound': {
          const tempo = Number(el.attrs.tempo);
          if (el.attrs.tempo !== undefined && finite(tempo) && tempo > 0) part.tempo.push({ mi, offset: cursor, value: tempo });
          const dyn = Number(el.attrs.dynamics);
          if (el.attrs.dynamics !== undefined && finite(dyn) && dyn >= 0) part.dynamics.push({ mi, offset: cursor, value: nearestMark(dyn) });
          break;
        }
        default: break;
      }
    }
    h.content = Math.max(h.content, reach);
  }
  return part;
}

/** The verse a part's lyrics come from: "1" when used, else one named "…verse1", else the first one met. */
function firstVerse(notes: readonly RawNote[]): string | undefined {
  let firstSeen: string | undefined;
  let verse1: string | undefined;
  for (const n of notes) {
    for (const l of n.lyrics ?? []) {
      if (l.key === '1') return '1';
      firstSeen ??= l.key;
      if (verse1 === undefined && l.key.endsWith('verse1')) verse1 = l.key;
    }
  }
  return verse1 ?? firstSeen;
}

/** Fifths of a written key at concert pitch for a part transposed by `semitones`. */
const concertFifths = (fifths: number, semitones: number): number => {
  const k = ((((fifths + 7 * semitones) % 12) + 12) % 12);
  return k > 6 ? k - 12 : k;
};

/** Keep the first of each position (parts in score order), drop repeats of the value before. */
function merged<T>(items: readonly { at: number; order: number; value: T }[], same: (a: T, b: T) => boolean): { at: number; value: T }[] {
  const sorted = [...items].sort((a, b) => a.at - b.at || a.order - b.order);
  const out: { at: number; value: T }[] = [];
  for (const it of sorted) {
    const prev = out[out.length - 1];
    if (prev !== undefined && Math.abs(prev.at - it.at) < EPS) continue;
    if (prev !== undefined && same(prev.value, it.value)) continue;
    out.push({ at: it.at, value: it.value });
  }
  return out;
}

/** Read a MusicXML document (score-partwise or score-timewise) into the score model. Throws on a broken file. */
export function parseMusicXml(text: string): Score {
  const root = parseXml(text.charCodeAt(0) === 0xfeff ? text.slice(1) : text);
  let partMeasures: { id: string; measures: XmlElement[] }[];
  if (root.name === 'score-partwise') partMeasures = childrenOf(root, 'part').map((p) => ({ id: p.attrs.id ?? '', measures: childrenOf(p, 'measure') }));
  else if (root.name === 'score-timewise') partMeasures = partsOfTimewise(root);
  else throw new Error('score.notMusicXml');

  const list = readPartList(root);
  const head: MeasureHead[] = [];
  const reads = partMeasures.map((p) => readPart(p.id, p.measures, head, list.get(p.id)));

  // Time signatures first (empty measures take their nominal length), then the measures' starts.
  const timeItems = reads.flatMap((r, order) => r.times.map((t) => ({ at: t.mi, order, value: t.value })));
  const timesByMeasure = merged(timeItems, (a, b) => a.beats === b.beats && a.beatType === b.beatType);
  if (timesByMeasure.length === 0) timesByMeasure.push({ at: 0, value: { beats: 4, beatType: 4 } });
  else timesByMeasure[0]!.at = 0;
  const measures: Measure[] = [];
  let start = 0;
  let ti = 0;
  for (let mi = 0; mi < head.length; mi++) {
    while (ti + 1 < timesByMeasure.length && timesByMeasure[ti + 1]!.at <= mi) ti++;
    const ts = timesByMeasure[ti]!.value;
    const h = head[mi]!;
    const length = h.content > EPS ? h.content : (ts.beats * 4) / ts.beatType;
    measures.push({ index: mi + 1, label: h.label, start, length });
    start += length;
  }
  const at = (mi: number, offset: number): number => (measures[mi]?.start ?? start) + offset;

  const times: TimeSignature[] = timesByMeasure.map((t) => ({ at: measures[t.at]?.start ?? 0, measure: t.at + 1, beats: t.value.beats, beatType: t.value.beatType }));

  const tempoItems = reads.flatMap((r, order) => r.tempo.map((t) => ({ at: at(t.mi, t.offset), order, value: t.value })));
  const tempoMerged = merged(tempoItems, (a, b) => Math.abs(a - b) < EPS);
  const tempo: TempoPoint[] = tempoMerged.map((t) => ({ at: t.at, bpm: t.value }));
  // Before the first mark: 120 (what players do), unless the mark stands in the first measure — then it holds from the start.
  if (tempo.length === 0) tempo.push({ at: 0, bpm: 120 });
  else if (tempo[0]!.at > EPS) {
    const first = tempo[0]!;
    if (first.at < (measures[0]?.length ?? 0) - EPS || Math.abs(first.bpm - 120) < EPS) tempo[0] = { at: 0, bpm: first.bpm };
    else tempo.unshift({ at: 0, bpm: 120 });
  }

  const keyRead = reads.find((r) => !r.percussion && r.keys.length > 0) ?? reads.find((r) => r.keys.length > 0);
  const keySemis = keyRead?.transpose ?? 0;
  const keys: KeySignature[] = merged((keyRead?.keys ?? []).map((k) => ({ at: at(k.mi, k.offset), order: 0, value: k.value })), (a, b) => a.fifths === b.fifths && a.mode === b.mode)
    .map((k) => ({ at: k.at, fifths: concertFifths(k.value.fifths, keySemis), mode: k.value.mode }));
  if (keys.length === 0) keys.push({ at: 0, fifths: 0, mode: 'major' });

  const dynamics: DynamicMark[] = [];
  const parts: ScorePart[] = reads.map((r) => {
    const marks = r.dynamics.map((d) => ({ at: at(d.mi, d.offset), partId: r.id, value: d.value })).sort((a, b) => a.at - b.at);
    dynamics.push(...marks);
    const levels = marks.filter((m) => !WEDGE_VALUES.has(m.value));
    const verse = firstVerse(r.notes);
    const byVoice = new Map<string, RawNote[]>();
    for (const n of r.notes) {
      let v = byVoice.get(n.voice);
      if (v === undefined) { v = []; byVoice.set(n.voice, v); }
      v.push(n);
    }
    const voiceKeys = [...byVoice.keys()].sort((a, b) => {
      const na = Number(a);
      const nb = Number(b);
      return finite(na) && finite(nb) ? na - nb : a < b ? -1 : a > b ? 1 : 0;
    });
    const voices: ScoreVoice[] = voiceKeys.map((voice, vi) => {
      const raw = byVoice.get(voice)!;
      const placed = raw.map((n) => ({ n, start: at(n.mi, n.offset) })).sort((a, b) => a.start - b.start);
      let li = -1;
      const notes: ScoreNote[] = placed.map(({ n, start: s }, index) => {
        while (li + 1 < levels.length && levels[li + 1]!.at <= s + EPS) li++;
        let main = n.members[0]!;
        for (const m of n.members) if (m.midi !== null && (main.midi === null || m.midi > main.midi)) main = m;
        const note: Mutable<ScoreNote> = {
          id: `${r.id}/${voice}/${index}`, measure: n.mi + 1, measureLabel: measures[n.mi]?.label ?? String(n.mi + 1),
          start: s, duration: n.duration, midi: main.midi, tieStart: main.tieStart, tieStop: main.tieStop
        };
        if (n.unpitched) note.unpitched = true;
        if (n.grace) note.grace = true;
        if (n.members.length > 1) {
          const others = n.members.filter((m) => m !== main && m.midi !== null).map((m) => m.midi!).sort((a, b) => b - a);
          if (others.length > 0) note.chord = others;
        }
        const lyric = verse === undefined ? undefined : n.lyrics?.find((l) => l.key === verse)?.lyric;
        if (lyric !== undefined) note.lyric = lyric;
        if (li >= 0) note.dynamic = levels[li]!.value;
        if (n.sound !== undefined) note.sound = n.sound;
        const bar = measures[n.mi], closes = bar !== undefined && r.closed.has(n.mi) && n.offset + n.duration >= bar.length - 1e-6 && note.midi !== null;
        const mark = n.breakAfter ?? (closes ? 'bar' as const : undefined);
        if (mark !== undefined) note.breakAfter = mark;
        return note;
      });
      const name = voiceKeys.length > 1 ? `${r.name} ${vi + 1}` : r.name;
      const staff = raw[0]?.staff;
      return staff !== undefined ? { partId: r.id, voice, staff, name, notes } : { partId: r.id, voice, name, notes };
    });
    const out: Mutable<ScorePart> = { id: r.id, name: r.name, voices, percussion: r.percussion };
    if (r.abbreviation !== undefined) out.abbreviation = r.abbreviation;
    if (r.transpose !== undefined && r.transpose !== 0) out.transpose = r.transpose;
    return out;
  });
  dynamics.sort((a, b) => a.at - b.at);

  return { ...header(root), parts, tempo, times, keys, dynamics, measures, length: start };
}

/** Title, composer and lyricist. The title is the work title and the movement title (both when they differ), else a credit. */
function header(root: XmlElement): { title: string; composer?: string; lyricist?: string } {
  const work = textOf(child(root, 'work'), 'work-title');
  const movement = textOf(root, 'movement-title');
  let title = work !== '' && movement !== '' && work !== movement ? `${work} \u2014 ${movement}` : work || movement;
  if (title === '') {
    const credit = childrenOf(root, 'credit').find((c) => textOf(c, 'credit-type') === 'title');
    title = textOf(credit, 'credit-words');
  }
  const out: { title: string; composer?: string; lyricist?: string } = { title };
  for (const c of childrenOf(child(root, 'identification'), 'creator')) {
    const who = c.text.trim();
    if (who === '') continue;
    if (c.attrs.type === 'composer' && out.composer === undefined) out.composer = who;
    if ((c.attrs.type === 'lyricist' || c.attrs.type === 'poet') && out.lyricist === undefined) out.lyricist = who;
  }
  return out;
}
