/**
 * ORBIS STORE — MAY THIS SERVICE HOLD ORBIS? `GET /workspace/library/features` → `{ orbis: boolean }`. An older service does not know the
 * question, a service before the migration 0167 says `false`: then Orbis says what is missing and offers nothing that would fail.
 */

import { t as say, type T } from '../../core/i18n';
import { call, Unreachable } from '../../core/session';

export type Missing = 'serviceTooOld' | 'migrationMissing' | 'offline' | 'refused';
export type Features = { readonly orbis: true } | { readonly orbis: false; readonly why: Missing };

let known: Features | null = null;

/** Asked once per tab as soon as the answer is yes; every other answer is asked again the next time. */
export async function orbisFeatures(): Promise<Features> {
  if (known !== null) return known;
  try {
    const said = await call<{ orbis?: unknown } | null>('/workspace/library/features');
    if (said?.orbis === true) return known = { orbis: true };
    return { orbis: false, why: typeof said?.orbis === 'boolean' ? 'migrationMissing' : 'serviceTooOld' };
  } catch (e) {
    if (e instanceof Unreachable) return { orbis: false, why: 'offline' };
    const status = (e as { status?: unknown }).status;
    return { orbis: false, why: status === 404 || status === 405 ? 'serviceTooOld' : 'refused' };
  }
}

export const missingText = (why: Missing, t: T | typeof say = say): string => t(`orbisStore.missing.${why}`);
