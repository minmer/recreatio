/**
 * 2026-12-26 — for `ownTogether.tsx`: a pupil without an account, as `FollowScreen.tsx` and `OwnRun.tsx` see one — the seat, the keys the seat
 * holds, the base as the pupil may read it. The learner is the real one, kept in this browser under the number of the seat.
 */
import { useEffect } from 'react';
import { useLearner as real } from '../../src/app/cogita/holders';

const here = () => (window as unknown as Record<string, any>).__seat;

/* `pages/pagePerson` */
export const usePerson = () => ({ options: [here().who], chosen: here().who, choose: () => undefined, loading: false });
/* `cogita/pageBase` */
const NONE = { lib: null, ctx: null };
export const usePageBase = (libraryId: string) => (libraryId === '' ? NONE : here().base);
/* `cogita/holders` */
export const seatPassOf = async (seat: { token: string; seatId: string; seatKey: Uint8Array }) => ({ token: seat.token, seatId: seat.seatId, seatKey: seat.seatKey });
export const seatAreaKeys = async () => new Map([[1, here().areaKey as Uint8Array]]);
export const holderOfSeat = async (seat: { seatId: string }) => ({ kind: 'local', id: seat.seatId });
export const holderOfKeptSeat = async () => null;
export const holderOfMe = () => null;
export const useLearner: typeof real = (...a) => {
  const made = real(...a);
  useEffect(() => { (window as unknown as Record<string, unknown>).__learner = made.learner; });
  return made;
};
