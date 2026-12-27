/**
 * 2026-12-27 — THE AUDIO OF CHOSEN VOICES (documentation/LIBRARY.md „Voices of a recording"): only what is chosen is loaded, one voice after
 * another, the small copy where there is one. Opened files stay for this page as they came; decoded audio is large (a minute of one voice
 * 11 MB), so of the voices no longer chosen only the last few are kept decoded.
 */

import { loadedStores, type LibraryStore } from '../libraryStore';
import { pageLibrary } from '../libraryOpen';
import type { VoiceLine } from './lines';
import { codecGap, VOICE_RATE, type ReadyVoice } from './voiceEngine';

const SPARE = 3;

/** The store a line lies in: open here as mine, else the way of a page (public, link, seat). */
export async function storeOfLine(library: string): Promise<LibraryStore | null> {
  return loadedStores().find((s) => s.libraryId.toLowerCase() === library) ?? pageLibrary(library);
}

export class VoiceShelf {
  private readonly bytes = new Map<string, Promise<ArrayBuffer>>();
  private readonly decoded = new Map<string, ReadyVoice>();
  private turn: Promise<unknown> = Promise.resolve();

  constructor(private readonly open: (line: VoiceLine) => Promise<ArrayBuffer> = async (line) => {
    const blob = await (await storeOfLine(line.library))?.fileBlob(line.listen);
    if (blob === null || blob === undefined) throw new Error('voices.notHere');
    return blob.arrayBuffer();
  }) {}

  ready(line: VoiceLine): ReadyVoice | null { return this.decoded.get(line.listen.file) ?? null; }

  /** One after another: the next waits for the one before it. */
  load(line: VoiceLine): Promise<ReadyVoice> {
    const next = this.turn.then(() => this.one(line));
    this.turn = next.catch(() => undefined);
    return next;
  }

  private async one(line: VoiceLine): Promise<ReadyVoice> {
    const key = line.listen.file, had = this.decoded.get(key);
    if (had !== undefined) { this.decoded.delete(key); this.decoded.set(key, had); return had; }
    let bytes = this.bytes.get(key);
    if (bytes === undefined) { bytes = this.open(line); bytes.catch(() => this.bytes.delete(key)); this.bytes.set(key, bytes); }
    const buffer = await new OfflineAudioContext(1, 1, VOICE_RATE).decodeAudioData((await bytes).slice(0));
    const voice: ReadyVoice = { id: line.id, buffer, skip: codecGap(buffer.length, Math.round(line.seconds * VOICE_RATE)), lead: line.lead, gain: line.gain };
    this.decoded.set(key, voice);
    return voice;
  }

  /** What is no longer chosen goes, but for the last few. */
  tidy(chosen: readonly VoiceLine[]): void {
    const keep = new Set(chosen.map((l) => l.listen.file)), others = [...this.decoded.keys()].filter((k) => !keep.has(k));
    for (const k of others.slice(0, Math.max(0, others.length - SPARE))) this.decoded.delete(k);
  }
}
