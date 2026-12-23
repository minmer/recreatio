/**
 * 0137 — DAS DOKUMENT EINER WSPÓLNOTA beim Dienst: je Bereich versiegelt unter seinem neuesten
 * Epochenschlüssel (`area_setup`), dazu der Verlauf der Wurzel und das Umhängen eines Bereichs.
 * Öffnen kann es ein Konto (Schlüsselbund) oder ein Link in diesem Browser (`heldAreaKey`).
 *
 * 2026-12-23 — P0.4: die Wurzel hat zwei Formen. Die ALTE (`kind: "community"`, alles offen unter dem Epochenschlüssel)
 * liest sich weiter; die NEUE (`kind: "root"`, `communityRoot.ts`) trägt {doc, state} in einem inneren Umschlag nur für
 * die Leitenden. Geschrieben wird die neue nur, wenn der Dienst die vorige Fassung behalten kann (`keeps`) — gegen einen
 * Dienst von gestern bleibt alles in der alten Form, wie bisher.
 */

import { aad, Field, fromBase64Url, open, seal, toBase64Url } from '../core/crypto';
import { t } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { call } from '../core/session';
import { loadMembers, myEpochKeys } from '../areas/area';
import { heldAreaKey } from '../links/linkAccess';
import type { CommunityDoc } from './community';
import type { CommunityState, Stored, StoredCommunity } from './communityJson';
import { isWireRoot, openInner, ringOpener, rootReaders, sealInner, type Reader, type WireRoot } from './communityRoot';

const setupAad = (areaId: string) => aad('area', 'setup', areaId, Field.AreaSetup, 1);

interface SealedSetup { readonly epoch: number; readonly sealed: string; readonly version: number; readonly updatedAt: string }

/** In welcher Form das Dokument liegt: keines, die alte Wurzel, die neue Wurzel, eine Einheit. */
export type SetupForm = 'none' | 'old' | 'sealed' | 'unit';

interface SetupRow {
  readonly stored: Stored | null; readonly version: number; readonly updatedAt: string | null; readonly missing: boolean; readonly unreadable: boolean;
  readonly form: SetupForm;
  /** Kann dieser Dienst die vorige Fassung behalten (0148)? Nur dann schreibt der Browser die neue Form. */
  readonly keeps: boolean;
}

const loadRaw = (areaId: string): Promise<{ setup: SealedSetup | null; missing?: boolean; keeps?: boolean }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/setup`);

async function keyFor(ring: Ring | null, areaId: string, epoch: number): Promise<Uint8Array | null> {
  if (ring !== null) {
    try {
      const keys = await myEpochKeys(ring, areaId);
      const k = keys.get(epoch);
      if (k !== undefined) return k;
    } catch { /* weiter mit den Links */ }
  }
  return heldAreaKey(areaId, epoch);
}

/** Öffnen — beide Formen der Wurzel und die Einheit. Die neue Wurzel ohne passenden Schlüssel: nur ihre `view` (`kind: "root"`). */
async function openSealed(ring: Ring | null, areaId: string, s: SealedSetup): Promise<{ readonly stored: Stored | null; readonly form: SetupForm }> {
  const key = await keyFor(ring, areaId, s.epoch);
  if (key === null) return { stored: null, form: 'none' };
  let raw: unknown;
  try {
    raw = JSON.parse(new TextDecoder().decode(await open(key, setupAad(areaId), fromBase64Url(s.sealed))));
  } catch {
    return { stored: null, form: 'none' };
  }
  if (isWireRoot(raw)) {
    const body = await openInner(areaId, raw.inner, ringOpener(ring));
    return { form: 'sealed', stored: body === null ? { kind: 'root', view: raw.view } : { kind: 'community', doc: body.doc, state: body.state, view: raw.view } };
  }
  const stored = raw as Stored;
  return { stored, form: stored?.kind === 'unit' ? 'unit' : 'old' };
}

/** Das Dokument eines Bereichs — `stored: null`, wenn es keines gibt (oder es nicht aufgeht: `unreadable`). */
export async function loadSetup(ring: Ring | null, areaId: string): Promise<SetupRow> {
  const { setup, missing, keeps } = await loadRaw(areaId);
  if (setup === null) return { stored: null, version: 0, updatedAt: null, missing: missing === true, unreadable: false, form: 'none', keeps: keeps === true };
  const { stored, form } = await openSealed(ring, areaId, setup);
  return { stored, version: setup.version, updatedAt: setup.updatedAt, missing: false, unreadable: stored === null, form, keeps: keeps === true };
}

/** Unter dem jüngsten Epochenschlüssel versiegeln und speichern — `version`: die gelesene (sonst 409). */
async function post(ring: Ring, areaId: string, value: Stored | WireRoot, version: number, roleId: string | null, keepPrevious: boolean): Promise<{ version: number; kept: boolean }> {
  const keys = await myEpochKeys(ring, areaId);
  if (keys.size === 0) throw new Error(t('communities.noAreaKey'));
  const epoch = Math.max(...keys.keys());
  const sealed = await seal(keys.get(epoch)!, setupAad(areaId), new TextEncoder().encode(JSON.stringify(value)));
  const answer = await call<{ version: number; kept?: boolean }>(`/workspace/area/${encodeURIComponent(areaId)}/setup`, {
    method: 'POST', body: JSON.stringify({ epoch, sealed: toBase64Url(sealed), version, roleId, ...(keepPrevious ? { keepPrevious: true } : {}) })
  });
  return { version: answer.version, kept: answer.kept === true };
}

/** Versiegeln und speichern (eine Einheit, oder eine Wurzel in der alten Form) — `version`: die gelesene (sonst 409). */
export async function saveSetup(ring: Ring, areaId: string, stored: Stored, version: number, roleId: string | null): Promise<number> {
  return (await post(ring, areaId, stored, version, roleId, false)).version;
}

/** Wie eine Wurzel gespeichert wird. */
export interface RootSave {
  /** Die neue Form (innerer Umschlag) — nur, wenn der Dienst `keeps` sagte. */
  readonly sealed: boolean;
  /** Die Fassung davor als „kept" behalten (die Umwandlung aus der alten Form). */
  readonly keepPrevious?: boolean;
  /** Wer den inneren Schlüssel bekommt (`readersFor`). */
  readonly readers?: readonly Reader[];
}

/** DIE WURZEL SPEICHERN — in der neuen Form mit innerem Umschlag, oder (gegen einen Dienst ohne 0148) in der alten. */
export async function saveRoot(ring: Ring, areaId: string, stored: StoredCommunity, version: number, how: RootSave): Promise<number> {
  if (!how.sealed) return saveSetup(ring, areaId, stored, version, null);
  const wire: WireRoot = { kind: 'root', view: stored.view, inner: await sealInner(areaId, { doc: stored.doc, state: stored.state }, how.readers ?? []) };
  const answer = await post(ring, areaId, wire, version, null, how.keepPrevious === true);
  /* Ein Dienst, der „behalten" nicht kennt, hätte still gekürzt — das wird gesagt, nicht übergangen. */
  if (how.keepPrevious === true && version > 0 && !answer.kept) throw new Error(t('communities.root.notKept'));
  return answer.version;
}

/** Wer den inneren Schlüssel der Wurzel bekommt: wer speichert, die Leitenden der Wurzel, wer ihren Bereich führt. */
export async function readersFor(ring: Ring, saver: SealedRole, areaId: string, doc: CommunityDoc, state: Pick<CommunityState, 'roles'>): Promise<Reader[]> {
  const members = await loadMembers(areaId).then((r) => r.members, () => []);
  return rootReaders({
    doc, state, members,
    saver: { roleId: saver.id, wrapPublicKey: saver.wrapPublicKey },
    publicKeyOf: (roleId) => ring.roleOf(roleId)?.wrapPublicKey ?? ring.roleOf(roleId.toLowerCase())?.wrapPublicKey ?? null
  });
}

export interface HistoryEntry {
  readonly id: string; readonly at: string; readonly version: number; readonly stored: Stored | null;
  /** 0148 — die alte Seite, die das Kürzen überspringt (Phase 0). */
  readonly kept: boolean;
  readonly form: SetupForm;
}

type RawHistory = readonly (SealedSetup & { id: string; at: string; kept?: boolean })[];

const loadRawHistory = async (areaId: string): Promise<RawHistory> =>
  (await call<{ history: RawHistory }>(`/workspace/area/${encodeURIComponent(areaId)}/setup/history`)).history;

/** Die vorigen Fassungen, geöffnet; `only`: nur diese Fassungen öffnen (der Vergleich braucht zwei, nicht zwanzig). */
export async function loadHistory(ring: Ring | null, areaId: string, only?: (h: { version: number; kept: boolean }) => boolean): Promise<HistoryEntry[]> {
  const history = await loadRawHistory(areaId);
  const out: HistoryEntry[] = [];
  for (const h of history) {
    const kept = h.kept === true;
    if (only !== undefined && !only({ version: h.version, kept })) continue;
    const opened = await openSealed(ring, areaId, h);
    out.push({ id: h.id, at: h.at, version: h.version, stored: opened.stored, kept, form: opened.form });
  }
  return out;
}

/* -- Der Vergleich alt ↔ neu beim Dienst (Area.MoveCheck.cs, 0148 app.move_check) ---------------------------- */

export interface MoveState { readonly equal: readonly string[]; readonly unequal: readonly { readonly refId: string; readonly note: string | null; readonly at: string }[] }

const moveCheckPath = (areaId: string) => `/workspace/area/${encodeURIComponent(areaId)}/move-check`;

export const loadRootCheck = (areaId: string): Promise<MoveState> => call(`${moveCheckPath(areaId)}?kind=community-root`);

export const recordRootCheck = (areaId: string, equal: boolean, note: string | null): Promise<MoveState> =>
  call(moveCheckPath(areaId), { method: 'POST', body: JSON.stringify({ kind: 'community-root', results: [{ refId: areaId, equal, note }] }) });

/** Umhängen: unter `parentAreaId` (oder ganz nach aussen). */
export const setParent = (areaId: string, parentAreaId: string | null): Promise<{ parentAreaId: string | null }> =>
  call(`/workspace/area/${encodeURIComponent(areaId)}/parent`, { method: 'POST', body: JSON.stringify({ parentAreaId }) });
