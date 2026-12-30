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
 *   any doubt      (an older service, before the migration, no answer) nobody is asked and the request goes on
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

const standings = new Map<string, Promise<Standing | null>>();
const agreedIn = new Map<string, number>();
forgetOnLeaving(() => { standings.clear(); agreedIn.clear(); });

/** `/seat/<token>` for a place, else the account or the links. */
const baseOf = (path: string): string => /^\/seat\/[^/?]+/.exec(path)?.[0] ?? '';

/** The same person within this page: another account in the same tab is asked anew. */
const keyOf = (base: string): string => `${whoNow()?.accountId ?? ''} ${base}`;

function standing(base: string): Promise<Standing | null> {
  const key = keyOf(base);
  let found = standings.get(key);
  if (found === undefined) {
    found = call<Standing>(`${base}/agreement`).catch(() => { standings.delete(key); return null; });
    standings.set(key, found);
  }
  return found;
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
  const has = await standing(base);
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
  if (open === null && declined !== 0 && signs.pressed <= declined && !(signs.entered > declined && Date.now() - signs.entered < 1000)) throw notNow();
  /* Whoever agreed to an earlier version is told that the terms are new; whoever comes later reads them for the first time. */
  const yes = await show(known > 0 || ids.some((id) => marks()[id] !== undefined));
  if (yes === null) return;
  if (!yes) { declined = Date.now(); throw notNow(); }

  agreedIn.set(key, version.version);
  const lang = appLang();
  const told = await tell(base, version.version, lang).then(() => true, () => false);
  /* An account and a place the service remembers; a link only this browser can. */
  if (!told || has.holder === 'link') mark(ids, { version: version.version, lang, told });
  standings.delete(key);
}
