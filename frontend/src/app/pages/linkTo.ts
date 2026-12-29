/** 2026-12-29 — where a typed address leads: a page of the house, or, written out (`https:`, `mailto:`, `tel:`, `www.…`), outside. */

import { pagePath } from '../routes';

export function linkTo(said: string): { readonly href: string; readonly away: boolean } {
  const s = said.trim();
  if (/^https?:\/\//i.test(s)) return { href: s, away: true };
  if (/^(?:mailto:|tel:)/i.test(s)) return { href: s, away: false };
  if (/^www\.[^\s/]+\.[^\s]+$/i.test(s)) return { href: `https://${s}`, away: true };
  if (s.startsWith('#')) return { href: s, away: false };
  return { href: pagePath(s), away: false };
}
