/**
 * 2026-12-06 — was das Löschen eines Bereichs sagt, in Worten: was im Weg steht und was mitgeht. Für den Bereich selbst
 * (`AreaDelete.tsx`) und für die Karte einer Klasse (`cogita/classes`). Die Gründe kommen als Codes vom Dienst
 * (AreaDeletion.cs); hier werden sie Sätze.
 */

import type { T } from '../core/i18n';

/** `useT()` in einer Ansicht, `t` ausserhalb — beide passen. */
type Say = (key: string, params?: Parameters<T>[1]) => string;
import type { AreaDeletionBlocker, AreaDeletionPlan } from './area';

/** Was mitgeht — in dieser Reihenfolge, nur was es gibt. `otherModules`: Bausteine ausser Formularen. */
const GOES = [
  'subAreas', 'instances', 'members', 'seats', 'forms', 'submissions', 'otherModules', 'chats', 'messages', 'attachments', 'calendars', 'items', 'tasks',
  'libraries', 'knowledgeBases', 'scriptoria', 'studios', 'orbis', 'notes', 'entries', 'files', 'answers', 'sessions', 'roles', 'links', 'placedElsewhere'
] as const;

/** Die Zahl eines Punkts (`otherModules` gerechnet). */
const countOf = (plan: AreaDeletionPlan, key: (typeof GOES)[number]): number =>
  key === 'otherModules' ? Math.max(0, (plan.counts.modules ?? 0) - (plan.counts.forms ?? 0)) : plan.counts[key] ?? 0;

/** Eine Zeile je Ding, das mitgeht (mit seiner Zahl). */
export const goneLines = (t: Say, plan: AreaDeletionPlan): string[] =>
  GOES.filter((key) => countOf(plan, key) > 0).map((key) => t(key === 'orbis' ? 'orbisStore.goes' : `areasDelete.count.${key}`, { count: countOf(plan, key) }));

const names = (list: unknown): string =>
  Array.isArray(list) ? list.map((x) => (typeof x === 'string' ? x : typeof x === 'object' && x !== null && 'name' in x ? String((x as { name: unknown }).name) : '')).filter((x) => x !== '').join(', ') : '';

/** Ein Grund, in einem Satz. */
export function blockerText(t: Say, blocker: AreaDeletionBlocker): string {
  const d = (blocker.detail ?? {}) as Record<string, unknown>;
  switch (blocker.code) {
    case 'personal': return t('areasDelete.blocker.personal');
    case 'conversation': return t('areasDelete.blocker.conversation');
    case 'virtualArea': return t('areasDelete.blocker.virtualArea');
    case 'instance': return t('areasDelete.blocker.instance');
    case 'part': return t('areasDelete.blocker.part');
    case 'children': return t('areasDelete.blocker.children', { areas: names(blocker.detail) });
    /* 2026-12-23 — mit Unterbereichen: je Unterbereich, wer ausser mir hineinkommt; und welche nie mitgehen. */
    case 'othersInside': {
      const list = Array.isArray(blocker.detail) ? blocker.detail as { name: string; accounts: number; links: number; seats: number }[] : [];
      const who = (one: (typeof list)[number]) => [
        one.accounts > 0 ? t('areasDelete.others.accounts', { count: one.accounts }) : null,
        one.links > 0 ? t('areasDelete.others.links', { count: one.links }) : null,
        one.seats > 0 ? t('areasDelete.others.seats', { count: one.seats }) : null
      ].filter((x): x is string => x !== null).join(', ');
      return t('areasDelete.blocker.othersInside', { areas: list.map((one) => t('areasDelete.others.area', { name: one.name, who: who(one) })).join('; ') });
    }
    /* 2026-12-24 — nur Links führen hinein: je Unterbereich wie viele, und was aus ihnen wird (geht mit `letGoLinks`). */
    case 'linksInside': {
      const list = Array.isArray(d.areas) ? d.areas as { name: string; links: number }[] : [];
      const ending = Number(d.ending ?? 0);
      const staying = Number(d.staying ?? 0);
      /* Wohin die bleibenden weiter führen: Bereiche ausserhalb, Adressen, die eine ihrer Rollen führt — die ersten zwölf. */
      const onward = (d.onward ?? {}) as { areas?: unknown; pages?: unknown };
      const strings = (x: unknown): string[] => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
      const where = [
        ...strings(onward.areas).map((name) => t('areasDelete.links.onwardArea', { name })),
        ...strings(onward.pages).map((path) => t('areasDelete.links.onwardPage', { path }))
      ];
      const shown = where.length > 12 ? [...where.slice(0, 12), t('areasDelete.links.onwardMore', { count: where.length - 12 })] : where;
      return [
        t('areasDelete.blocker.linksInside', {
          areas: list.map((one) => t('areasDelete.others.area', { name: one.name, who: t('areasDelete.others.links', { count: one.links }) })).join('; ')
        }),
        ending > 0 ? t('areasDelete.links.ending', { count: ending }) : null,
        staying > 0 ? t('areasDelete.links.staying', { count: staying }) : null,
        staying > 0 && shown.length > 0 ? t('areasDelete.links.onward', { list: shown.join(', ') }) : null
      ].filter((x): x is string => x !== null).join(' ');
    }
    case 'childKept': return t('areasDelete.blocker.childKept', { areas: names(blocker.detail) });
    case 'controller': {
      const list = Array.isArray(blocker.detail) ? blocker.detail as { name: string; areas: string[] }[] : [];
      return list.map((c) => t('areasDelete.blocker.controller', { name: c.name, areas: names(c.areas) })).join(' ');
    }
    case 'pages': return t('areasDelete.blocker.pages', { pages: Array.isArray(blocker.detail) ? (blocker.detail as string[]).map((p) => `/${p}`).join(', ') : '' });
    case 'foreignForms': {
      const areas = Array.isArray(blocker.detail) ? [...new Set((blocker.detail as { area: string }[]).map((f) => f.area))] : [];
      return t('areasDelete.blocker.foreignForms', { areas: names(areas) });
    }
    case 'seatEntries': return t('areasDelete.blocker.seatEntries', { count: Number(d.count ?? 0) });
    case 'uses': {
      const parts = [
        names(d.areas) !== '' ? t('areasDelete.uses.areas', { areas: names(d.areas) }) : null,
        Number(d.answers ?? 0) > 0 ? t('areasDelete.uses.answers', { count: Number(d.answers) }) : null,
        Number(d.sessions ?? 0) > 0 ? t('areasDelete.uses.sessions', { count: Number(d.sessions) }) : null,
        Number(d.references ?? 0) > 0 ? t('areasDelete.uses.references', { count: Number(d.references) }) : null
      ].filter((x): x is string => x !== null);
      return t('areasDelete.blocker.uses', { what: parts.join('; ') });
    }
    default: return t('areasDelete.blocker.other', { code: blocker.code });
  }
}

/** Die harten Gründe (die eine Zustimmung nicht aufhebt), je einer ein Satz. */
export const blockerLines = (t: Say, plan: AreaDeletionPlan): string[] =>
  plan.blockers.filter((b) => !b.overridable).map((b) => blockerText(t, b));
