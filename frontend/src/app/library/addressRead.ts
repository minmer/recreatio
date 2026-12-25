/**
 * 2026-12-25 — THE ADDRESSES OF PEOPLE, AREAS, APPOINTMENTS AND HOUSEHOLDS in a field, as a target of the reference index:
 * `person:… · seat:… · link:… · contact:… · area:… · event:… · household:…`, optionally `#place` (an occurrence, a person in the
 * household). Since package 5 it reads them through joint 1 (`core/address.ts`, People & Groups) — ids are full UUIDs, a place
 * at most `PLACE_MAX`. An entry id, a lasting name or a cross-base link is no address here (the index reads those itself). Pure.
 */

import { ID_KINDS, readAddress, type IdKind } from '../core/address';

export const ADDRESS_KINDS = ID_KINDS;
export type AddressKind = IdKind;

const isKind = (kind: string): kind is AddressKind => (ID_KINDS as readonly string[]).includes(kind);

/** An address of a person, area, appointment or household as a target of the reference index (`kind:id`, lower case), with its place. */
export function addressTarget(value: string): { readonly target: string; readonly kind: AddressKind; readonly place: string } | null {
  const address = readAddress(value);
  if (address === null || !isKind(address.kind) || !('id' in address)) return null;
  return { target: `${address.kind}:${address.id}`, kind: address.kind, place: address.place ?? '' };
}
