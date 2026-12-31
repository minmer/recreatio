/**
 * WHERE THE LEGAL PAGES LIE: static pages beside the app (`public/prywatnosc/` …), only on recreatio.pl. On a page's own domain the full
 * address stands (as `reports/PageFooter.tsx` does it). They are in Polish and English; whoever does not read Polish lands at the English half.
 */
import type { Lang } from '../core/i18n';
import { foreignHost, PRIMARY_HOST } from '../routes';

export const LEGAL = ['privacy', 'terms', 'children', 'deletion'] as const;
export type LegalPage = (typeof LEGAL)[number];

export const LEGAL_PATH: Readonly<Record<LegalPage, string>> = { privacy: '/prywatnosc/', terms: '/regulamin/', children: '/ochrona-dzieci/', deletion: '/usun-konto/' };

export const legalHref = (page: LegalPage, lang: Lang): string =>
  `${foreignHost() === null ? '' : `https://${PRIMARY_HOST}`}${LEGAL_PATH[page]}${lang === 'pl' ? '' : '#english'}`;
