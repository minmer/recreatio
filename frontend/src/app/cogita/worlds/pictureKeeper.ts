/**
 * 2026-12-26 — DIE KARTE SCHREIBT DAS BILD IHRER TÜRME (documentation/COGITA-WORLDS.md, 4c): aus dem Stand, den sie schon gerechnet hat, nie
 * zweimal. Einer je Karte (`useWorlds.ts` useTowerPicture); ohne React, damit die Prüfung denselben Weg geht
 * (`scripts/app-worlds-pictures-check.mjs`).
 * <code>
 *   sagt es Neues     ein Turm gewonnen oder gefallen, eine andere Zeit, andere Beweise oder Fragen: es gilt in diesem Tab sofort
 *                     (`notePicture`) und geht versiegelt mit den Stellen hinaus — gleich, wenn ein Turm dazukam oder ging
 *   nichts Neues      nur wer weiter gelesen hat als das alte Bild, schreibt es neu: sonst öffnete der ruhige Lauf (`run.ts`) die Welt umsonst
 *   nie ein halbes    ist nur ein Teil der Welt geladen und gibt es noch kein ganzes Bild, wird keines geschrieben (`pictureOf`)
 * </code>
 */

import { sealForHolder, type Learner } from '../learn';
import type { CogitaLibrary } from '../store';
import { stampOf } from '../worldIndex';
import type { ModelState, ModelWorld } from '../worldmap/model';
import { notePicture, questionNamed, type BesideNow } from './beside';
import { shortId } from './heightRead';
import { knownUntilIn, pictureOf, saysNew, textOf, towersChanged } from './picture';
import type { TowerPicture } from './types';

export interface PictureSeen {
  readonly lib: CogitaLibrary;
  readonly learner: Learner;
  readonly beside: BesideNow;
  readonly world: Pick<ModelWorld, 'questionGroups'>;
  readonly state: ModelState;
  /** Die Karte zeigt nur einen Teil der Welt. */
  readonly part: boolean;
  readonly now?: number;
}

export class PictureKeeper {
  private learner: Learner | null = null;
  private last: TowerPicture | null = null;
  private answers = -1;

  /** Der Stand der Türme, wie ihn die Karte jetzt zeigt. Zurück kommt das neue Bild, sobald es dem Lernenden gegeben ist — `null`: es blieb beim alten. */
  async look({ lib, learner, beside, world, state, part, now = Date.now() }: PictureSeen): Promise<TowerPicture | null> {
    if (this.learner !== learner) { this.learner = learner; this.last = beside.had; this.answers = -1; }
    const towers = new Set([...state.towers.keys()].map(shortId));
    const stamp = stampOf(lib.store.all());
    const named = (name: string) => questionNamed(lib, name);
    const before = this.last;
    const made = pictureOf({
      towers: state.towers, knownUntil: (name) => { const q = named(name); return q === undefined ? undefined : knownUntilIn(state, world.questionGroups.get(q)); },
      asked: beside.asked((name) => towers.has(name) || state.towers.has(named(name) ?? '')), map: [stamp.at, stamp.count], seen: learner.seen,
      partial: part || lib.store.partial, settled: true, proofs: beside.proofs, had: before, now
    });
    if (made === null) return null;
    const count = learner.progress.answers.size, answers = this.answers;
    this.answers = count;
    if (!saysNew(before, made) && (answers === count || (answers < 0 && made.seen === before?.seen))) return null;
    this.last = made;
    notePicture(learner.holder, lib.libraryId, made);
    const text = await sealForHolder(learner.holder, lib.libraryId, textOf(made));
    /* Inzwischen gibt es ein jüngeres: dieses geht nicht mehr hinaus. */
    if (this.last !== made) return null;
    learner.keepPicture(text, before !== null && towersChanged(before, made));
    return made;
  }
}
