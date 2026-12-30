/**
 * §15.3 (PEOPLE-AND-GROUPS.md, Phase 1, Teil 1) — „Katecheza · Anna Nowak · 12.12, 18:40" neben einer Seite, einem
 * Baustein, einem Menü, und dahinter die früheren Änderungen.
 *
 * Nur für den, der das Ding ändern darf: der Dienst gibt den Verlauf sonst nicht heraus, und dann steht hier nichts.
 * Besucher einer öffentlichen Seite sehen weder Rolle noch Person. Namen kommen aus dem, was dieser Browser öffnen
 * kann (`people/names.ts`); sonst die Rolle und „eine Person, deren Namen du nicht siehst". Was vor dem Verlauf
 * geändert wurde, sagt es: „vor Beginn des Verlaufs" — erfunden wird dafür nichts.
 */

import { useEffect, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { namesFor } from '../people/names';
import { loadChanges, type ChangeEntry, type ChangeHistory } from './change';

/** Die Handlungen als Schlüssel ihrer Texte (`people.changes.act.*`). */
const ACT_KEY: Readonly<Record<string, string>> = {
  'page-text': 'pageText', 'page-parts': 'pageParts', 'page-logic': 'pageLogic', 'page-look': 'pageLook',
  'page-subject': 'pageSubject', 'page-seal': 'pageSeal', 'module-create': 'moduleCreate', 'module-save': 'moduleSave',
  'module-remove': 'moduleRemove', 'menu-save': 'menuSave',
  'page-bin': 'pageBin', 'page-back': 'pageBack'
};

export function ChangeLine({ thing, refresh, areas = [] }: {
  /** Woran (`changeThing`). */
  readonly thing: string;
  /** Die Bereiche, in denen das Ding liegt — dort werden Namen gesucht, die Menschen freigegeben haben. */
  readonly areas?: readonly string[];
  /** Ändert sich das, wird der Verlauf neu gelesen (nach dem Speichern). */
  readonly refresh?: unknown;
}) {
  const t = useT();
  const [history, setHistory] = useState<ChangeHistory | null>(null);
  const [names, setNames] = useState<ReadonlyMap<string, string>>(new Map());

  useEffect(() => {
    let live = true;
    void loadChanges(thing).then(async (found) => {
      if (!live) return;
      setHistory(found);
      if (found === null) return;
      const ids = new Set<string>();
      for (const one of found.changes) {
        ids.add(one.roleId);
        if (one.personId !== null) ids.add(one.personId);
      }
      const opened = await namesFor([...ids], areas);
      if (live) setNames(opened);
    });
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- die Bereiche als Liste: neu nur mit dem Ding oder nach dem Speichern
  }, [thing, refresh, areas.join(',')]);

  if (history === null) return null;

  const line = (one: ChangeEntry): string => {
    const when = fmtDate(new Date(one.at), { day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang);
    const person = one.personId === null ? t('people.changes.noPerson') : names.get(one.personId) ?? t('people.changes.hiddenPerson');
    /* Ohne Bereich erlaubt es das Konto selbst (einen Baustein anlegen): dann keine Rolle davor. */
    if (one.byRoleId !== null && one.roleId === one.byRoleId) return t('people.changes.lineNoRole', { person, when });
    const role = names.get(one.roleId) ?? t('people.changes.hiddenRole');
    return t('people.changes.line', { role, person, when });
  };
  const act = (one: ChangeEntry): string => {
    const key = ACT_KEY[one.act];
    return key === undefined ? one.act : t(`people.changes.act.${key}`);
  };

  const [last, ...earlier] = history.changes;

  return (
    <details className="wk-fold wk-change-line" data-change-line={history.thing}>
      <summary>
        {last === undefined
          ? (history.before ? t('people.changes.noneBefore') : t('people.changes.none'))
          : t('people.changes.last', { what: act(last), line: line(last) })}
      </summary>
      {earlier.length > 0 && (
        <ol className="wk-change-list">
          {earlier.map((one) => (
            <li key={one.seq} className="wk-change-note">{t('people.changes.entry', { what: act(one), line: line(one) })}</li>
          ))}
        </ol>
      )}
      {history.before && last !== undefined && <p className="wk-change-note">{t('people.changes.before')}</p>}
      {last === undefined && !history.before && <p className="wk-change-note">{t('people.changes.noneHint')}</p>}
    </details>
  );
}
