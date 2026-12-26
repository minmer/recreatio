/**
 * THE CHOSEN LANGUAGES BELONG TO THE ACCOUNT (2026-12-26, documentation/LOCALIZATION.md, "Choosing the language").
 *
 * They were kept in one browser only: another browser, the app on the phone or a cleared storage began again without them.
 * Now the account remembers them too (sealed, `core/prefs.ts`), one value per part — `lang.calendar` = "de@<time>", an empty
 * language means "like the app" — and the newest choice wins, so a choice made without a connection is not lost either.
 *
 * The language of the whole app stays a choice of the device: the account only fills it in where nobody has chosen yet.
 */

import { isLang, langMarks, onLangChosen, SECTIONS, takeLangMarks, type LangMark, type LangMarks, type LangPart } from './i18n';
import { onRemembered, serviceSaid, setValue, valuesUnder } from './prefs';

const PREFIX = 'lang.';
const PARTS: readonly LangPart[] = ['app', ...SECTIONS];

export const markText = (m: LangMark): string => `${m.lang ?? ''}@${m.at}`;

/** What the account holds; anything unreadable counts as absent. */
export function readMarks(values: Readonly<Record<string, string>>): LangMarks {
  const out: LangMarks = {};
  for (const part of PARTS) {
    const m = /^(\w*)@(\d+)$/.exec(values[part] ?? '');
    if (m !== null && (m[1] === '' || isLang(m[1]))) out[part] = { lang: m[1] === '' ? null : m[1] as LangMark['lang'], at: Number(m[2]) };
  }
  return out;
}

/** What this device takes from the account, and what the account does not know yet. */
export function compareMarks(here: LangMarks, account: LangMarks): { readonly take: LangMarks; readonly give: LangMarks } {
  const take: LangMarks = {};
  const give: LangMarks = {};
  for (const part of PARTS) {
    const mine = here[part];
    const theirs = account[part];
    if (theirs !== undefined && (mine === undefined || (part !== 'app' && mine.at < theirs.at))) take[part] = theirs;
    /* A choice from before this rule has no time (0): the account learns it, unless it knows a newer one. */
    else if (mine !== undefined && (theirs === undefined || mine.at > theirs.at)) give[part] = { lang: mine.lang, at: Math.max(1, mine.at) };
  }
  return { take, give };
}

/** From sign-in to sign-out: keep both sides the same. Returns the end. */
export function startLangSync(): () => void {
  let alive = true;
  let known = false;
  const look = (): void => {
    if (!alive) return;
    const { take, give } = compareMarks(langMarks(), readMarks(valuesUnder(PREFIX)));
    if (Object.keys(take).length > 0) void takeLangMarks(take);
    /* Only when the service has answered: the copy on this device may be older than what another one chose. */
    if (known) for (const [part, mark] of Object.entries(give)) setValue(PREFIX + part, markText(mark));
  };
  /* Asked again whenever something was read: a tab that opened locked learns it after the password. */
  const ask = (): void => { if (!known) void serviceSaid().then((said) => { if (said && !known) { known = true; look(); } }, () => undefined); };
  const offs = [onRemembered(() => { look(); ask(); }), onLangChosen(look)];
  look();
  ask();
  return () => { alive = false; for (const off of offs) off(); };
}
