/** PROPOSALS — the words of one, the same on the page and in the file. */
import { appLang, localeOf, t } from '../../core/i18n';
import type { Kind, Proposal, Way } from './model';

export const formatDay = (iso: string): string => (Number.isNaN(Date.parse(iso)) ? '' : new Date(iso).toLocaleDateString(localeOf(appLang()), { day: 'numeric', month: 'short', year: 'numeric' }));

const of = (p: Proposal) => ({ count: p.count, about: p.about, won: p.won ?? 0, said: p.members[0]?.place ?? '' });
export const titleOf = (p: Proposal): string => t(`proposals.kind.${p.kind}.title`, of(p));
const OPEN: ReadonlySet<Kind> = new Set(['piece', 'whole', 'file', 'long', 'log', 'names', 'points']), USED: ReadonlySet<Kind> = new Set(['testWord', 'keys', 'empty']);
/** The kinds that say more than their title. */
const SAYS: ReadonlySet<Kind> = new Set(['sameWords', 'samePsalm', 'samePlace', 'similar', 'sameBook', 'log', 'names', 'points', 'psalmShift', 'psalmLook', 'sermonChanged', 'sermonAlone', 'noYears', 'noPages', 'noLanguage', 'noCopy', 'songs', 'songbooks', 'sermonDays', 'breviary', 'ids', 'answers']);
export const saysOf = (p: Proposal): string => [
  ...(OPEN.has(p.kind) && p.reach !== undefined ? [t(`proposals.reach.${p.reach}`)] : []), ...(SAYS.has(p.kind) ? [t(`proposals.kind.${p.kind}.says`, of(p))] : []), ...(USED.has(p.kind) ? [p.count === 0 ? t('proposals.unused') : t('proposals.used', { count: p.count })] : [])
].join(' ');

export interface WayWords { readonly name: string; readonly does: string; readonly costs: string; readonly risks: string; readonly back: string }
export const PARTS = ['does', 'costs', 'risks', 'back'] as const;
export const wayWords = (way: Way, p: Proposal): WayWords => ({
  name: t(`proposals.way.${way}.name`), does: t(`proposals.way.${way}.does`), costs: t(`proposals.way.${way}.costs`, { count: p.count }), risks: t(`proposals.way.${way}.risks`), back: t(`proposals.way.${way}.back`)
});
