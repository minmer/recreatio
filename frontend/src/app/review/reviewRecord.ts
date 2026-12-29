/**
 * REVIEW LOG — A RECORD AND WHAT FOLLOWS FROM IT (documentation/orbis/REVIEW-LOG.md). The same shape and the same rules as in the service
 * (`backend/Api/Library/AiMcp.ReviewLog.cs`): `scripts/app-review-check.mjs` and `Api.Tests/ReviewChecks.cs` hold both against one fixture.
 */

import { aad, Field, open, openText, sealText, type Aad } from '../core/crypto';

export type Result = 'good' | 'changes' | 'problem' | 'open';
export const RESULTS: readonly Result[] = ['good', 'changes', 'problem', 'open'];

export interface ReviewRecord {
  readonly v: 1;
  readonly kind: 'check' | 'message';
  readonly targets?: readonly string[];
  /** What the targets were called then: the thing itself may be gone. */
  readonly names?: readonly string[];
  readonly result?: Result;
  readonly text?: string;
  readonly by?: { readonly name?: string; readonly model?: string };
  /** The state of the content (Orbis: `WorldEntry.state`). */
  readonly state?: number;
  /** Fingerprints of the targets and of what they rest on. */
  readonly prints?: Readonly<Record<string, string>>;
  /** The record this one answers. */
  readonly to?: string;
}

/** Something that can be checked. The service calls it `ReviewTarget`. */
export interface Target {
  readonly id: string;
  readonly name?: string;
  readonly title?: string;
  readonly in?: string;
  readonly print: string;
  readonly rests?: readonly string[];
}

/* -- Labels and seals ---------------------------------------------------------------------------------------- */

export const keyAad = (library: string, epoch: number): Aad => aad('review', `key-${epoch}`, library, Field.ReviewKey, 1);
export const noteAad = (library: string, note: string): Aad => aad('review', `note-${library}`, note, Field.ReviewNote, 1);
export const partAad = (library: string): Aad => aad('ai', 'review', library, Field.ReviewPart, 1);
export const restsAad = (library: string): Aad => aad('ai', 'review_rests', library, Field.ReviewPart, 1);

export const sealRecord = (key: Uint8Array, library: string, id: string, record: ReviewRecord): Promise<Uint8Array> =>
  sealText(key, noteAad(library, id), JSON.stringify(record));

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const strings = (v: unknown): string[] | undefined => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : undefined);

/** Written by people and by assistants of every version: read tolerantly, `null` if it is no record. */
export function readRecord(raw: unknown): ReviewRecord | null {
  if (!isRecord(raw) || raw.v !== 1 || (raw.kind !== 'check' && raw.kind !== 'message')) return null;
  const by = isRecord(raw.by) ? raw.by : {};
  const targets = strings(raw.targets);
  const names = strings(raw.names);
  const result = RESULTS.find((r) => r === raw.result);
  return {
    v: 1, kind: raw.kind,
    ...(targets === undefined ? {} : { targets }), ...(names === undefined ? {} : { names }), ...(result === undefined ? {} : { result }),
    ...(typeof raw.text === 'string' ? { text: raw.text } : {}),
    by: { ...(typeof by.name === 'string' ? { name: by.name } : {}), ...(typeof by.model === 'string' ? { model: by.model } : {}) },
    ...(typeof raw.state === 'number' ? { state: raw.state } : {}),
    ...(isRecord(raw.prints) ? { prints: Object.fromEntries(Object.entries(raw.prints).filter((e): e is [string, string] => typeof e[1] === 'string')) } : {}),
    ...(typeof raw.to === 'string' ? { to: raw.to } : {})
  };
}

export async function openRecord(key: Uint8Array, library: string, id: string, sealed: Uint8Array): Promise<ReviewRecord | null> {
  try { return readRecord(JSON.parse(await openText(key, noteAad(library, id), sealed))); } catch { return null; }
}

/** The payload of a key row: R of its epoch, then R0, from which the slots come. */
export async function openKeyRow(areaKey: Uint8Array, library: string, epoch: number, sealed: Uint8Array): Promise<{ readonly key: Uint8Array; readonly slotKey: Uint8Array } | null> {
  try {
    const both = await open(areaKey, keyAad(library, epoch), sealed);
    return both.length === 64 ? { key: both.slice(0, 32), slotKey: both.slice(32) } : null;
  } catch { return null; }
}

/* -- What follows ---------------------------------------------------------------------------------------------- */

/** A check that says something: „open" is a check that was not finished. */
export const counts = (r: ReviewRecord): boolean => r.kind === 'check' && (r.result === 'good' || r.result === 'changes' || r.result === 'problem');

/**
 * What is another one now than when it was checked: the target itself, or anything it rests on whose fingerprint the record holds. A record
 * without a fingerprint of the target holds for nothing.
 */
export function changedSince(target: Target, then: Readonly<Record<string, string>> | undefined, now: (id: string) => string | undefined): string[] {
  if (then === undefined || then[target.id] !== target.print) return [target.id];
  return (target.rests ?? []).filter((id) => { const print = now(id); return then[id] !== undefined && print !== undefined && print !== then[id]; });
}

/** The fingerprints a check of these targets holds. */
export function printsOf(targets: readonly Target[], now: (id: string) => string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  for (const t of targets) {
    out[t.id] = t.print;
    for (const id of t.rests ?? []) { const print = now(id); if (print !== undefined) out[id] = print; }
  }
  return out;
}

/* -- Fingerprints ------------------------------------------------------------------------------------------------ */

/** The same value has the same text, however its keys were put in. */
export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map((v) => canonical(v ?? null)).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    return `{${Object.entries(value).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)).map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}
