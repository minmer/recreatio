/**
 * 2026-12-23 — PHASE 0, P0.3 Schritte 3–4 (documentation/PEOPLE-AND-GROUPS.md §12.2): DIE SCHLÜSSEL DER PLÄTZE
 * ZUSÄTZLICH UNTER DIE ANNAHME LEGEN — und nachsehen, dass beide dasselbe öffnen.
 *
 * <b>Warum.</b> Der Schlüssel eines Platzes aus einem Link lag unter dem Schlüssel des Bereichs; jeder Leser konnte ihn
 * öffnen und damit den persönlichen Link lesen (S1). Neue Plätze liegen unter der Annahme (`seat_key_for_intake`,
 * RSA, nur wer die private Hälfte hält). Die alten bekommen hier denselben Umschlag DAZU — der alte bleibt, bis die
 * Diagnose ihn leert (Schritt 7), und nur dort, wo der Vergleich gleich war.
 *
 * <code>
 *   Gang 1 (füllen)     je Platz nur unter dem Bereich: aufmachen → unter der Annahme verpacken → selbst zurück
 *                       auspacken, gleich? → schreiben (ein Aufruf je Platz; der Dienst schreibt nur, wo noch nichts ist)
 *   Gang 2 (vergleichen) je Platz mit beiden Umschlägen, der noch nicht gleich verglichen ist: beide öffnen, 32 Bytes
 *                       vergleichen → `app.move_check` Art `seat`, je Platz, in kleinen Stapeln
 * </code>
 *
 * <b>Fortsetzbar aus dem Stand des Dienstes</b>, nicht aus dem Browser: welcher Platz schon einen Annahme-Umschlag hat,
 * sagt die Liste der Plätze, welcher gleich verglichen ist, der letzte Vergleich je Platz (`move-check`). Bricht der
 * Lauf ab, macht der nächste dort weiter. Ungleiches oder Unöffenbares wird aufgeschrieben und gezeigt — nie „repariert".
 *
 * Der Lauf selbst (`secureSeats`) kennt weder Dienst noch Schlüsselbund — alles kommt über `SecureDeps` herein, damit
 * `scripts/app-seat-secure-check.mjs` ihn mit falschen Schlüsseln laufen lassen kann.
 */

import { fromBase64Url, open, toBase64Url, unwrapKey, wrapKey } from '../core/crypto';
import type { Ring } from '../core/keys';
import { call } from '../core/session';
import { myEpochKeys } from '../areas/area';
import { loadMoveState, type MoveState, recordMoveCheck, sameBytes } from '../forms/intake';
import { loadSeatRows, seatAad, type SeatRow } from './seat';

/** Was ein Platz für den Lauf braucht — eine Zeile der Liste (`/workspace/area/{id}/seats`). */
export type SecureRow = Pick<SeatRow, 'seatId' | 'seatKeyForArea' | 'seatKeyForIntake' | 'epoch'>;

/**
 * Warum ein Platz nicht gesichert ist: der Umschlag unter dem Bereich geht hier nicht auf (`area`), der unter der
 * Annahme nicht (`intake`), beide gehen auf und sind verschieden (`differ`), oder der Dienst nahm ihn nicht (`write`).
 */
export type SecureNote = 'area' | 'intake' | 'differ' | 'write';

export interface SecureProblem {
  readonly seatId: string;
  readonly note: SecureNote;
}

export interface SecureCount {
  /** Plätze, die zu sichern sind: einer unter dem Bereich — oder einer, der schon gleich verglichen ist. */
  readonly total: number;
  /** Davon gleich verglichen. */
  readonly secured: number;
}

export interface SecureOutcome extends SecureCount {
  /** In diesem Lauf geschrieben (Gang 1). */
  readonly filled: number;
  /** In diesem Lauf verglichen (Gang 2). */
  readonly compared: number;
  /** Was nicht gesichert ist — aus diesem Lauf und, was der Dienst noch als ungleich kennt. */
  readonly problems: readonly SecureProblem[];
}

export interface SecureDeps {
  /** Die Zeilen, wie der Dienst sie JETZT hat. */
  rows(): Promise<readonly SecureRow[]>;
  /** Der letzte Vergleich je Platz. */
  state(): Promise<MoveState>;
  /** Der Platzschlüssel aus dem Umschlag unter dem Bereich — `null`, wenn er hier nicht aufgeht. */
  openArea(row: SecureRow): Promise<Uint8Array | null>;
  /** Der Platzschlüssel aus einem Umschlag unter der Annahme — `null`, wenn er nicht aufgeht. */
  openIntake(seatId: string, envelope: string): Promise<Uint8Array | null>;
  /** Den Platzschlüssel unter die öffentliche Hälfte der Annahme verpacken. */
  sealIntake(seatId: string, seatKey: Uint8Array): Promise<string>;
  /** Schreiben — `true`, wenn der Dienst ihn hinlegte (`false`: es lag schon einer da). */
  writeIntake(seatId: string, envelope: string): Promise<boolean>;
  /** Vergleiche festhalten. */
  record(results: readonly { refId: string; equal: boolean; note?: string | null }[]): Promise<void>;
}

const low = (id: string) => id.toLowerCase();

/** Welche Plätze gleich verglichen sind (der letzte Vergleich je Platz zählt). */
const equalSet = (state: MoveState): Set<string> => new Set(state.equal.map(low));

/** Wie viele zu sichern sind und wie viele es schon sind — „18 von 23". */
export function secureCount(rows: readonly SecureRow[], state: MoveState): SecureCount {
  const equal = equalSet(state);
  const relevant = rows.filter((row) => row.seatKeyForArea !== null || equal.has(low(row.seatId)));
  return { total: relevant.length, secured: relevant.filter((row) => equal.has(low(row.seatId))).length };
}

/** Was der Dienst als zuletzt ungleich kennt — für die Liste, auch ohne Lauf. */
export function knownProblems(rows: readonly SecureRow[], state: MoveState): SecureProblem[] {
  const ids = new Set(rows.map((row) => low(row.seatId)));
  const equal = equalSet(state);
  return state.unequal
    .filter((one) => ids.has(low(one.refId)) && !equal.has(low(one.refId)))
    .map((one) => ({ seatId: one.refId, note: noteOf(one.note) }));
}

const NOTES: readonly SecureNote[] = ['area', 'intake', 'differ', 'write'];
const noteOf = (text: string | null): SecureNote =>
  NOTES.find((one) => one === text) ?? 'differ';

/**
 * DER LAUF. `progress(done, count)` nach jedem Platz; `batch` Vergleiche je Aufruf (der Dienst nimmt höchstens 500).
 * Wirft nur, wenn der Dienst die Liste oder einen Stapel nicht nimmt — dann steht, was bis dahin geschrieben ist, und
 * der nächste Lauf macht dort weiter.
 */
export async function secureSeats(
  deps: SecureDeps, progress?: (done: number, count: number) => void, batch = 25
): Promise<SecureOutcome> {
  const problems = new Map<string, SecureNote>();
  let rows = await deps.rows();
  let state = await deps.state();
  let equal = equalSet(state);
  const lastNote = new Map(state.unequal.map((one) => [low(one.refId), one.note] as const));

  const count = rows.filter((row) => row.seatKeyForArea !== null && !equal.has(low(row.seatId))).length;
  let done = 0;
  const step = () => { done += 1; progress?.(Math.min(done, count), count); };

  const pending: { refId: string; equal: boolean; note?: string | null }[] = [];
  const flush = async (all: boolean) => {
    while (pending.length >= (all ? 1 : batch)) await deps.record(pending.splice(0, batch));
  };
  /* Ein Nein nur, wenn es sich von dem letzten unterscheidet — sonst wüchse die Tabelle mit jedem Lauf. */
  const fail = (seatId: string, note: SecureNote) => {
    problems.set(low(seatId), note);
    if (lastNote.get(low(seatId)) !== note) pending.push({ refId: seatId, equal: false, note });
  };

  /* -- Gang 1: füllen --------------------------------------------------------------------------------------- */
  let filled = 0;
  const tried = new Set<string>();
  for (const row of rows) {
    if (row.seatKeyForArea === null || row.seatKeyForIntake !== null) continue;
    tried.add(low(row.seatId));

    const seatKey = await deps.openArea(row);
    if (seatKey === null) { fail(row.seatId, 'area'); step(); continue; }

    const envelope = await deps.sealIntake(row.seatId, seatKey);
    /* Vor dem Schreiben selbst zurück: ein Umschlag, der nicht aufgeht, kommt gar nicht erst hin. */
    const back = await deps.openIntake(row.seatId, envelope);
    if (back === null || !sameBytes(back, seatKey)) { fail(row.seatId, 'intake'); step(); continue; }

    if (await deps.writeIntake(row.seatId, envelope)) filled += 1;
    await flush(false);
  }

  /* -- Gang 2: vergleichen — aus dem Stand des Dienstes ----------------------------------------------------- */
  rows = await deps.rows();
  let compared = 0;
  for (const row of rows) {
    const id = low(row.seatId);
    if (row.seatKeyForArea === null || equal.has(id) || problems.has(id)) continue;
    if (row.seatKeyForIntake === null) {
      /* Geschrieben und doch nicht da: der Dienst nahm ihn nicht. */
      if (tried.has(id)) { fail(row.seatId, 'write'); step(); }
      continue;
    }

    const viaArea = await deps.openArea(row);
    const viaIntake = await deps.openIntake(row.seatId, row.seatKeyForIntake);
    compared += 1;
    if (viaArea === null) fail(row.seatId, 'area');
    else if (viaIntake === null) fail(row.seatId, 'intake');
    else if (!sameBytes(viaArea, viaIntake)) fail(row.seatId, 'differ');
    else pending.push({ refId: row.seatId, equal: true });
    step();
    await flush(false);
  }
  await flush(true);

  state = await deps.state();
  equal = equalSet(state);
  for (const one of knownProblems(rows, state)) {
    if (!problems.has(low(one.seatId))) problems.set(low(one.seatId), one.note);
  }

  const original = new Map(rows.map((row) => [low(row.seatId), row.seatId] as const));
  return {
    ...secureCount(rows, state),
    filled,
    compared,
    problems: [...problems]
      .filter(([id]) => !equal.has(id))
      .map(([id, note]) => ({ seatId: original.get(id) ?? id, note }))
  };
}

/* -- Die echten Wege ------------------------------------------------------------------------------------------ */

/** Einen Umschlag unter der Annahme für diesen Platz ablegen (nur, wo noch keiner liegt; nur wer den Bereich führt). */
export const writeSeatIntakeKey = (seatId: string, envelope: string): Promise<boolean> =>
  call<{ written?: boolean }>(`/workspace/seat/${encodeURIComponent(seatId)}/intake-key`, {
    method: 'POST', body: JSON.stringify({ seatKeyForIntake: envelope })
  }).then((r) => r.written === true);

const quietly = async <T>(todo: () => Promise<T>): Promise<T | null> => {
  try { return await todo(); } catch { return null; }
};

/**
 * Die Wege dieses Browsers: die Epochenschlüssel des Bereichs aus dem Bund (erst die Epoche der Zeile, dann die
 * anderen), die beiden Hälften der Annahme.
 */
export function secureDeps(ring: Ring, areaId: string, intakePublic: Uint8Array, intakePrivate: Uint8Array): SecureDeps {
  let epochs: Promise<Map<number, Uint8Array>> | null = null;
  const epochKeys = () => (epochs ??= myEpochKeys(ring, areaId).catch(() => new Map<number, Uint8Array>()));

  return {
    rows: async () => (await loadSeatRows(areaId)).seats,
    state: () => loadMoveState(areaId, 'seat'),
    openArea: async (row) => {
      if (row.seatKeyForArea === null) return null;
      const keys = await epochKeys();
      const first = keys.get(row.epoch);
      const order = [...(first === undefined ? [] : [first]), ...[...keys].filter(([at]) => at !== row.epoch).map(([, key]) => key)];
      const sealed = fromBase64Url(row.seatKeyForArea);
      for (const key of order) {
        const opened = await quietly(() => open(key, seatAad(row.seatId), sealed));
        if (opened !== null) return opened;
      }
      return null;
    },
    openIntake: (seatId, envelope) =>
      quietly(() => unwrapKey(intakePrivate, seatAad(seatId), fromBase64Url(envelope))),
    sealIntake: async (seatId, seatKey) => toBase64Url(await wrapKey(intakePublic, seatAad(seatId), seatKey)),
    writeIntake: writeSeatIntakeKey,
    record: async (results) => { await recordMoveCheck(areaId, 'seat', results); }
  };
}
