/** Apart, so that a check can put its own bundle in its place. */
export const planWorker = (): Worker => new Worker(new URL('./plan.worker.ts', import.meta.url), { type: 'module' });
