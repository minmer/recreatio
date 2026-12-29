/** 2026-12-29 — THE PAGES OF A GROUP: the home of a unit of a community (0137), and the page its profile names (0133). */

import { loadPublicProfile } from '../areas/profile';
import { t } from '../core/i18n';
import { groupDocOf } from '../groupspace/caller';
import { isNo } from '../orbis/store/faults';
import { registerGroupThings, THING_ORDER, type ThingLine } from '../people/things';
import { pagePath } from '../routes';

registerGroupThings({
  id: 'pages',
  order: THING_ORDER.pages,
  load: async (areaId, { caller }) => {
    const [doc, profile] = await Promise.all([
      groupDocOf(caller),
      loadPublicProfile(areaId).catch((e: unknown) => { if (isNo(e)) return null; throw e; })
    ]);
    const paths = new Set([doc.view?.home, profile?.main?.path, profile?.after?.path].filter((p): p is string => typeof p === 'string' && p !== ''));
    return [...paths].map((path): ThingLine => ({ key: `page:${path}`, kind: 'page', icon: 'file', label: t('people.things.page'), href: pagePath(path), note: path }));
  }
});
