/**
 * 2026-12-25 — ANY ERROR OF THE CANTORIUM IN WORDS (documentation/CANTORIUM.md "Where it lives"): the screens of the part never show
 * an error's own text — they show this. `errorWords(e, t)`:
 *
 *   StudioError (store/docs.ts)        `cantoriumStore.errors.<code>` with its values (sizes in MB)
 *   EngineError (engine/engineError)   its own key (`cantoriumEngine.errors.*`, `cantoriumEngine.caps.*`) with its values
 *   Error('score.<code>') (music/score) `cantoriumStore.scoreErrors.<code>` (a file that is no MusicXML, a broken .mxl …)
 *   a refusal of the service           a new studio refused with 400: an older service without migration 0160
 *                                      (`cantorium.errors.oldService`); any other `WorkspaceError` says its own message (the
 *                                      shared frame already words those)
 *   a DOMException of the browser       aborted, quota, not allowed — `cantorium.errors.<name>`
 *   anything else                       `cantorium.errors.generic`
 *
 * `importWarningWords(w, t)` words a warning of a session import (`store/studioJson.ts` `ImportWarning`). The edit and mix screens
 * import both. `t` is the screen's `useT()` (outside a component the app's language).
 */

import { fmtNumber, t as appT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { EngineError } from '../engine/engineError';
import { StudioError, type StudioErrorCode } from '../store/docs';
import type { ImportWarning } from '../store/studioJson';

type Words = (key: string, params?: Readonly<Record<string, string | number>>) => string;

/** Every code of the studio's store — each has its words (the check reads this list). */
export const STUDIO_ERROR_CODES = Object.keys({
  noStudio: 1, notFound: 1, wrongKind: 1, notInSession: 1, noAudio: 1, channelsDiffer: 1, audioUnopenable: 1, audioMismatch: 1,
  tooBig: 1, notSession: 1, newerFormat: 1, brokenFile: 1, noJson: 1, recoveredNoTrack: 1, trackOfOtherSession: 1, noGzip: 1,
  noConsent: 1, notFinished: 1, publishedElsewhere: 1, voiceInside: 1, voiceOld: 1, scoreGone: 1, scoreAway: 1
} satisfies Record<StudioErrorCode, 1>) as StudioErrorCode[];

/** The codes `music/score/*` throws as `Error.message` (`score.<code>`). */
export const SCORE_ERROR_CODES = ['badXml', 'notMusicXml', 'notZip', 'zip64', 'zipMethod', 'zipBroken', 'mxlNoRoot', 'inflate', 'timewise'] as const;

const SCORE_CODES: ReadonlySet<string> = new Set(SCORE_ERROR_CODES);
const BROWSER_NAMES: ReadonlySet<string> = new Set(['AbortError', 'QuotaExceededError', 'NotAllowedError', 'NotFoundError', 'NotReadableError', 'SecurityError']);

/** The HTTP status of a refusal of the service, if the error carries one. */
function serviceStatus(e: unknown): number | null {
  const status = (e as { status?: unknown } | null)?.status;
  return e instanceof WorkspaceError && typeof status === 'number' ? status : null;
}

const mb = (bytes: unknown): string => (typeof bytes === 'number' ? (bytes / 1048576).toFixed(1) : '?');

function studioWords(e: StudioError, t: Words): string {
  const v = e.values;
  const values: Record<string, string | number> = { ...v };
  if (e.code === 'tooBig') { values.mb = mb(v.bytes); values.max = mb(v.max); }
  return t(`cantoriumStore.errors.${e.code}`, values);
}

/**
 * A text the engine gives as a key and raw values (gain advice, latency, room tone, bleed, an engine error) in words: numbers as the
 * language writes them (decimal comma, a real minus); `count` stays a number for the plural.
 */
export function valueWords(t: Words, key: string, values?: Readonly<Record<string, string | number>>): string {
  if (values === undefined) return t(key);
  const params: Record<string, string | number> = {};
  for (const [k, v] of Object.entries(values)) {
    params[k] = typeof v === 'number' && k !== 'count' && Number.isFinite(v) ? fmtNumber(v, { maximumFractionDigits: 2 }).replace('-', '−') : v;
  }
  return t(key, params);
}

/** An error as words a person can read (see the header). `creating`: the error came from making a new studio. */
export function errorWords(e: unknown, t: Words = appT, creating = false): string {
  if (e instanceof StudioError) return studioWords(e, t);
  if (e instanceof EngineError) return valueWords(t, e.key, e.values);
  if (e instanceof WorkspaceError) {
    if (creating && serviceStatus(e) === 400) return t('cantorium.errors.oldService');
    return e.message !== '' ? e.message : t('cantorium.errors.generic');
  }
  if (e instanceof Error) {
    const m = /^score\.([A-Za-z0-9]+)$/.exec(e.message);
    if (m !== null && SCORE_CODES.has(m[1]!)) return t(`cantoriumStore.scoreErrors.${m[1]!}`);
    if (BROWSER_NAMES.has(e.name)) return t(`cantorium.errors.${e.name}`);
  }
  return t('cantorium.errors.generic');
}

/** A warning of a session import, in words. */
export function importWarningWords(w: ImportWarning, t: Words = appT): string {
  return 'take' in w ? t(`cantoriumStore.importWarnings.${w.code}`, { take: w.take }) : t(`cantoriumStore.importWarnings.${w.code}`);
}
