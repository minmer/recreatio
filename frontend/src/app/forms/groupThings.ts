/**
 * §9 Gruppenfenster, Dinge — DIE FORMULARE DIESER GRUPPE: jedes Formular im Bereich, das der Betrachter in seiner
 * Liste hat, mit dem Weg dorthin. Ein Name, der sich nicht öffnet, bleibt der Ersatz, den die Liste auch zeigt.
 *
 * 2026-12-29 — whoever writes here goes to the office of a form; whoever only reads goes to the page where it is filled in, and a form
 * without such a page is not theirs to see. Links and seats have no list of forms: what they must fill in comes from `steps/groupThings.ts`.
 */

import { loadImportKeys } from '../areas/profile';
import { t } from '../core/i18n';
import { ASK_KEY } from '../groupspace/askKey';
import { loadModules } from '../modules/module';
import { registerGroupThings, THING_ORDER, type ThingLine } from '../people/things';
import { formNewsPath, formPath, pagePath } from '../routes';

registerGroupThings({
  id: 'forms',
  order: THING_ORDER.forms,
  load: async (areaId, { caller }) => {
    if (caller.kind !== 'account') return [];
    const office = caller.level !== 'read';
    /* Whoever does not lead comes for the entries, not to change the questions. */
    const way = caller.level === 'admin' ? formPath : formNewsPath;
    const { modules } = await loadModules();
    const here = modules.filter((m) => m.kind === 'form' && m.areaId !== null && m.areaId.toLowerCase() === areaId.toLowerCase()
      && (office || (!m.closed && m.audience === 'public' && m.pages.length > 0)));
    if (here.length === 0) return [];
    /* The little form for asking to be let in (`groupspace/ask.ts`) is a tool of the entrance, not a form of the group. */
    const asking = office ? (await loadImportKeys(areaId).catch(() => ({ keys: [] }))).keys.find((k) => k.kind === 'form' && k.key === ASK_KEY)?.refId?.toLowerCase() : undefined;
    return here
      .filter((m) => m.moduleId.toLowerCase() !== asking)
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((m): ThingLine => ({
        key: `form:${m.moduleId}`, kind: 'form', icon: 'form', label: m.name, href: office ? way(m.moduleId) : pagePath(m.pages[0]!),
        note: m.closed ? t('people.things.formClosed') : t('people.things.form')
      }));
  }
});
