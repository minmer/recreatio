/**
 * 2026-12-21 — OTHER LEARNERS' BENCHES IN THE DEBRIEF, without anyone's name and without a new door in the service:
 *
 * <code>
 *   the author    "compare": true on the worksheet — the owner's permission, per worksheet
 *   the learner   after handing in: „show mine" — the state goes as a REPORT (`learn.ts` sendReport), sealed for the intake of the base's
 *                 area and kept without a holder. A random token says only that a later one (or „take it back") belongs to it; the
 *                 token itself stays in the learner's sealed progress
 *   the author    Cogita → To do: sees the offered states, chooses which are shown
 *   everybody     the chosen ones stand in ONE document of the base per worksheet (`benchshow`), sealed like every entry; the debrief
 *                 shows them small, a tap lays one beside one's own
 * </code>
 *
 * What was taken back leaves the document when someone who writes in the base next opens „To do" (only they can write there).
 * Nothing of this is ever in the JSON of a course.
 */

import { readShot, type WorldShot } from '../pages/motion/liveThings';
import { isObject, str } from '../core/jsonKit';
import { BENCH_MAX, BENCH_PREFIX, type FlowPosition, type Report } from './learn';
import type { CogitaLibrary } from './store';

/** One state on a bench: which bench it belongs to (`bench`, `sign`: `InteractiveAnswer.tsx` benchOf), and the token of its giver. */
export interface OfferedBench {
  readonly token: string;
  readonly bench: string;
  readonly sign: string;
  readonly shot: WorldShot;
}

export const SHOWN_DOC = 'benchshow' as const;
/** So many are shown per worksheet, and so large they may be together (every learner loads them with the base). */
export const SHOWN_MAX = 12;
const SHOWN_CHARS = 400_000;

const readOffered = (raw: unknown): OfferedBench | null => {
  if (!isObject(raw)) return null;
  const token = str(raw.token);
  const sign = str(raw.sign);
  const shot = readShot(raw.shot);
  return token === '' || token.length > 64 || sign === '' || shot === null || JSON.stringify(shot).length > BENCH_MAX ? null : { token, bench: str(raw.bench).slice(0, 120), sign, shot };
};

/** The reports about benches: per worksheet the newest state of every token; what was taken back is named, not shown. */
export function offersOf(reports: readonly Report[]): { readonly offers: ReadonlyMap<string, readonly OfferedBench[]>; readonly withdrawn: ReadonlySet<string> } {
  const last = new Map<string, { readonly at: string; readonly scope: string; readonly offer: OfferedBench | null }>();
  for (const r of reports) {
    if (r.kind !== 'bench' || !isObject(r.body)) continue;
    const token = str(r.body.token);
    const offer = r.body.withdrawn === true ? null : readOffered(r.body);
    if (token === '' || (offer === null && r.body.withdrawn !== true)) continue;
    const had = last.get(token);
    if (had === undefined || had.at <= r.createdAt) last.set(token, { at: r.createdAt, scope: str(r.body.worksheet), offer });
  }
  const offers = new Map<string, OfferedBench[]>();
  const withdrawn = new Set<string>();
  for (const [token, x] of last) {
    if (x.offer === null) withdrawn.add(token);
    else offers.set(x.scope, [...(offers.get(x.scope) ?? []), x.offer]);
  }
  return { offers, withdrawn };
}

export interface ShownDoc { readonly id: string; readonly worksheet: string; readonly shown: readonly OfferedBench[] }

export function shownDocs(lib: Pick<CogitaLibrary, 'docs'>): ShownDoc[] {
  return lib.docs(SHOWN_DOC).map((d) => ({
    id: d.id, worksheet: str(d.data.worksheet),
    shown: (Array.isArray(d.data.shown) ? d.data.shown : []).slice(0, SHOWN_MAX).map(readOffered).filter((x): x is OfferedBench => x !== null)
  }));
}

/** What the debrief of a worksheet shows for this bench — never one's own. */
export function othersOn(lib: Pick<CogitaLibrary, 'docs'>, worksheet: string, sign: string, own: string | null): OfferedBench[] {
  return shownDocs(lib).filter((d) => d.worksheet === worksheet).flatMap((d) => d.shown).filter((x) => x.sign === sign && x.token !== own).slice(0, SHOWN_MAX);
}

/** The document as it is kept: the chosen ones, as many as fit. */
export function shownData(worksheet: string, chosen: readonly OfferedBench[]): Record<string, unknown> {
  let room = SHOWN_CHARS;
  const shown = chosen.slice(0, SHOWN_MAX).filter((x) => { room -= JSON.stringify(x).length; return room >= 0; });
  return { worksheet, shown: shown.map((x) => ({ token: x.token, bench: x.bench, sign: x.sign, shot: x.shot })) };
}

/* -- the learner's own yes: a small place of its own beside the bench -------------------------------------------------------- */

const placeOf = (worksheet: string): string => `${BENCH_PREFIX}${worksheet}|~shown`;

/** What the learner let be shown of this worksheet (`of`: a short key of that state) — `null`: nothing. */
export function ownOffer(positions: ReadonlyMap<string, FlowPosition>, worksheet: string): { readonly token: string; readonly of: string } | null {
  const shot = positions.get(placeOf(worksheet))?.bench?.shot;
  if (!isObject(shot) || str(shot.token) === '') return null;
  return { token: str(shot.token), of: str(shot.of) };
}

export function offerPosition(positions: ReadonlyMap<string, FlowPosition>, worksheet: string, offer: { readonly token: string; readonly of: string } | null): FlowPosition {
  const flow = placeOf(worksheet);
  return { flow, step: 'bench', visited: [], at: Math.max(Date.now(), (positions.get(flow)?.at ?? 0) + 1), bench: { sign: '~shown', shot: offer } };
}
