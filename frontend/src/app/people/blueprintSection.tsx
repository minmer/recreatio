/**
 * P5 — DER BAUPLAN EINER GRUPPE im Gruppenfenster: aus welchem Bauplan sie ist, und was von seinen Dingen noch fehlt
 * (ein Formular, eine Baza wiedzy — was keine Rechte trägt, folgt dem Anlegen). Ein Knopf holt es nach
 * (`completeGroup`); nur wer die Gruppe führt, sieht ihn. Eine Gruppe ohne Bauplan zeigt den Abschnitt nicht.
 */

import { useState } from 'react';

import { wordOf } from '../communities/community';
import { appLang, useT } from '../core/i18n';
import { WorkspaceError, whoNow } from '../core/session';
import { completeGroup } from '../groups/groupCreate';
import { blueprintName, missingThings, readBlueprint, waitsForController } from '../groups/groupPlan';
import type { Thing } from '../communities/community';
import { loadGroupSetup } from '../groups/groupStore';
import { GROUP_ORDER, registerGroupSection, type GroupInput, type SectionResult } from './sections';
import { areasNow, ringNow } from './sheetData';

interface BlueprintData { name: string; missing: Thing[]; leads: boolean }

async function blueprintOf(input: GroupInput): Promise<SectionResult<BlueprintData>> {
  const ring = await ringNow();
  const found = await loadGroupSetup(ring, input.areaId).catch(() => null);
  if (found === null) return { state: 'none' };
  const read = readBlueprint(found.stored.blueprint, 'device');
  if ('error' in read) return { state: 'none' };
  const here = (await areasNow()).find((a) => a.areaId.toLowerCase() === input.areaId.toLowerCase());
  return {
    state: 'shown',
    locked: false,
    data: { name: blueprintName(read.blueprint, appLang()), missing: missingThings(found.stored), leads: here?.myLevel === 'admin' }
  };
}

function BlueprintView({ data, input }: { data: BlueprintData; input: GroupInput }) {
  const t = useT();
  const [missing, setMissing] = useState(data.missing);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  const word = (x: Thing): string => (typeof x === 'string' ? t(`groups.thing.${x}`)
    : 'form' in x ? t('groups.thing.form', { name: wordOf(x.words, x.form, t.lang) })
      : t('groups.thing.base', { name: wordOf(x.words, x.base, t.lang) }));

  const complete = async () => {
    const who = whoNow();
    if (who === null) return;
    setBusy(true);
    setFailed(null);
    try {
      const left = await completeGroup(who, input.areaId, t.lang);
      setMissing(left);
      if (left.length > 0) setFailed(t('groups.things.stillMissing', { what: left.map(word).join(', ') }));
    } catch (e) {
      setFailed(t('groups.roles.failed', { why: e instanceof WorkspaceError || e instanceof Error ? e.message : t('groups.new.unknown') }));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div data-group-blueprint="">
      <p className="wk-side-quiet">{t('groups.things.from', { name: data.name })}</p>
      {missing.length === 0
        ? <p className="wk-side-quiet" data-group-complete="">{t('groups.things.complete')}</p>
        : (
          <>
            <p data-group-missing="">{t('groups.things.missing', { what: missing.map(word).join(', ') })}</p>
            {waitsForController(missing) && <p className="wk-side-quiet" data-group-waits="">{t('groups.things.waitsController')}</p>}
            {data.leads && (
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy} onClick={() => void complete()} data-group-complete-go="">
                  {busy ? t('groups.things.completing') : t('groups.things.go')}
                </button>
              </div>
            )}
          </>
        )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}

registerGroupSection<BlueprintData>({
  id: 'blueprint',
  order: GROUP_ORDER.blueprint,
  title: 'groups.things.title',
  load: (input) => blueprintOf(input),
  View: BlueprintView
});
