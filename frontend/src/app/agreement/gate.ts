/**
 * AGREEING BEFORE WRITING (documentation/recreatio/LEGAL-TEXTS.md, section F). Every changing request passes here (`core/session.ts`,
 * `carryWriting`). For the first one that counts as writing (`writing.ts`) the person sees the text once; the request waits meanwhile and
 * then goes on, so nothing has to be typed again.
 *
 * <code>
 *   who agrees     the service says who is asking: the account, else the place of the address, else the links of this browser; nobody: no question
 *   agreed         kept by the service (0170); for a link, which many may use, this browser remembers who sits here
 *   not now        the request fails with a sentence; what was written stays where the view keeps it. Asked again only after a new press,
 *                  so a page that saves by itself does not open the dialog over and over
 *   no network     whoever agreed has agreed: this browser remembers it, the request goes on, the service hears of it at the next writing
 *   any doubt      (an older service, before the migration, no answer within four seconds) nobody is asked and the request goes on
 * </code>
 */
import { appLang, t } from '../core/i18n';
import { forgetOnLeaving } from '../core/leaving';
import { call, whoNow, WorkspaceError } from '../core/session';
import { lastSigns } from './start';
import type { TermsVersion } from './terms';
import { isWriting } from './writing';

/** What `GET …/agreement` answers (`backend/Api/Identity/Agreement.cs`). */
export interface Standing {
  readonly ready: boolean;
  readonly holder?: 'account' | 'seat' | 'link' | null;
  readonly ids?: readonly string[];
  readonly agreed?: readonly { readonly version: number; readonly lang: string; readonly at: string }[];
}

/* -- What this browser remembers ---------------------------------------------------------------------------------- */

const SLOT = 'recreatio.agreed';
interface Mark { readonly version: number; readonly lang: string; readonly told: boolean }

function marks(): Record<string, Mark> {
  try {
    const read: unknown = JSON.parse(localStorage.getItem(SLOT) ?? '{}');
    return typeof read === 'object' && read !== null ? read as Record<string, Mark> : {};
  } catch { return {}; }
}
function mark(ids: readonly string[], one: Mark): void {
  const all = marks();
  for (const id of ids) all[id] = one;
  try { localStorage.setItem(SLOT, JSON.stringify(all)); } catch { /* asked again the next time */ }
}

/* -- Who is asking -------------------------------------------------------------------------------------------------- */

/** So long a writing waits for the service to say who agreed. Then it goes on; a later one uses the answer if it has come by then. */
const PATIENCE_MS = 4000;

const inTime = <T>(one: Promise<T>): Promise<T | null> => new Promise((done, fail) => {
  const clock = setTimeout(() => done(null), PATIENCE_MS);
  one.then((v) => { clearTimeout(clock); done(v); }, (e) => { clearTimeout(clock); fail(e); });
});

const standings = new Map<string, Promise<Standing | null>>();
/** The question has hung too long already: the next writing does not wait for it again. */
const slow = new Set<Promise<Standing | null>>();
const agreedIn = new Map<string, number>();
forgetOnLeaving(() => { standings.clear(); agreedIn.clear(); });

/** `/seat/<token>` for a place, else the account or the links. */
const baseOf = (path: string): string => /^\/seat\/[^/?]+/.exec(path)?.[0] ?? '';

/** The same person within this page: another account in the same tab is asked anew. */
const keyOf = (base: string): string => `${whoNow()?.accountId ?? ''} ${base}`;

/** `fresh`: what was read earlier in this tab is not enough. */
async function standing(base: string, fresh = false): Promise<Standing | null> {
  const key = keyOf(base);
  let found = fresh ? undefined : standings.get(key);
  if (found !== undefined && slow.has(found)) return null;
  if (found === undefined) {
    const asked = call<Standing>(`${base}/agreement`).catch(() => { if (standings.get(key) === asked) standings.delete(key); return null; }).finally(() => { slow.delete(asked); });
    standings.set(key, found = asked);
  }
  const said = await inTime(found);
  if (said === null && standings.get(key) === found) slow.add(found);
  return said;
}

const tell = (base: string, version: number, lang: string): Promise<Standing> =>
  call<Standing>(`${base}/agreement`, { method: 'POST', body: JSON.stringify({ version, lang }) });

/* -- The question --------------------------------------------------------------------------------------------------- */

let open: Promise<boolean | null> | null = null;
let declined = 0;

/** `true` agreed, `false` not now, `null` it could not be shown. */
const show = (again: boolean): Promise<boolean | null> => {
  open ??= import('./AgreeDialog').then((d) => d.askToAgree(again), () => null).finally(() => { open = null; });
  return open;
};

const notNow = (): WorkspaceError => new WorkspaceError(t('legal.agree.declined'), 'terms');

/** `undefined`: no question, the request goes at once. Otherwise it waits, and fails if the person says "not now". */
export function beforeWriting(method: string, path: string, version: TermsVersion): Promise<void> | undefined {
  if (!isWriting(method, path)) return undefined;
  const base = baseOf(path);
  if ((agreedIn.get(keyOf(base)) ?? 0) >= version.version) return undefined;
  return ask(base, version);
}

async function ask(base: string, version: TermsVersion): Promise<void> {
  const key = keyOf(base);
  const before = standings.get(key);
  let has = await standing(base);
  /* Not agreed, as far as this tab read some time ago: another tab may have asked in the meantime. */
  if (before !== undefined && has !== null && has.holder !== 'link' && open === null && !(has.agreed ?? []).some((a) => a.version >= version.version)) has = await standing(base, true);
  const ids = has?.ids ?? [];
  if (has === null || !has.ready || !has.holder || ids.length === 0) return;

  const known = Math.max(0, ...(has.agreed ?? []).map((a) => a.version));
  /* A link: one of those this browser holds is enough, it is the same person who sits here. */
  const here = ids.map((id) => marks()[id]).filter((m) => m !== undefined && m.version >= version.version);
  if (known >= version.version || here.length > 0) {
    agreedIn.set(key, version.version);
    const untold = known >= version.version ? undefined : here.find((m) => !m!.told);
    /* Agreed without a network the last time: now the service hears of it. */
    if (untold !== undefined) void tell(base, untold.version, untold.lang).then(() => mark(ids, { ...untold, told: true }), () => undefined);
    return;
  }

  const signs = lastSigns();
  if (open === null && declined !== 0 && signs.pressed <= declined) throw notNow();
  /* Whoever agreed to an earlier version is told that the terms are new; whoever comes later reads them for the first time. */
  const yes = await show(known > 0 || ids.some((id) => marks()[id] !== undefined));
  if (yes === null) return;
  if (!yes) { declined = Date.now(); throw notNow(); }

  agreedIn.set(key, version.version);
  const lang = appLang();
  const told = await inTime(tell(base, version.version, lang)).then((said) => said !== null, () => false);
  /* An account and a place the service remembers; a link only this browser can. */
  if (!told || has.holder === 'link') mark(ids, { version: version.version, lang, told });
  standings.delete(key);
}
