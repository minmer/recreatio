/**
 * PEOPLE-AND-GROUPS.md §13.1 — WO DIE EIGENEN NOTIZEN LIEGEN: im eigenen Bereich („Tylko ja", `personal`), als dessen
 * versiegeltes Dokument (`area_setup`, Art `people-notes`, `notesDoc.ts`). In diesen Bereich lässt der Dienst niemand
 * anderen (`Area.Members.cs`); das Dokument liegt unter seinem Epochenschlüssel, den nur dieses Konto hat. Der Dienst
 * sieht weder Namen noch Paare: nur, dass das Dokument eine neue Fassung bekam. Er hält zwanzig vorige Fassungen.
 *
 * Die Liste der Wspólnoty überspringt eigene Bereiche, und ihre Arten (`community`, `root`, `unit`) sind andere: das
 * Dokument stört dort nichts.
 */

import { forgetOnLeaving } from '../core/leaving';
import { loadAreas, myEpochKeys, type AreaRow } from '../areas/area';
import { ensurePrivateArea } from '../calendar/agenda';
import { openSetupValue, sealSetupValue } from '../communities/communityRoot';
import { fromBase64Url, toBase64Url } from '../core/crypto';
import { loadMe } from '../core/me';
import { call, whoNow } from '../core/session';
import { emptyNotes, notesOf, oldTextsOf, withoutOldText, type OldNoteText, type PeopleNotes } from './notesDoc';
import type { PersonRef } from './refs';
import { ringNow } from './sheetData';

interface Held {
  areaId: string | null;
  version: number;
  doc: PeopleNotes;
  /** Das Dokument lag da, ging aber nicht auf (anderer Schlüssel, andere Art) — dann wird nichts überschrieben. */
  unreadable: boolean;
}

let held: Promise<Held> | null = null;
const listeners = new Set<() => void>();

export function subscribeNotes(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

const personalOf = (areas: readonly AreaRow[]): string | null => areas.find((a) => a.personal === true)?.areaId ?? null;

async function read(areaId: string | null): Promise<Held> {
  if (areaId === null) return { areaId: null, version: 0, doc: emptyNotes(), unreadable: false };
  const got = await call<{ setup: { epoch: number; sealed: string; version: number } | null }>(`/workspace/area/${encodeURIComponent(areaId)}/setup`);
  if (got.setup === null) return { areaId, version: 0, doc: emptyNotes(), unreadable: false };
  const ring = await ringNow();
  const key = ring === null ? undefined : (await myEpochKeys(ring, areaId)).get(got.setup.epoch);
  const raw = key === undefined ? undefined : await openSetupValue(key, areaId, fromBase64Url(got.setup.sealed));
  const doc = notesOf(raw);
  return { areaId, version: got.setup.version, doc: doc ?? emptyNotes(), unreadable: doc === null };
}

/** Die eigenen Notizen (in diesem Tab einmal geholt). Ohne eigenen Bereich: leer — er entsteht erst beim ersten Speichern. */
export function notesNow(): Promise<Held> {
  held ??= loadAreas().then((r) => read(personalOf(r.areas)));
  void held.catch(() => { held = null; });
  return held;
}

/**
 * Ändern und speichern — immer auf der neuesten Fassung (einmal neu gelesen, wenn ein anderer Tab dazwischen
 * schrieb). Ein Dokument, das nicht aufgeht, wird nicht überschrieben.
 */
export async function changeNotes(change: (doc: PeopleNotes) => PeopleNotes): Promise<PeopleNotes> {
  const who = whoNow();
  const ring = await ringNow();
  if (who === null || ring === null) throw new Error('no-keys');

  for (let attempt = 0; attempt < 2; attempt += 1) {
    const { areas } = await loadAreas();
    let areaId = personalOf(areas);
    if (areaId === null) {
      const me = await loadMe(who);
      if (me === null) throw new Error('no-person');
      areaId = await ensurePrivateArea(ring, me.person, areas);
    }
    const now = await read(areaId);
    if (now.unreadable) throw new Error('notes-unreadable');
    const next = change(now.doc);
    const keys = await myEpochKeys(ring, areaId);
    if (keys.size === 0) throw new Error('no-area-key');
    const epoch = Math.max(...keys.keys());
    const sealed = await sealSetupValue(keys.get(epoch)!, areaId, next);
    try {
      const saved = await call<{ version: number }>(`/workspace/area/${encodeURIComponent(areaId)}/setup`, {
        method: 'POST', body: JSON.stringify({ epoch, sealed: toBase64Url(sealed), version: now.version, roleId: null })
      });
      held = Promise.resolve({ areaId, version: saved.version, doc: next, unreadable: false });
      for (const listener of listeners) listener();
      return next;
    } catch (e) {
      /* 409: ein anderer Tab schrieb dazwischen — noch einmal auf seiner Fassung. */
      if (attempt === 0 && (e as { status?: number }).status === 409) continue;
      throw e;
    }
  }
  throw new Error('notes-conflict');
}

/**
 * Gemeinsames Ziel, Fuge 4 — DIE ALTEN NOTIZEN gehen in die Sammlung `notes` (Cogita übernimmt sie): zuerst lesen, was da
 * steht (`oldNoteTexts`), jede übernommene dann hier löschen (`clearOldNoteText`). Gelöscht wird nur, was noch genau so
 * dasteht; „derselbe Mensch" bleibt, wie er ist. Ein Dokument, das nicht aufgeht, gibt nichts und verliert nichts.
 */
export async function oldNoteTexts(): Promise<OldNoteText[]> {
  const now = await notesNow();
  return now.unreadable ? [] : oldTextsOf(now.doc);
}

/** `true`, wenn die Notiz weg ist (auch: sie war schon weg); `false`, wenn sie inzwischen etwas anderes sagt. */
export async function clearOldNoteText(ref: PersonRef, text?: string): Promise<boolean> {
  const now = await notesNow();
  if (!now.unreadable && withoutOldText(now.doc, ref, text) === now.doc) {
    return !oldTextsOf(now.doc).some((n) => n.ref.kind === ref.kind && n.ref.id === ref.id);
  }
  const next = await changeNotes((doc) => withoutOldText(doc, ref, text));
  return !oldTextsOf(next).some((n) => n.ref.kind === ref.kind && n.ref.id === ref.id);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  held = null; for (const l of listeners) l();
});
