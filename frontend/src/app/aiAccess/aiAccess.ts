/**
 * DOSTĘP DLA AI (0126) — ein ausdrücklicher Link, über den ein Assistent
 * (ChatGPT, Claude …) die Bibliothek, das Skryptorium und die Bazy wiedzy
 * EINES Bereichs liest. Nur lesen, nichts sonst (keine Rozmowy, Formulare,
 * Kalender). Der Dienst: `backend/Api/Library/AiAccess*.cs`.
 *
 * <b>Die Schlüssel.</b>
 * <code>
 *   Geheimnis T   würfelt der Dienst (Kernel.Token) — steht im Link, gespeichert nur als Hash
 *   C             32 Zufallsbytes aus diesem Browser: der Schlüssel der Abschriften
 *   C unter HKDF(T, "recreatio:v1:ai-access:<kennung>")   → der Dienst öffnet sie nur mit dem Link
 *   C unter dem Schlüssel des Bereichs                   → wer dort schreibt, frischt auf
 *   T unter dem Schlüssel des Bereichs                   → wer prowadzi, kopiert den Link wieder
 *   je Behälter eine Abschrift (aiSnapshot.ts), gzip, unter C
 * </code>
 * Kein Schlüssel des Bereichs verlässt den Browser; der Dienst sieht Inhalte
 * nur, solange eine Anfrage den Link trägt — das ist der Zweck des Links.
 *
 * <b>Frisch bleibt es von selbst.</b> Nach jedem Schreiben in einem Behälter
 * (`libraryStore.ts` → `libraryWritten`) sieht dieser Browser, wenn Ruhe ist,
 * nach, ob ein Link ihn abschreibt und die Abschrift älter ist als der
 * Behälter — dann baut er sie neu. Ebenso beim Öffnen der Karte „Dostęp".
 */

import { areaKeys, newestKey } from '../chat/chat';
import { aad, derive, Field, fromBase64Url, KEY_SIZE, open, openText, seal, sealText, toBase64Url } from '../core/crypto';
import { newId } from '../core/ids';
import type { Ring } from '../core/keys';
import { t } from '../core/i18n';
import { API, call, WorkspaceError } from '../core/session';
import { libraryKindOf, loadLibraries, openLibraries, STUDIO_KIND, studioRows, type LibraryKind, type LibraryRow } from '../library/library';
import { storeOf, type LibraryStore } from '../library/libraryStore';
import type { Readers, ScopePart } from './aiSnapshot';
import { readManifest, TEXT_KIND } from '../library/sourceText';
import { markWithFormat, snapshotState } from './snapshotFormat';

export interface AiPart {
  readonly libraryId: string;
  readonly kind: LibraryKind;
  /** Der Stand des Behälters jetzt (der Dienst rechnet ihn, ohne Schlüssel). */
  readonly mark: string;
  /** Der Stand, aus dem die Abschrift gebaut wurde — `null`: es gibt noch keine. */
  readonly madeFrom: string | null;
  readonly madeAt: string | null;
  readonly entries: number | null;
  readonly bytes: number | null;
  readonly fresh: boolean;
}

export interface AiAccessRow {
  readonly id: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly lastUsedAt: string | null;
  readonly uses: number;
  /** Beide Schritte des Anlegens getan. */
  readonly ready: boolean;
  readonly expired: boolean;
  readonly mine: boolean;
  /** Ob der, der ihn anlegte, den Bereich noch prowadzi — sonst antwortet der Link nicht. */
  readonly creatorLeads: boolean;
  readonly works: boolean;
  /** 2026-10-24 (0128) — zeigt alle Behälter des Bereichs, auch die später angelegten. */
  readonly wholeArea?: boolean;
  readonly epoch: number | null;
  /** C unter dem Schlüssel des Bereichs — nur für die, die dort schreiben. */
  readonly keySealed: string | null;
  /** Das Geheimnis unter dem Schlüssel des Bereichs — nur für die, die ihn prowadzą. */
  readonly tokenSealed: string | null;
  readonly parts: readonly AiPart[];
}

export interface AiAccessList {
  readonly accesses: readonly AiAccessRow[];
  readonly writes: boolean;
  readonly leads: boolean;
  readonly limit: number;
  readonly days: readonly number[];
}

const enc = encodeURIComponent;
const base = (areaId: string) => `/workspace/area/${enc(areaId)}/ai-access`;

/* -- Etiketten und Schlüssel (dieselben wie im Dienst) ------------------------------------- */

const keyAad = (id: string) => aad('ai', 'access', id, Field.AiAccessKey, 1);
const wrapAad = (id: string) => aad('ai', 'access', id, Field.AiAccessWrap, 1);
const linkAad = (id: string) => aad('ai', 'access', id, Field.AiAccessLink, 1);
export const snapshotAad = (libraryId: string) => aad('ai', 'snapshot', libraryId, Field.AiSnapshot, 1);
/** 2026-11-22 (0145) — ein Stück eines vollständigen Textes, gebunden an seinen Behälter (der Dienst prüft dazu den Hash). */
export const textAad = (libraryId: string) => aad('ai', 'text', libraryId, Field.AiText, 1);

/** Der Schlüssel aus dem Link — wie `AiAccess.LinkKey`: HKDF über die UTF-8-Bytes des Geheimnisses. */
export const linkKey = (token: string, accessId: string): Promise<Uint8Array> =>
  derive(new TextEncoder().encode(token), `recreatio:v1:ai-access:${accessId}`, KEY_SIZE);

/** Die Adresse für den Assistenten — der Dienst, nicht diese Seite (`https://api.<domena>/ai/<link>`). */
export function aiLink(token: string): string {
  const origin = /^https?:\/\//.test(API) ? API : `${window.location.origin}${API}`;
  return `${origin}/ai/${token}`;
}

/* -- Der Weg zum Dienst ---------------------------------------------------------------------- */

/**
 * 2026-12-06 — FRISCH HEISST: derselbe Stand UND dieselbe Fassung des Inhalts (`snapshotFormat.ts`). Der Browser rechnet es
 * selbst (der Dienst kennt die Fassung nicht); eine Abschrift aus einer älteren Fassung entsteht so von selbst neu — ohne
 * dass im Behälter etwas geschrieben werden muss. (Ersetzt die Regel „Bazy vor dem 6.12. sind alt".)
 */
export const loadAiAccess = async (areaId: string): Promise<AiAccessList> => {
  const list = await call<AiAccessList>(base(areaId));
  return { ...list, accesses: list.accesses.map((a) => ({ ...a, parts: a.parts.map((p) => ({ ...p, fresh: snapshotState(p) === 'fresh' })) })) };
};

export const extendAiAccess = (areaId: string, id: string, days: number): Promise<{ expiresAt: string }> =>
  call(`${base(areaId)}/${enc(id)}`, { method: 'POST', body: JSON.stringify({ days }) });

/** Die Behälter eines Links — oder (`wholeArea`) alle des Bereichs, auch künftige. */
export const setAiParts = (areaId: string, id: string, libraries: readonly string[], wholeArea = false): Promise<unknown> =>
  call(`${base(areaId)}/${enc(id)}`, { method: 'POST', body: JSON.stringify({ libraries, wholeArea }) });

export const deleteAiAccess = (areaId: string, id: string): Promise<{ deleted: boolean }> =>
  call(`${base(areaId)}/${enc(id)}`, { method: 'DELETE' });

const uploadSnapshot = (areaId: string, accessId: string, libraryId: string, mark: string, entries: number, sealed: Uint8Array): Promise<{ madeAt: string }> =>
  call(`${base(areaId)}/${enc(accessId)}/part/${enc(libraryId)}?mark=${enc(mark)}&entries=${entries}`, { method: 'PUT', body: sealed as BodyInit });

/* 2026-11-22 (0145) — die Stücke der Texte: welche schon da sind, eines hinauf, die nicht mehr genannten fort. */
const listTextObjects = (areaId: string, accessId: string, libraryId: string): Promise<{ hashes: readonly string[]; max: number }> =>
  call(`${base(areaId)}/${enc(accessId)}/part/${enc(libraryId)}/texts`);
const uploadTextObject = (areaId: string, accessId: string, libraryId: string, hash: string, sealed: Uint8Array): Promise<unknown> =>
  call(`${base(areaId)}/${enc(accessId)}/part/${enc(libraryId)}/text/${enc(hash)}`, { method: 'PUT', body: sealed as BodyInit });
const keepTextObjects = (areaId: string, accessId: string, libraryId: string, hashes: readonly string[]): Promise<unknown> =>
  call(`${base(areaId)}/${enc(accessId)}/part/${enc(libraryId)}/texts/keep`, { method: 'POST', body: JSON.stringify({ hashes }) });

/* -- Anlegen ----------------------------------------------------------------------------------- */

export interface CreatedAccess {
  readonly id: string;
  readonly link: string;
  readonly expiresAt: string;
  /** Wie die ersten Abschriften gerieten. */
  readonly refresh: Refreshed;
}

/** Was ein Auffrischen getan hat — und, wenn etwas misslang, warum (das erste). */
export interface Refreshed {
  readonly refreshed: number;
  readonly failed: number;
  readonly reason?: string;
}

/** In Worten, wenn etwas misslang — sonst `null`. */
export const failedWords = (r: Refreshed): string | null => r.failed === 0 ? null
  : r.reason === undefined ? t('aiAccess.panel.failedSnaps', { count: r.failed }) : t('aiAccess.panel.failedSnapsWhy', { count: r.failed, reason: r.reason });

/**
 * EINEN LINK ANLEGEN — zwei Schritte: der Dienst würfelt das Geheimnis, dieser
 * Browser würfelt C und verpackt es dreifach; dann werden die Abschriften
 * gebaut. Scheitert der zweite Schritt, ist der halbe Link wieder fort.
 */
export async function createAiAccess(
  ring: Ring, areaId: string, libraries: readonly string[], days: number, progress?: (done: number, total: number) => void, wholeArea = true
): Promise<CreatedAccess> {
  const newest = newestKey(await areaKeys(ring, areaId, true));
  if (newest === null) throw new WorkspaceError(t('registry.noAreaKey'));

  const id = newId();
  const made = await call<{ id: string; token: string; expiresAt: string }>(base(areaId), {
    method: 'POST', body: JSON.stringify({ id, libraries, days, wholeArea })
  });
  try {
    const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
    await call(`${base(areaId)}/${enc(id)}/key`, {
      method: 'PUT',
      body: JSON.stringify({
        token: made.token,
        epoch: newest.epoch,
        keySealed: toBase64Url(await seal(newest.key, keyAad(id), key)),
        tokenSealed: toBase64Url(await sealText(newest.key, linkAad(id), made.token)),
        keyWrapped: toBase64Url(await seal(await linkKey(made.token, id), wrapAad(id), key))
      })
    });
  } catch (e) {
    await deleteAiAccess(areaId, id).catch(() => undefined);
    throw e;
  }
  forgetAiWatch(areaId);
  const refresh = await refreshAiAccess(ring, areaId, { accessId: id, all: true, progress });
  return { id, link: aiLink(made.token), expiresAt: made.expiresAt, refresh };
}

/* -- Öffnen, was der Bereich hält ------------------------------------------------------------- */

async function epochKey(ring: Ring, areaId: string, epoch: number): Promise<Uint8Array | undefined> {
  return (await areaKeys(ring, areaId)).get(epoch) ?? (await areaKeys(ring, areaId, true)).get(epoch);
}

/** C eines Links — wer im Bereich schreibt, öffnet es mit dem Schlüssel des Bereichs; sonst `null`. */
export async function accessKey(ring: Ring, areaId: string, row: AiAccessRow): Promise<Uint8Array | null> {
  if (row.keySealed === null || row.epoch === null) return null;
  const key = await epochKey(ring, areaId, row.epoch);
  if (key === undefined) return null;
  try {
    return await open(key, keyAad(row.id), fromBase64Url(row.keySealed));
  } catch {
    return null;
  }
}

/** Den Link noch einmal zeigen — wer prowadzi, öffnet das versiegelte Geheimnis; sonst `null`. */
export async function aiLinkOf(ring: Ring, areaId: string, row: AiAccessRow): Promise<string | null> {
  const secret = await aiSecretOf(ring, areaId, row);
  return secret === null ? null : aiLink(secret);
}

/** Das Geheimnis eines Links selbst (für die Freigabe an einen Assistenten über OAuth, `AiConnect.tsx`). */
export async function aiSecretOf(ring: Ring, areaId: string, row: AiAccessRow): Promise<string | null> {
  if (row.tokenSealed === null || row.epoch === null) return null;
  const key = await epochKey(ring, areaId, row.epoch);
  if (key === undefined) return null;
  try {
    return await openText(key, linkAad(row.id), fromBase64Url(row.tokenSealed));
  } catch {
    return null;
  }
}

/* -- 0127: einen Assistenten über OAuth verbinden (MCP) --------------------------------------------- */

export interface ConnectRequest {
  readonly id: string;
  readonly client: string;
  readonly clientId: string | null;
  readonly redirectHost: string;
  readonly scope: string | null;
  readonly expiresAt: string;
}

export const loadConnectRequest = (id: string): Promise<ConnectRequest> => call(`/oauth/request/${enc(id)}`);

export const approveConnect = (grant: string, secrets: readonly string[]): Promise<{ redirect: string }> =>
  call('/oauth/approve', { method: 'POST', body: JSON.stringify({ grant, secrets }) });

export const denyConnect = (grant: string): Promise<{ redirect: string }> =>
  call('/oauth/deny', { method: 'POST', body: JSON.stringify({ grant }) });

/* -- 0138: Verbindungen, die Bereiche dazubekommen (`backend/Api/Library/AiMcpConnections.cs`) ----------- */

/** Warum ein Bereich einer Verbindung gerade (nicht) gelesen wird. */
export type McpAreaStatus = 'ok' | 'expired' | 'pending' | 'notLeader' | 'creatorLeft';

export interface McpArea {
  readonly accessId: string;
  readonly areaId: string;
  /** Der Name, wie der Dienst ihn kennt — der Browser nimmt lieber seinen eigenen. */
  readonly areaName: string;
  readonly expiresAt: string;
  readonly wholeArea: boolean;
  readonly addedAt: string;
  readonly status: McpAreaStatus;
}

export interface McpConnection {
  readonly id: string;
  readonly client: string;
  readonly createdAt: string;
  readonly expiresAt: string;
  readonly lastUsedAt: string | null;
  readonly areas: readonly McpArea[];
  readonly max: number;
}

const connections = '/workspace/ai-connections';

export const loadMcpConnections = (): Promise<{ readonly connections: readonly McpConnection[] }> => call(connections);

/** Einen Bereich hinzufügen: das Geheimnis eines seiner Links (nur wer ihn prowadzi, öffnet es). Ersetzt einen anderen Link desselben Bereichs. */
export const addMcpArea = (connectionId: string, secret: string): Promise<{ readonly added: boolean; readonly accessId: string }> =>
  call(`${connections}/${enc(connectionId)}/links`, { method: 'POST', body: JSON.stringify({ secret }) });

export const removeMcpArea = (connectionId: string, accessId: string): Promise<{ readonly removed: boolean }> =>
  call(`${connections}/${enc(connectionId)}/links/${enc(accessId)}`, { method: 'DELETE' });

export const revokeMcpConnection = (connectionId: string): Promise<{ readonly revoked: boolean }> =>
  call(`${connections}/${enc(connectionId)}`, { method: 'DELETE' });

/**
 * DER LINK, DEN EIN BEREICH EINER VERBINDUNG GIBT: ein geltender, der dem ganzen Bereich folgt, sonst irgendein
 * geltender; keiner — `null` (dann legt `ensureAreaLink` einen an). Nur Links, deren Geheimnis ich öffnen kann.
 */
export const bestAreaLink = (list: AiAccessList): AiAccessRow | null =>
  list.accesses.filter((a) => a.works && a.tokenSealed !== null).sort((a, b) => Number(b.wholeArea === true) - Number(a.wholeArea === true) || b.expiresAt.localeCompare(a.expiresAt))[0] ?? null;

/**
 * Das Geheimnis des Links, den ein Bereich einer Verbindung gibt — ein vorhandener (`bestAreaLink`) oder ein neuer
 * für den ganzen Bereich (`days` Tage). `made`: ob einer angelegt wurde.
 */
export async function ensureAreaLink(
  ring: Ring, areaId: string, libraries: readonly string[], days: number, progress?: (done: number, total: number) => void
): Promise<{ readonly secret: string | null; readonly made: boolean }> {
  const found = bestAreaLink(await loadAiAccess(areaId));
  if (found !== null) {
    const secret = await aiSecretOf(ring, areaId, found);
    if (secret !== null) return { secret, made: false };
  }
  const created = await createAiAccess(ring, areaId, libraries, days, progress, true);
  const row = (await loadAiAccess(areaId)).accesses.find((a) => a.id === created.id);
  return { secret: row === undefined ? null : await aiSecretOf(ring, areaId, row), made: true };
}

/** Die Adresse des MCP-Servers (für die Anleitung in der Karte). */
export function mcpUrl(): string {
  const origin = /^https?:\/\//.test(API) ? API : `${window.location.origin}${API}`;
  return `${origin}/mcp`;
}

/**
 * Frisch abgleichen. Ein Abgleich, der schon lief, könnte VOR dem Stand
 * begonnen haben, den der Dienst gerade nannte — der zweite beginnt sicher
 * danach (und holt sonst nur, was seither kam).
 */
async function syncedAfter(store: LibraryStore): Promise<void> {
  await store.sync();
  await store.sync();
}

/** Wer liest — aus `areaPublic` und `areaRuleAt` der Zeile, genau wie `BaseVisibility` („Kto czyta"). */
const readersOf = (row: { readonly areaPublic?: boolean; readonly areaRuleAt?: string | null }): Readers =>
  row.areaPublic !== true ? 'members' : row.areaRuleAt != null ? 'everyone' : 'members-until-opened';

/**
 * 2026-12-25 — WHAT AN AI LINK CAN HOLD: the listed collections and the Cantoria (`studio`) — the lists of the parts leave studios
 * out (`loadLibraries`, `studioRows`), the panels offer them. `aiPartKind` names a row's kind as the link does.
 */
export async function aiCollections(): Promise<LibraryRow[]> {
  const listed = (await loadLibraries()).libraries;
  return [...listed, ...studioRows()];
}
export const aiPartKind = (row: { readonly kind?: string | null }): LibraryKind => (row.kind === STUDIO_KIND ? STUDIO_KIND : libraryKindOf(row));

/** Die Behälter eines Links, offen und abgeglichen — nur die dieses Bereichs. */
async function openScope(ring: Ring, areaId: string, libraryIds: readonly string[]): Promise<ScopePart[]> {
  const rows = (await loadLibraries()).libraries.filter((r) => r.areaId === areaId && libraryIds.includes(r.libraryId));
  const opened = await openLibraries(ring, rows);
  const parts = opened.map((row) => ({ store: storeOf(ring, row), kind: libraryKindOf(row), name: row.name, readers: readersOf(row) }));
  for (const part of parts) await syncedAfter(part.store);
  return parts;
}

/**
 * Wie gross eine gepackte Abschrift höchstens sein darf. 2026-12-29: der Dienst nähme 32 MB, das IIS davor aber nur Anfragen bis
 * 30 000 000 Bytes und antwortet dann ohne Grund — also darunter, mit Rand für ihre Hülle, und hier mit Worten.
 */
const MAX_PACKED = 28 * 1024 * 1024;

/**
 * 2026-10-24 — DIE TEXTE EINES BEHÄLTERS ÖFFNEN: ihre Teile sind schwere Einträge (nur ihre Zeilen
 * kommen beim Abgleich) — für die Abschrift werden sie geholt. Nur eine Bibliothek hat Texte.
 */
async function withTexts(parts: readonly ScopePart[], libraryId: string, say: (detail: string) => void = () => undefined): Promise<ScopePart[]> {
  const part = parts.find((p) => p.store.libraryId === libraryId);
  if (part === undefined || part.kind !== 'books' || part.texts !== undefined) return [...parts];
  const manifests = part.store.all().filter((e) => e.kind === TEXT_KIND);
  if (manifests.length === 0) return [...parts];
  const ids = manifests.flatMap((m) => readManifest(m.data).parts.map((x) => x.id));
  /* 2026-11-23 — in Portionen, mit Fortschritt: eine grosse Bibliothek braucht hier Minuten, und man soll sehen, dass es geht. */
  const opened: Awaited<ReturnType<typeof part.store.heavyMany>> = [];
  for (let at = 0; at < ids.length; at += HEAVY_BATCH) {
    say(t('aiAccess.panel.stage.loading', { name: part.name, done: at, total: ids.length }));
    opened.push(...await part.store.heavyMany(ids.slice(at, at + HEAVY_BATCH)));
  }
  const byId = new Map(opened.filter((e): e is NonNullable<typeof e> => e !== null).map((e) => [e.id, e]));
  const texts = manifests.map((entry) => ({ entry, parts: readManifest(entry.data).parts.flatMap((x) => { const e = byId.get(x.id); return e === undefined ? [] : [{ id: e.id, data: e.data }]; }) }));
  return parts.map((p) => (p === part ? { ...p, texts } : p));
}

/** So viele Teile eines Textes werden auf einmal geholt; so viele Stücke zugleich hinaufgeladen. */
const HEAVY_BATCH = 40;
const UPLOADS_AT_ONCE = 4;

/* -- Auffrischen -------------------------------------------------------------------------------- */

/**
 * DIE ABSCHRIFTEN AUFFRISCHEN — jede, deren Behälter sich seit ihrem Bau
 * geändert hat (oder die es noch nicht gibt). `only`: nur dieser Behälter;
 * `accessId`: nur dieser Link; `all`: auch frische. Der Stand, gegen den
 * verglichen wird, kommt VOR dem Abgleich (`loadAiAccess`, dann `openScope`):
 * kam inzwischen etwas dazu, ist die Abschrift beim nächsten Mal wieder alt —
 * verloren geht nichts.
 */
export async function refreshAiAccess(
  ring: Ring, areaId: string,
  opts: { readonly only?: string; readonly accessId?: string; readonly all?: boolean; readonly progress?: (done: number, total: number, detail?: string) => void } = {}
): Promise<Refreshed> {
  const list = await loadAiAccess(areaId);
  if (!list.writes) return { refreshed: 0, failed: 0 };
  const jobs = list.accesses
    .filter((a) => a.ready && !a.expired && a.keySealed !== null && (opts.accessId === undefined || a.id === opts.accessId))
    .map((a) => ({ access: a, parts: a.parts.filter((p) => (opts.only === undefined || p.libraryId === opts.only) && (opts.all === true || !p.fresh)) }))
    .filter((job) => job.parts.length > 0);
  const total = jobs.reduce((sum, job) => sum + job.parts.length, 0);
  if (total === 0) return { refreshed: 0, failed: 0 };

  const { gzip, snapshotDoc, snapshotSetup, snapshotTextObjects, withTextStates, MAX_TEXT_OBJECT } = await import('./aiSnapshot');
  const scopes = new Map<string, ScopePart[]>();
  let refreshed = 0;
  let failed = 0;
  let reason: string | undefined;
  opts.progress?.(0, total);
  for (const job of jobs) {
    const key = await accessKey(ring, areaId, job.access);
    if (key === null) { failed += job.parts.length; reason ??= t('aiAccess.panel.noKeyHere'); continue; }
    /* Titel und Verweise nur innerhalb der Behälter DIESES Links. */
    const scopeIds = job.access.parts.map((p) => p.libraryId).sort();
    let parts = scopes.get(scopeIds.join(','));
    /* 2026-12-25 — a studio is built on its own (below): a job of studios only opens no other collection. */
    if (parts === undefined && job.parts.some((p) => p.kind !== STUDIO_KIND)) { parts = await openScope(ring, areaId, scopeIds); scopes.set(scopeIds.join(','), parts); }
    for (const part of job.parts) {
      try {
        /*
          2026-12-25 — THE CANTORIUM (`studio`): its own snapshot, a summary per session for a coach (tracks; per note bar, syllable,
          cents and ms, what was corrected, what is open — `cantorium/links/aiStudio.ts`, MCP `get_cantorium_sessions`). Its code
          loads only here, when a link holds a studio.
        */
        if (part.kind === STUDIO_KIND) {
          const { studioSnapshot } = await import('../cantorium/links/aiStudio');
          const doc = await studioSnapshot(ring, part.libraryId, new Date().toISOString());
          const sealed = await seal(key, snapshotAad(part.libraryId), await gzip(JSON.stringify(doc)));
          await uploadSnapshot(areaId, job.access.id, part.libraryId, markWithFormat(part.mark), doc.entries.length, sealed);
          refreshed += 1;
          opts.progress?.(refreshed + failed, total);
          continue;
        }
        /* 2026-10-24 — mit den vollständigen Texten, die in diesem Behälter liegen; zu gross: ohne sie (die Einträge zuerst). */
        /* 2026-11-23 — was gerade geschieht, mit Zahlen (die Zahl der Behälter allein steht sonst minutenlang still). */
        const say = (detail: string) => opts.progress?.(refreshed + failed, total, detail);
        const scope = await withTexts(parts ?? [], part.libraryId, say);
        const madeAt = new Date().toISOString();
        /* 2026-10-30 — eine Baza wiedzy: dazu, was ihr Lernen steuert (`get_knowledge_setup`). */
        const setup = await snapshotSetup(scope, part.libraryId);
        /*
          2026-11-22 (0145) — DIE TEXTE JE TEXT: erst die Stücke, die der Dienst noch nicht hat (nur geänderte Texte), dann das
          Verzeichnis, zuletzt fort, was es nicht mehr nennt. Ein Stück, das zu gross ist oder nicht ankommt, betrifft nur seinen Text.
        */
        const texts = scope.find((p) => p.store.libraryId === part.libraryId)?.texts;
        let index: Awaited<ReturnType<typeof snapshotTextObjects>>['texts'] | undefined;
        let keep: string[] = [];
        if (texts !== undefined && texts.length > 0) {
          const name = scope.find((p) => p.store.libraryId === part.libraryId)?.name ?? '';
          say(t('aiAccess.panel.stage.cutting', { name, count: texts.length }));
          const objects = await snapshotTextObjects(scope, part.libraryId);
          const have = new Set((await listTextObjects(areaId, job.access.id, part.libraryId)).hashes);
          const bad = new Map<string, 'too_large' | 'not_uploaded'>();
          /* Nur neue Stücke, vier zugleich; jedes für sich (eines, das scheitert, betrifft nur seinen Text). */
          const todo = [...objects.chunks].filter(([hash]) => !have.has(hash));
          let sent = 0;
          say(t('aiAccess.panel.stage.pieces', { name, done: 0, total: todo.length }));
          const worker = async () => {
            for (let next = todo.shift(); next !== undefined; next = todo.shift()) {
              const [hash, json] = next;
              const sealedText = await seal(key, textAad(part.libraryId), await gzip(json));
              if (sealedText.length > MAX_TEXT_OBJECT) bad.set(hash, 'too_large');
              else {
                try { await uploadTextObject(areaId, job.access.id, part.libraryId, hash, sealedText); have.add(hash); }
                catch { bad.set(hash, 'not_uploaded'); }
              }
              sent += 1;
              say(t('aiAccess.panel.stage.pieces', { name, done: sent, total: sent + todo.length }));
            }
          };
          await Promise.all(Array.from({ length: UPLOADS_AT_ONCE }, worker));
          say(t('aiAccess.panel.stage.index', { name }));
          index = withTextStates(objects.texts, bad);
          keep = [...objects.chunks.keys()].filter((h) => have.has(h));
        }
        let doc = snapshotDoc(scope, part.libraryId, madeAt, true, setup, index);
        let packed = await gzip(JSON.stringify(doc));
        if (packed.length > MAX_PACKED && doc.texts !== undefined) {
          doc = snapshotDoc(scope, part.libraryId, madeAt, false, setup);
          packed = await gzip(JSON.stringify(doc));
        }
        if (packed.length > MAX_PACKED) throw new WorkspaceError(t('aiAccess.panel.tooLarge', { mb: Math.ceil(packed.length / (1024 * 1024)), max: MAX_PACKED / (1024 * 1024) }));
        const sealed = await seal(key, snapshotAad(part.libraryId), packed);
        await uploadSnapshot(areaId, job.access.id, part.libraryId, markWithFormat(part.mark), doc.entries.length, sealed);
        if (index !== undefined) await keepTextObjects(areaId, job.access.id, part.libraryId, keep).catch(() => undefined);
        refreshed += 1;
      } catch (e) {
        failed += 1;
        reason ??= e instanceof Error && e.message !== '' ? e.message : undefined;
      }
      opts.progress?.(refreshed + failed, total);
    }
  }
  return { refreshed, failed, ...(reason === undefined ? {} : { reason }) };
}

/* -- Ein neuer Behälter im Bereich (0128) -------------------------------------------------------- */

/**
 * EIN BEHÄLTER WURDE ANGELEGT (`library.ts` → `createLibrary`): der Dienst hat ihn den Links
 * gegeben, die ihrem Bereich folgen; dieser Browser (er schreibt dort, sonst hätte er ihn
 * nicht anlegen dürfen) baut gleich seine erste Abschrift — leer, aber da: der Assistent sieht
 * den neuen Behälter sofort, über den Link und über MCP.
 */
export function aiCollectionAdded(ring: Ring, areaId: string, libraryId: string): void {
  forgetAiWatch(areaId);
  void ensureAiSnapshot(ring, areaId, libraryId).catch(() => undefined);
}

/* -- 2026-12-06: Die Abschrift entsteht sicher — und man sieht, wie es um sie steht ---------------- */

/** Was dieser Tab über die Abschrift eines Behälters weiss (für „AI sieht den Stand von …"). */
export interface AiBuild {
  readonly state: 'building' | 'done' | 'failed';
  readonly at: number;
  readonly reason?: string;
}
const builds = new Map<string, AiBuild>();
export const AI_BUILD_EVENT = 'recreatio:ai-build';
export const aiBuildOf = (libraryId: string): AiBuild | undefined => builds.get(libraryId);
function noteBuild(libraryId: string, build: AiBuild): void {
  builds.set(libraryId, build);
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(AI_BUILD_EVENT, { detail: libraryId }));
}

/** Gibt es einen Link, der diesen Behälter abschreibt, und ist eine seiner Abschriften nicht frisch? */
export function partsNeedingBuild(list: AiAccessList, libraryId: string): AiPart[] {
  if (!list.writes) return [];
  return list.accesses.filter((a) => a.ready && !a.expired && a.works && a.keySealed !== null)
    .flatMap((a) => a.parts.filter((p) => p.libraryId === libraryId && snapshotState(p) !== 'fresh'));
}

/** Nach dem Anlegen eines Behälters: nachsehen, wieder versuchen (der erste Versuch kann vor dem Abgleich liegen). */
const RETRY_MS = [0, 5_000, 20_000, 60_000] as const;

/**
 * DIE ABSCHRIFT EINES BEHÄLTERS BAUEN, BIS SIE DA IST — nach dem Anlegen (`aiCollectionAdded`) und beim ersten Öffnen
 * (`aiCatchUp`): fehlt sie, ist sie alt oder aus einer älteren Fassung, entsteht sie; scheitert ein Versuch, folgt der
 * nächste (bis zu vier). Ohne Link, der den Behälter abschreibt, geschieht nichts.
 */
export async function ensureAiSnapshot(ring: Ring, areaId: string, libraryId: string, delays: readonly number[] = RETRY_MS): Promise<Refreshed> {
  let last: Refreshed = { refreshed: 0, failed: 0 };
  for (const delay of delays) {
    if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
    const list = await loadAiAccess(areaId).catch(() => null);
    if (list === null) continue;
    if (partsNeedingBuild(list, libraryId).length === 0) {
      if (builds.get(libraryId)?.state === 'building') noteBuild(libraryId, { state: 'done', at: Date.now() });
      return last;
    }
    noteBuild(libraryId, { state: 'building', at: Date.now() });
    last = await refreshAiAccess(ring, areaId, { only: libraryId }).catch((e: unknown) => ({ refreshed: 0, failed: 1, reason: e instanceof Error ? e.message : undefined }));
    noteBuild(libraryId, last.failed > 0 ? { state: 'failed', at: Date.now(), ...(last.reason === undefined ? {} : { reason: last.reason }) } : { state: 'done', at: Date.now() });
    if (last.failed === 0) return last;
  }
  return last;
}

/** Je Behälter einmal je Tab: beim ersten Öffnen nachsehen, ob seine Abschrift fehlt oder alt ist. */
const caughtUp = new Set<string>();
const CATCH_UP_DELAY = 3_000;

/**
 * BEIM ÖFFNEN (`libraryStore.ts`, erster Abgleich): eine fehlende, alte oder aus älterer Fassung stammende Abschrift
 * entsteht, ohne dass der Besitzer etwas schreiben muss. Je Behälter einmal je Tab, kurz nach dem Öffnen.
 */
export function aiCatchUp(ring: Ring, areaId: string, libraryId: string): void {
  if (caughtUp.has(libraryId) || typeof window === 'undefined') return;
  caughtUp.add(libraryId);
  window.setTimeout(() => { void ensureAiSnapshot(ring, areaId, libraryId, [0]).catch(() => undefined); }, CATCH_UP_DELAY);
}

/* -- Nach dem Schreiben ------------------------------------------------------------------------- */

/** Wie lange nach dem letzten Schreiben in einem Behälter gewartet wird, bevor die Abschrift neu entsteht. */
const QUIET_MS = 45_000;
/** Wie lange die Antwort „hat dieser Bereich einen Link?" gilt. */
const WATCH_MS = 10 * 60_000;

/** Je Bereich: welche Behälter ein geltender Link abschreibt (und ob ich dort schreibe — sonst keiner). */
const watched = new Map<string, { readonly at: number; readonly copied: Promise<ReadonlySet<string>> }>();
const timers = new Map<string, { readonly timer: number; readonly run: () => void }>();

/** Nach dem Anlegen oder Löschen eines Links: neu nachsehen. */
export function forgetAiWatch(areaId: string): void {
  watched.delete(areaId);
}

/**
 * EIN BEHÄLTER WURDE GESCHRIEBEN (`libraryStore.ts`): wenn Ruhe ist, einmal
 * nachsehen, ob ein Link dieses Bereichs ihn abschreibt — dann auffrischen.
 * Ein Bereich ohne Link kostet eine Frage je zehn Minuten, sonst nichts.
 */
export function libraryWritten(ring: Ring, areaId: string, libraryId: string): void {
  if (typeof window === 'undefined') return;
  const before = timers.get(libraryId);
  if (before !== undefined) window.clearTimeout(before.timer);
  const run = () => {
    timers.delete(libraryId);
    void (async () => {
      let seen = watched.get(areaId);
      if (seen === undefined || Date.now() - seen.at > WATCH_MS) {
        const copied = loadAiAccess(areaId)
          .then((l) => new Set(l.writes ? l.accesses.filter((a) => a.works).flatMap((a) => a.parts.map((p) => p.libraryId)) : []))
          .catch(() => new Set<string>());
        seen = { at: Date.now(), copied };
        watched.set(areaId, seen);
      }
      if (!(await seen.copied).has(libraryId)) return;
      noteBuild(libraryId, { state: 'building', at: Date.now() });
      const done = await refreshAiAccess(ring, areaId, { only: libraryId }).catch((e: unknown) => ({ refreshed: 0, failed: 1, reason: e instanceof Error ? e.message : undefined }));
      noteBuild(libraryId, done.failed > 0 ? { state: 'failed', at: Date.now(), ...(done.reason === undefined ? {} : { reason: done.reason }) } : { state: 'done', at: Date.now() });
    })();
  };
  timers.set(libraryId, { timer: window.setTimeout(run, QUIET_MS), run });
  flushWhenHidden();
}

/**
 * 2026-11-03 — WER DIE APP VERLÄSST, WARTET NICHT AUF DIE RUHE: wird der Tab verborgen (ein anderer Tab, das Telefon
 * gesperrt, die App im Hintergrund), entstehen die anstehenden Abschriften gleich — sonst trüge die Abschrift den
 * Stand vor der letzten Änderung, bis jemand die App wieder öffnet.
 */
let flushing = false;
function flushWhenHidden(): void {
  if (flushing || typeof document === 'undefined') return;
  flushing = true;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    for (const [, pending] of [...timers]) { window.clearTimeout(pending.timer); pending.run(); }
  });
}

/**
 * 2026-11-03 — GLEICH AUFFRISCHEN (nach einem Import): die Abschriften dieses Behälters entstehen sofort, nicht erst
 * nach der Ruhe — ein Assistent, der über MCP prüft, was der Import gespeichert hat, sieht es gleich. Ohne Link: nichts.
 */
export async function libraryWrittenNow(ring: Ring, areaId: string, libraryId: string, all = false): Promise<Refreshed> {
  const pending = timers.get(libraryId);
  if (pending !== undefined) { window.clearTimeout(pending.timer); timers.delete(libraryId); }
  forgetAiWatch(areaId);
  noteBuild(libraryId, { state: 'building', at: Date.now() });
  const done = await refreshAiAccess(ring, areaId, { only: libraryId, all }).catch((e: unknown) => ({ refreshed: 0, failed: 1, reason: e instanceof Error ? e.message : undefined }));
  noteBuild(libraryId, done.failed > 0 ? { state: 'failed', at: Date.now(), ...(done.reason === undefined ? {} : { reason: done.reason }) } : { state: 'done', at: Date.now() });
  return done;
}
