/**
 * 2026-12-25 — A STANDARD MIDI FILE (format 1) FROM NOTES IN SECONDS (documentation/MUSIC.md, "MIDI"): "my sung performance as
 * MIDI" — the transcribed or corrected notes of the Cantorium's tracks. Track 0 holds the tempo map (with a score's map the ticks
 * follow its bars and beats; without one 120 bpm); every further track is one channel (pitched tracks take channels 1–9 and 11–16
 * in order, a percussion track channel 10) with its name, a pitch-bend range of ±2 semitones set by RPN 0, and a bend before
 * every note whose pitch is off the key by 1 cent or more (`cents`, and a fractional `midi`). Bends assume one note at a time per
 * track, as a sung voice is. 960 ticks per quarter (≈ 0.5 ms at 120 bpm). Pure.
 */

import type { TempoPoint } from './score';
import { quartersOnMap } from './tempo';

interface MidiNote { readonly start: number; readonly end: number; readonly midi: number; readonly velocity?: number; readonly cents?: number }
interface MidiTrack { readonly name: string; readonly notes: readonly MidiNote[]; readonly percussion?: boolean }

const PPQ = 960;
const DEFAULT_TEMPO: readonly TempoPoint[] = [{ at: 0, bpm: 120 }];
const BEND_RANGE_CENTS = 200;

/** A growing byte buffer. */
class Out {
  private buf = new Uint8Array(1024);
  length = 0;
  private room(n: number): void {
    if (this.length + n <= this.buf.length) return;
    const next = new Uint8Array(Math.max(this.buf.length * 2, this.length + n));
    next.set(this.buf.subarray(0, this.length));
    this.buf = next;
  }
  byte(...bytes: number[]): void { this.room(bytes.length); for (const b of bytes) this.buf[this.length++] = b & 0xff; }
  bytes(b: Uint8Array): void { this.room(b.length); this.buf.set(b, this.length); this.length += b.length; }
  u32(v: number): void { this.byte(v >>> 24, v >>> 16, v >>> 8, v); }
  /** A variable-length quantity. */
  vlq(v: number): void {
    let x = Math.max(0, Math.floor(v));
    const stack = [x & 0x7f];
    while ((x = Math.floor(x / 128)) > 0) stack.push((x & 0x7f) | 0x80);
    for (let i = stack.length - 1; i >= 0; i--) this.byte(stack[i]!);
  }
  done(): Uint8Array { return this.buf.slice(0, this.length); }
}

/**
 * One message (or meta event) at a tick; `order` sorts events of one tick: note-offs, then bends and controllers, then note-ons
 * (the sort is stable, so events of one order keep the order they were added in).
 */
interface Ev { readonly tick: number; readonly order: number; readonly data: readonly number[] }

function chunk(out: Out, events: Ev[]): void {
  events.sort((a, b) => a.tick - b.tick || a.order - b.order);
  const body = new Out();
  let at = 0;
  for (const e of events) {
    body.vlq(e.tick - at);
    at = e.tick;
    body.byte(...e.data);
  }
  body.byte(0, 0xff, 0x2f, 0);
  const bytes = body.done();
  out.byte(0x4d, 0x54, 0x72, 0x6b);
  out.u32(bytes.length);
  out.bytes(bytes);
}

/** A meta event's bytes: FF type length data. */
function meta(type: number, data: Uint8Array): number[] {
  const len = new Out();
  len.vlq(data.length);
  return [0xff, type, ...len.done(), ...data];
}

/**
 * Write a Standard MIDI File, format 1. Times in seconds; with a tempo map the ticks honour it (and track 0 carries it), else
 * 120 bpm. `cents` (and a fractional `midi`) become a pitch bend per note when off the key by ≥ 1 cent; velocity default 80.
 */
export function encodeMidi(tracks: readonly MidiTrack[], tempo: readonly TempoPoint[] | null): Uint8Array {
  const map = tempo !== null && tempo.length > 0 ? tempo : DEFAULT_TEMPO;
  const tick = (seconds: number): number => Math.max(0, Math.round(quartersOnMap(map, Math.max(0, seconds)) * PPQ));
  const out = new Out();
  out.byte(0x4d, 0x54, 0x68, 0x64);
  out.u32(6);
  out.byte(0, 1, (tracks.length + 1) >> 8, tracks.length + 1, PPQ >> 8, PPQ);

  const conductor: Ev[] = [];
  for (const p of map) {
    if (!(p.bpm > 0)) continue;
    const us = Math.min(0xffffff, Math.round(60e6 / p.bpm));
    conductor.push({ tick: Math.max(0, Math.round(p.at * PPQ)), order: 1, data: [0xff, 0x51, 3, us >> 16, us >> 8, us] });
  }
  chunk(out, conductor);

  const utf8 = new TextEncoder();
  let nextChannel = 0;
  for (const track of tracks) {
    let ch: number;
    if (track.percussion === true) ch = 9;
    else { ch = nextChannel; nextChannel = (nextChannel + 1) % 16; if (nextChannel === 9) nextChannel = 10; }
    const events: Ev[] = [{ tick: 0, order: 0, data: meta(0x03, utf8.encode(track.name)) }];
    if (ch !== 9) {
      // RPN 0 (pitch-bend range) = 2 semitones 0 cents, then RPN null; one message per event (each has its own delta time).
      const rpn: readonly (readonly [number, number])[] = [[101, 0], [100, 0], [6, BEND_RANGE_CENTS / 100], [38, 0], [101, 127], [100, 127]];
      for (const [c, v] of rpn) events.push({ tick: 0, order: 1, data: [0xb0 | ch, c, v] });
    }
    let bend = 8192;
    const notes = [...track.notes].filter((n) => Number.isFinite(n.start) && Number.isFinite(n.end) && Number.isFinite(n.midi)).sort((a, b) => a.start - b.start);
    for (const n of notes) {
      let key = Math.round(n.midi);
      let cents = (n.cents ?? 0) + (n.midi - key) * 100;
      if (ch === 9) cents = 0;
      while (cents > BEND_RANGE_CENTS) { key++; cents -= 100; }
      while (cents < -BEND_RANGE_CENTS) { key--; cents += 100; }
      if (key < 0 || key > 127) continue;
      const t0 = tick(n.start);
      const t1 = Math.max(t0 + 1, tick(n.end));
      const want = Math.abs(cents) >= 1 ? Math.max(0, Math.min(16383, 8192 + Math.round((cents / BEND_RANGE_CENTS) * 8192))) : 8192;
      if (want !== bend && ch !== 9) { events.push({ tick: t0, order: 1, data: [0xe0 | ch, want & 0x7f, want >> 7] }); bend = want; }
      const vel = Math.max(1, Math.min(127, Math.round(n.velocity ?? 80)));
      events.push({ tick: t0, order: 2, data: [0x90 | ch, key, vel] });
      events.push({ tick: t1, order: 0, data: [0x80 | ch, key, 64] });
    }
    chunk(out, events);
  }
  return out.done();
}
