/**
 * 2026-12-25 — REMOVING THE HEADPHONE BLEED, IN A WORKER (documentation/CANTORIUM.md "Recording engine", order §1.6): the adaptive
 * filter of `dsp/latency.ts` `removeBleed` takes what the headphones played out of a take (seconds of work for a long take, so off
 * the page). One job per message: `{ take, played, sr }` in, the cleaned take out (transferred).
 */

import { removeBleed } from '../../dsp/latency';

const scope = self as unknown as DedicatedWorkerGlobalScope;

scope.onmessage = (e: MessageEvent<{ readonly take: Float32Array; readonly played: Float32Array; readonly sr: number }>) => {
  try {
    const out = removeBleed(e.data.take, e.data.played, e.data.sr);
    scope.postMessage({ ok: true, out }, [out.buffer]);
  } catch (err) {
    scope.postMessage({ ok: false, error: String(err) });
  }
};
