/**
 * 2026-12-25 — AN ERROR OF THE RECORDING ENGINE: it carries an i18n key (`cantoriumEngine.errors.*` or `cantoriumEngine.caps.*`)
 * and its values instead of words; the UI shows `t(error.key, error.values)`. `detail` keeps the browser's own error for the log.
 */

export class EngineError extends Error {
  constructor(readonly key: string, readonly values: Readonly<Record<string, number | string>> = {}, readonly detail?: unknown) {
    super(key);
    this.name = 'EngineError';
  }
}
