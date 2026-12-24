/**
 * §9 Gruppenfenster, Dinge — DIE FORMULARE DIESER GRUPPE: jedes Formular im Bereich, das der Betrachter in seiner
 * Liste hat, mit dem Weg dorthin. Ein Name, der sich nicht öffnet, bleibt der Ersatz, den die Liste auch zeigt.
 */

import { t } from '../core/i18n';
import { loadModules } from '../modules/module';
import { registerGroupThings, THING_ORDER } from '../people/things';
import { formPath } from '../routes';

registerGroupThings({
  id: 'forms',
  order: THING_ORDER.forms,
  load: async (areaId) => {
    const { modules } = await loadModules();
    return modules
      .filter((m) => m.kind === 'form' && m.areaId !== null && m.areaId.toLowerCase() === areaId.toLowerCase())
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((m) => ({ key: `form:${m.moduleId}`, icon: 'form' as const, label: m.name, href: formPath(m.moduleId), note: t('people.things.form') }));
  }
});
