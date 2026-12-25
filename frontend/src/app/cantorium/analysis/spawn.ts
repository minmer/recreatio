/**
 * 2026-12-25 — STARTING THE CANTORIUM'S WORKERS (browser only): Vite builds each worker file into its own module chunk from these
 * `new URL(…, import.meta.url)` lines. The browser drives answer this module with their own bundles.
 */

export const analysisWorker = (): Worker => new Worker(new URL('./analysis.worker.ts', import.meta.url), { type: 'module' });
export const renderWorker = (): Worker => new Worker(new URL('./render.worker.ts', import.meta.url), { type: 'module' });
