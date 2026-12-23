/**
 * 2026-12-23 — PHASE 0, P0.4 (S3, PEOPLE-AND-GROUPS.md §8.1, §12.2): DIE WURZEL EINER WSPÓLNOTA MIT INNEREM UMSCHLAG.
 *
 * Bisher lag in der Wurzel `{doc, state, view}` unter dem Epochenschlüssel des Bereichs — und „Jednostki niżej widzą
 * tę" gibt jeder Position darunter Lesen auf der Wurzel: jeder Link öffnete die ganze Liste, auch die Felder nur für
 * die Leitenden (Gesundheit, Ernährung, Eltern, Geburtsdatum). Jetzt:
 *
 *   unter dem Epochenschlüssel (wie bisher)  { kind: "root", view, inner }
 *   inner                                    { v: 1, sealed, wraps: [{ roleId, key }] }
 *   sealed                                   {doc, state} unter einem ZUFÄLLIGEN Schlüssel — bei jedem Speichern neu
 *   wraps                                    dieser Schlüssel, RSA-verpackt für die Leitenden der Wurzel und für den,
 *                                            der speichert
 *
 * Wer liest, ohne zu führen, sieht `view` (Name, Positionen, wer dazugehört) und sonst nichts. Wer später leitend
 * dazukommt, bekommt den Schlüssel beim nächsten Speichern. Die alte Form (`kind: "community"`) liest sich weiter.
 *
 * Rein bis auf WebCrypto — `scripts/app-community-root-check.mjs` prüft es ohne Dienst.
 */

import { aad, Field, fromBase64Url, KEY_SIZE, open, seal, toBase64Url, unwrapKey, wrapKey } from '../core/crypto';
import { t } from '../core/i18n';
import type { Ring } from '../core/keys';
import { positionsOf, type CommunityDoc } from './community';
import { roleKey } from './communityCompile';
import type { CommunityState, Stored, UnitView } from './communityJson';

export const INNER_VERSION = 1;

/** Mehr Leitende als das hat keine Wurzel; jede Hülle kostet gut 700 Zeichen. */
export const MAX_READERS = 64;

const innerAad = (areaId: string) => aad('area', 'setup-inner', areaId.toLowerCase(), Field.AreaSetup, INNER_VERSION);
const wrapAad = (areaId: string, roleId: string) => aad('area', 'setup-inner-key', `${areaId.toLowerCase()}/${roleId.toLowerCase()}`, Field.AreaSetup, INNER_VERSION);

export interface InnerWrap { readonly roleId: string; readonly key: string }
export interface SealedInner { readonly v: 1; readonly sealed: string; readonly wraps: readonly InnerWrap[] }

/** Was in der neuen Form unter dem Epochenschlüssel liegt. */
export interface WireRoot { readonly kind: 'root'; readonly view: UnitView; readonly inner: SealedInner }

/** Was im inneren Umschlag liegt — genau das, was die alte Form offen neben `view` trug. */
export interface RootBody { readonly doc: CommunityDoc; readonly state: CommunityState }

/** Wer den inneren Schlüssel bekommt: eine Rolle und ihr öffentlicher Verpackungsschlüssel (SPKI, base64url). */
export interface Reader { readonly roleId: string; readonly wrapPublicKey: string }

/** Der private Verpackungsschlüssel einer Rolle (PKCS#8) — `null`: diese Rolle hält der Browser nicht. */
export type Opener = (roleId: string) => Promise<Uint8Array | null>;

const utf8 = new TextEncoder();

/** Jede Rolle einmal, in der gegebenen Reihenfolge, höchstens `MAX_READERS`. */
export function uniqueReaders(readers: readonly Reader[]): Reader[] {
  const seen = new Set<string>();
  const out: Reader[] = [];
  for (const r of readers) {
    const id = r.roleId.toLowerCase();
    if (id === '' || r.wrapPublicKey === '' || seen.has(id)) continue;
    seen.add(id);
    out.push({ roleId: id, wrapPublicKey: r.wrapPublicKey });
    if (out.length >= MAX_READERS) break;
  }
  return out;
}

/** {doc, state} in den inneren Umschlag — mit einem neuen Zufallsschlüssel für genau diese Fassung. */
export async function sealInner(areaId: string, body: RootBody, readers: readonly Reader[]): Promise<SealedInner> {
  const who = uniqueReaders(readers);
  if (who.length === 0) throw new Error(t('communities.root.noReaders'));
  const key = crypto.getRandomValues(new Uint8Array(KEY_SIZE));
  const sealed = await seal(key, innerAad(areaId), utf8.encode(JSON.stringify({ doc: body.doc, state: body.state })));
  const wraps: InnerWrap[] = [];
  for (const r of who) {
    wraps.push({ roleId: r.roleId, key: toBase64Url(await wrapKey(fromBase64Url(r.wrapPublicKey), wrapAad(areaId, r.roleId), key)) });
  }
  key.fill(0);
  return { v: INNER_VERSION, sealed: toBase64Url(sealed), wraps };
}

/** Den inneren Umschlag öffnen — mit der ersten Hülle, deren Rolle dieser Browser hält; sonst `null`. */
export async function openInner(areaId: string, inner: unknown, opener: Opener): Promise<RootBody | null> {
  if (inner === null || typeof inner !== 'object') return null;
  const i = inner as Partial<SealedInner>;
  if (i.v !== INNER_VERSION || typeof i.sealed !== 'string' || !Array.isArray(i.wraps)) return null;
  for (const w of i.wraps) {
    if (w === null || typeof w !== 'object' || typeof w.roleId !== 'string' || typeof w.key !== 'string') continue;
    let wrapPrivate: Uint8Array | null = null;
    try { wrapPrivate = await opener(w.roleId); } catch { wrapPrivate = null; }
    if (wrapPrivate === null) continue;
    try {
      const key = await unwrapKey(wrapPrivate, wrapAad(areaId, w.roleId), fromBase64Url(w.key));
      const plain = await open(key, innerAad(areaId), fromBase64Url(i.sealed));
      const body = JSON.parse(new TextDecoder().decode(plain)) as Partial<RootBody>;
      if (body.doc === undefined || body.state === undefined) return null;
      return { doc: body.doc, state: body.state };
    } catch {
      /* diese Hülle passt nicht — die nächste */
    }
  }
  return null;
}

/** Die Rollen eines Schlüsselbunds als Öffner. */
export const ringOpener = (ring: Ring | null): Opener => async (roleId) => {
  if (ring === null) return null;
  const id = ring.has(roleId) ? roleId : ring.has(roleId.toLowerCase()) ? roleId.toLowerCase() : null;
  return id === null ? null : ring.wrapPrivate(id);
};

/** Ist das die neue Form? (geprüft an der Gestalt, ohne zu öffnen) */
export const isWireRoot = (value: unknown): value is WireRoot =>
  value !== null && typeof value === 'object' && (value as { kind?: unknown }).kind === 'root'
  && typeof (value as { view?: unknown }).view === 'object' && typeof (value as { inner?: unknown }).inner === 'object';

/** In welcher Form das Dokument liegt: keines, die alte Wurzel, die neue Wurzel, eine Einheit. */
export type SetupForm = 'none' | 'old' | 'sealed' | 'unit';

/*
 * DIE ÄUSSERE HÜLLE unter dem Epochenschlüssel: Fassung 1 für die alte Form und die Einheiten, Fassung 2 für die neue
 * Wurzel. Ein Browser von gestern öffnet nur Fassung 1 — die neue Wurzel ist für ihn „nicht zu öffnen", und sein Import
 * hält an, bevor er etwas anlegt (sonst hielte er die Wurzel für leer und legte alle Einheiten und Links ein zweites Mal an).
 */
const OUTER_OLD = 1;
const OUTER_ROOT = 2;
const setupAad = (areaId: string, version: number) => aad('area', 'setup', areaId, Field.AreaSetup, version);

/** Versiegeln, wie es auf dem Dienst liegt — die neue Wurzel in Fassung 2, alles andere in Fassung 1. */
export const sealSetupValue = (key: Uint8Array, areaId: string, value: unknown): Promise<Uint8Array> =>
  seal(key, setupAad(areaId, isWireRoot(value) ? OUTER_ROOT : OUTER_OLD), utf8.encode(JSON.stringify(value)));

/** Öffnen — beide Fassungen; `undefined`: geht mit diesem Schlüssel nicht auf (oder Fassung 2 ohne neue Wurzel darin). */
export async function openSetupValue(key: Uint8Array, areaId: string, blob: Uint8Array): Promise<unknown> {
  for (const version of [OUTER_OLD, OUTER_ROOT]) {
    let plain: Uint8Array;
    try { plain = await open(key, setupAad(areaId, version), blob); } catch { continue; }
    try {
      const raw: unknown = JSON.parse(new TextDecoder().decode(plain));
      return version === OUTER_ROOT && !isWireRoot(raw) ? undefined : raw;
    } catch {
      return undefined;
    }
  }
  return undefined;
}

/**
 * Was unter dem Epochenschlüssel lag, als Dokument — beide Formen der Wurzel und die Einheit. Die neue Wurzel ohne
 * passende Hülle: nur ihre `view` (`kind: "root"`); die alte Form liest sich, wie sie ist.
 */
export async function readSetupValue(areaId: string, raw: unknown, opener: Opener): Promise<{ readonly stored: Stored | null; readonly form: SetupForm }> {
  if (raw === null || typeof raw !== 'object') return { stored: null, form: 'none' };
  if (isWireRoot(raw)) {
    const body = await openInner(areaId, raw.inner, opener);
    return { form: 'sealed', stored: body === null ? { kind: 'root', view: raw.view } : { kind: 'community', doc: body.doc, state: body.state, view: raw.view } };
  }
  const stored = raw as Stored;
  return { stored, form: stored.kind === 'unit' ? 'unit' : 'old' };
}

/**
 * WER DEN INNEREN SCHLÜSSEL BEKOMMT: wer speichert, die leitenden Positionen der Wurzel (Rechte „lead" in der obersten
 * Einheit), und jede Rolle, die den Bereich der Wurzel führt (admin) — denn nur wer führt, darf die Wurzel speichern und
 * ihren Verlauf lesen. Für eine Rolle ohne bekannten öffentlichen Schlüssel gibt es keine Hülle (sie bekommt sie beim
 * nächsten Speichern, wenn sie Mitglied ist).
 */
export function rootReaders(input: {
  readonly doc: CommunityDoc;
  readonly state: Pick<CommunityState, 'roles'>;
  readonly saver: Reader;
  readonly members: readonly { readonly roleId: string; readonly wrapPublicKey: string; readonly capabilities: readonly string[] }[];
  readonly publicKeyOf?: (roleId: string) => string | null;
}): Reader[] {
  const { doc, state, saver, members } = input;
  const byId = new Map(members.map((m) => [m.roleId.toLowerCase(), m.wrapPublicKey]));
  const keyOf = (roleId: string): string | null => byId.get(roleId.toLowerCase()) ?? input.publicKeyOf?.(roleId) ?? null;
  const out: Reader[] = [saver];
  for (const p of positionsOf(doc, doc.unit)) {
    if (p.rights !== 'lead') continue;
    const roleId = state.roles[roleKey(doc.unit.key, p.key)];
    const key = roleId === undefined ? null : keyOf(roleId);
    if (roleId !== undefined && key !== null) out.push({ roleId, wrapPublicKey: key });
  }
  for (const m of members) if (m.capabilities.includes('admin')) out.push({ roleId: m.roleId, wrapPublicKey: m.wrapPublicKey });
  return uniqueReaders(out);
}

/* -- Der Vergleich alt ↔ neu ------------------------------------------------------------------------------------ */

/** JSON mit geordneten Schlüsseln — derselbe Inhalt ergibt dieselbe Zeichenfolge, gleich in welcher Reihenfolge er entstand. */
export function canonical(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map((v) => (v === undefined ? 'null' : canonical(v))).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
}

/** Die erste Stelle, an der zwei Werte sich unterscheiden („doc.persons[2].fields.dieta") — `null`: gleich. */
export function firstDifference(a: unknown, b: unknown, path = ''): string | null {
  if (canonical(a) === canonical(b)) return null;
  const here = path === '' ? '(root)' : path;
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return here;
  if (Array.isArray(a) && Array.isArray(b)) {
    for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
      const d = firstDifference(a[i], b[i], `${path}[${i}]`);
      if (d !== null) return d;
    }
    return here;
  }
  const ra = a as Record<string, unknown>;
  const rb = b as Record<string, unknown>;
  const keys = [...new Set([...Object.keys(ra), ...Object.keys(rb)])].sort();
  for (const k of keys) {
    const d = firstDifference(ra[k], rb[k], path === '' ? k : `${path}.${k}`);
    if (d !== null) return d;
  }
  return here;
}

/** Was der Vergleich ergibt: gleich, oder die erste Stelle, die abweicht (höchstens 200 Zeichen, wie `app.move_check.note`). */
export function compareBodies(old: RootBody, now: RootBody): { readonly equal: boolean; readonly note: string | null } {
  const d = firstDifference({ doc: old.doc, state: old.state }, { doc: now.doc, state: now.state });
  return { equal: d === null, note: d === null ? null : d.slice(0, 200) };
}
