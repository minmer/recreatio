/**
 * 2026-12-25 — WHERE THE EDITOR'S SOUND COMES FROM (documentation/CANTORIUM.md "Editor"): the player's samples. The edited take plays
 * from its editor (the original, and the corrected copy the previews and the final render keep up to date); every other take that
 * plays is loaded when playing starts (`takeAudio`), and when it carries edits its final render is fetched in the background — kept
 * already, or rendered now and kept (`renderFinal`), so the session sounds as the mix will; until it is there, the original plays.
 * Browser glue.
 */

import type { LibraryStore } from '../../../library/libraryStore';
import { takeAudio } from '../../analysis/client';
import { renderFinal } from '../../analysis/renderClient';
import { isEmpty } from '../../dsp/editList';
import { mustGet, studioIndex } from '../../store/docs';
import type { PlayerSource } from './player';
import type { TakeEditor } from './takeEditor';

export class EditSound implements PlayerSource {
  editor: TakeEditor | null = null;
  private readonly originals = new Map<string, { readonly audio: Float32Array; readonly sr: number }>();
  private readonly finals = new Map<string, { readonly audio: Float32Array; readonly version: number; readonly levelDb: number; readonly key: string }>();
  private readonly asked = new Set<string>();
  private version = 0;

  constructor(private readonly store: LibraryStore, private readonly onFinal: (take: string) => void) {}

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

  async prepare(takes: readonly string[]): Promise<void> {
    await Promise.all(takes.map(async (id) => {
      if (this.mine(id) === null && !this.originals.has(id)) {
        const a = await takeAudio(this.store, id);
        this.originals.set(id, { audio: a.audio, sr: a.sr });
      }
      this.fetchFinal(id);
    }));
  }

  private fetchFinal(id: string): void {
    if (this.mine(id) !== null) return;
    const take = studioIndex(this.store).takes.get(id)?.doc;
    if (take === undefined || isEmpty(take.edits)) return;
    const key = JSON.stringify(take.edits);
    if (this.asked.has(`${id}:${key}`)) return;
    this.asked.add(`${id}:${key}`);
    renderFinal(this.store, id, { edits: take.edits }).then(
      (f) => {
        if (f.from === 'original') return;
        this.version += 1;
        this.finals.set(id, { audio: f.audio, version: this.version, levelDb: f.result?.levelDb ?? 0, key });
        this.onFinal(id);
      },
      () => undefined
    );
  }
}
