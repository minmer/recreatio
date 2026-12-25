/**
 * 2026-12-25 — WHERE THE RECORDER'S WORKLET AND WORKER COME FROM: Vite bundles the capture worklet as a worker chunk of its own
 * (`?worker&url`, an ES module — what `audioWorklet.addModule` loads) and the writer worker by the repository's pattern
 * (`new Worker(new URL(…), { type: 'module' })`). Kept apart so a test page can put its own bundles in their place.
 */

import captureWorkletUrl from './capture.worklet.ts?worker&url';

export const captureWorklet = (): string => captureWorkletUrl;

export const makeWriter = (): Worker => new Worker(new URL('./writer.worker.ts', import.meta.url), { type: 'module' });
