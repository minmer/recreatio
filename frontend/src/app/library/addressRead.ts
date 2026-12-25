/**
 * 2026-12-25 — STAND-IN FOR JOINT 1 (`core/address.ts`, built by People & Groups): reads the addresses of people, areas,
 * appointments and households in a field — `person:… · seat:… · link:… · contact:… · area:… · event:… · household:…`,
 * optionally `#place` (an occurrence, a person in the household). Pure. When `core/address.ts` exists, `addressTarget`
 * calls it; until then this is the same grammar for the prefixes (documentation/common-goal/DECISIONS.md, A3.1).
 */

const PREFIX = /^(person|seat|link|contact|area|event|household):([A-Za-z0-9][A-Za-z0-9_.-]{0,80})(?:#(.{1,120}))?$/;

export const ADDRESS_KINDS = ['person', 'seat', 'link', 'contact', 'area', 'event', 'household'] as const;
export type AddressKind = typeof ADDRESS_KINDS[number];

/** An address of a person, area, appointment or household as a target of the reference index (`kind:id`, lower case), with its place. */
export function addressTarget(value: string): { readonly target: string; readonly kind: AddressKind; readonly place: string } | null {
  const m = PREFIX.exec(value.trim());
  if (m === null) return null;
  return { target: `${m[1]}:${m[2]!.toLowerCase()}`, kind: m[1] as AddressKind, place: (m[3] ?? '').trim() };
}
