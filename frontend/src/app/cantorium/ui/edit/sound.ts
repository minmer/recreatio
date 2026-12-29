/**
 * 2026-12-25 — WHERE THE EDITOR'S SOUND COMES FROM (documentation/CANTORIUM.md "Editor"): the player's samples. The edited take plays
 * from its editor (the original, and the corrected copy the previews and the final render keep up to date); every other take that
 * plays is loaded when playing starts (`takeAudio`), and when it carries edits its final render is fetched in the background — kept
 * already, or rendered now and kept (`renderFinal`), so the session sounds as the mix will; until it is there, the original plays.
 * `soundOf` says which of these a take is at now (`hearing.ts`); `wantFinals` fetches the finals before anything is played.
 * Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { takeAudio } from '../../analysis/client';
import { renderFinal } from '../../analysis/renderClient';
import { isEmpty } from '../../dsp/editList';
import type { Tier } from '../../dsp/types';
import { mustGet, studioIndex } from '../../store/docs';
import { UNTOUCHED, type TakeSound } from './hearing';
import type { PlayerSource } from './player';
import type { TakeEditor } from './takeEditor';

export class EditSound implements PlayerSource {
  editor: TakeEditor | null = null;
  private readonly originals = new Map<string, { readonly audio: Float32Array; readonly sr: number }>();
  private readonly finals = new Map<string, { readonly audio: Float32Array; readonly version: number; readonly levelDb: number; readonly key: string }>();
  /** The final render asked for last, per take. */
  private readonly asked = new Map<string, { readonly key: string; readonly state: 'loading' | 'final' | 'failed'; readonly tier: Tier | null }>();
  private version = 0;
  private tick = 0;
  private readonly listeners = new Set<() => void>();

  constructor(private readonly store: LibraryStore, private readonly onFinal: (take: string) => void) {}

  readonly subscribe = (fn: () => void): (() => void) => {
    this.listeners.add(fn);
    return () => { this.listeners.delete(fn); };
  };

  /** Changes whenever the sound of a take not on screen changed. */
  readonly changes = (): number => this.tick;

  private note(id: string, key: string, state: 'loading' | 'final' | 'failed', tier: Tier | null): void {
    this.asked.set(id, { key, state, tier });
    this.tick += 1;
    for (const fn of [...this.listeners]) fn();
  }

  /** What there is of a take's corrected sound now. */
  soundOf(id: string): TakeSound {
    const e = this.mine(id);
    if (e !== null) {
      const { present, final, preview } = e.snapshot();
      if (isEmpty(present)) return UNTOUCHED;
      const coming = final.state === 'waiting' || final.state === 'busy';
      if (e.copy === null) return { untouched: false, state: preview.state === 'failed' && !coming ? 'failed' : 'loading', tier: null, coming };
      return final.state === 'ready' ? { untouched: false, state: 'final', tier: final.render?.tier ?? null, coming: false } : { untouched: false, state: 'quick', tier: 'A', coming };
    }
    const take = studioIndex(this.store).takes.get(id)?.doc;
    if (take === undefined || isEmpty(take.edits)) return UNTOUCHED;
    const a = this.asked.get(id);
    if (a === undefined || a.key !== JSON.stringify(take.edits)) return { untouched: false, state: 'loading', tier: null, coming: false };
    return { untouched: false, state: a.state, tier: a.tier, coming: a.state === 'loading' };
  }

  /** Fetch the final sound of these takes (those with corrections) now, not only when playing starts. */
  wantFinals(takes: readonly string[]): void {
    for (const id of takes) this.fetchFinal(id);
  }

  /** Try a failed final render again. */
  again(id: string): void {
    this.asked.delete(id);
    this.fetchFinal(id);
  }

  private mine(take: string): TakeEditor | null {
    return this.editor !== null && this.editor.takeId === take ? this.editor : null;
  }

  original(take: string): { readonly audio: Float32Array; readonly sr: number } | null {
    const e = this.mine(take);
    if (e !== null && e.original !== null) return { audio: e.original, sr: e.sr };
    return this.originals.get(take) ?? null;
  }

  corrected(take: string): { readonly audio: Float32Array; readonly version: number } | null {
    const e = this.mine(take);
    if (e !== null) return e.copy === null ? null : { audio: e.copy.audio, version: e.snapshot().version };
    const f = this.finals.get(take);
    if (f === undefined) return null;
    /* A final made for other edits than the take has now (edited since, elsewhere) is not this take's sound. */
    return f.key === JSON.stringify(mustGet(studioIndex(this.store).takes, take).doc.edits) ? f : null;
  }

  levelDb(take: string): number {
    const e = this.mine(take);
    if (e !== null) return e.levelDb;
    return this.finals.get(take)?.levelDb ?? 0;
  }

  /** Whether a take can sound at once. */
  has(id: string): boolean { return this.mine(id) !== null || this.originals.has(id); }

  /** `finals`: their finished corrections too (not for voices nobody listens to now). */
  async prepare(takes: readonly string[], finals = true): Promise<void> {
    await Promise.all(takes.map(async (id) => {
      if (this.mine(id) === null && !this.originals.has(id)) {
        const a = await takeAudio(this.store, id);
        this.originals.set(id, { audio: a.audio, sr: a.sr });
      }
      if (finals) this.fetchFinal(id);
    }));
  }

  private fetchFinal(id: string): void {
    if (this.mine(id) !== null) return;
    const take = studioIndex(this.store).takes.get(id)?.doc;
    if (take === undefined || isEmpty(take.edits)) return;
    const key = JSON.stringify(take.edits);
    if (this.asked.get(id)?.key === key) return;
    this.note(id, key, 'loading', null);
    const mine = () => this.asked.get(id)?.key === key;
    renderFinal(this.store, id, { edits: take.edits }).then(
      (f) => {
        if (f.from === 'original' || !mine()) return;
        this.version += 1;
        this.finals.set(id, { audio: f.audio, version: this.version, levelDb: f.result?.levelDb ?? 0, key });
        this.note(id, key, 'final', f.tier);
        this.onFinal(id);
      },
      () => { if (mine()) this.note(id, key, 'failed', null); }
    );
  }
}
