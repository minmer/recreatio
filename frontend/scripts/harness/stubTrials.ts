/** Harness: the switches of `core/trials.ts` without an account: everything is on, `?off=1` off. */
const on = (): boolean => new URLSearchParams(location.search).get('off') !== '1';
export const TRIALS = [] as const;
export const trialOn = on;
export const useTrial = on;
export const setTrial = (): boolean => false;
