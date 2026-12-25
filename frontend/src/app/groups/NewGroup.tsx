/**
 * P5 — „NOWA GRUPA": eine Art wählen (mitgeliefert, auf diesem Gerät gespeichert oder aus einer Datei), den Namen
 * tippen, sagen, worunter sie liegt. Darunter steht, was entsteht: die Rollen mit ihren Rechten und die Dinge. Ein
 * Knopf legt alles an, was Rechte trägt, in einem Schritt (`createGroup`); danach die Links zum Beitreten.
 */

import { useEffect, useMemo, useState } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { kindLabel } from '../areas/profile';
import { rightsLabel, wordOf } from '../communities/community';
import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { LinkShare } from '../links/AccessLinks';
import { openGroup } from '../people/personStore';
import { Modal } from '../ui/Modal';
import { builtInBlueprints, forgetBlueprint, savedBlueprints } from './blueprints';
import { createGroup, mayTalk, type Created } from './groupCreate';
import { blueprintName, planGroup, positionName, readBlueprint, waitsForController, type GroupBlueprint } from './groupPlan';
import type { Thing } from '../communities/community';

const failure = (e: unknown, fallback: string): string => (e instanceof WorkspaceError || e instanceof Error ? e.message : fallback);

export function NewGroup({ who, parentAreaId = null, preferred, onClose, onMade }: {
  who: Who;
  parentAreaId?: string | null;
  /** 2026-12-25 (Cogita P5) — der Schlüssel des Bauplans, der zuerst gewählt ist (`class` aus der Nauka); sonst der erste. */
  preferred?: string;
  onClose: () => void;
  onMade?: (areaId: string) => void;
}) {
  const t = useT();
  const [builtIn, setBuiltIn] = useState<GroupBlueprint[] | null>(null);
  const [saved, setSaved] = useState<GroupBlueprint[]>(() => savedBlueprints());
  const [fromFile, setFromFile] = useState<GroupBlueprint | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const [chosen, setChosen] = useState('');
  const [name, setName] = useState('');
  const [areas, setAreas] = useState<readonly AreaRow[]>([]);
  const [parent, setParent] = useState(parentAreaId ?? '');
  const [stage, setStage] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [done, setDone] = useState<Created | null>(null);
  /** 0129 — steht über dem gewählten Platz jemand für die Daten gerade? `null`: noch nicht gefragt. */
  const [talk, setTalk] = useState<boolean | null>(null);

  useEffect(() => {
    let live = true;
    void builtInBlueprints().then((list) => { if (live) { setBuiltIn(list); setChosen((c) => c || (list.find((x) => x.blueprint.key === preferred)?.id ?? list[0]?.id ?? '')); } });
    void loadAreas().then((r) => { if (live) setAreas(r.areas); }, () => undefined);
    return () => { live = false; };
  }, []);

  useEffect(() => {
    let live = true;
    setTalk(null);
    void mayTalk(parent === '' ? null : parent).then((yes) => { if (live) setTalk(yes); });
    return () => { live = false; };
  }, [parent]);

  const all = useMemo(() => [...(builtIn ?? []), ...saved, ...(fromFile === null ? [] : [fromFile])], [builtIn, saved, fromFile]);
  const bp = all.find((b) => b.id === chosen) ?? null;
  const plan = bp === null ? null : planGroup(bp, name.trim() === '' ? t('groups.new.nameExample') : name, t.lang, talk ?? true);
  const parents = areas.filter((a) => a.myLevel === 'admin' && a.personal !== true && (a.ownChat ?? null) === null);
  const under = bp?.blueprint.under;
  const underWord = under === undefined ? null : (() => {
    const other = all.find((b) => b.blueprint.key === under);
    return other !== undefined ? blueprintName(other, t.lang) : kindLabel(under);
  })();

  const readFile = async (file: File) => {
    setFileError(null);
    try {
      const read = readBlueprint(JSON.parse(await file.text()), 'file');
      if ('error' in read) { setFileError(t('groups.new.fileWrong', { why: read.error })); return; }
      setFromFile(read.blueprint);
      setChosen(read.blueprint.id);
    } catch {
      setFileError(t('groups.new.fileWrong', { why: t('groups.new.notJson') }));
    }
  };

  const go = async () => {
    if (bp === null || stage !== null) return;
    setFailed(null);
    setStage(t('groups.create.stageKeys'));
    try {
      const made = await createGroup({ who, blueprint: bp, name, parentAreaId: parent === '' ? null : parent, lang: t.lang, stage: setStage, ...(talk === null ? {} : { talk }) });
      setDone(made);
      onMade?.(made.areaId);
    } catch (e) {
      setFailed(t('groups.new.failed', { why: failure(e, t('groups.new.unknown')) }));
    } finally {
      setStage(null);
    }
  };

  const thingWord = (x: Thing): string =>
    typeof x === 'string' ? t(`groups.thing.${x}`)
      : 'form' in x ? t('groups.thing.form', { name: wordOf(x.words, x.form, t.lang) })
        : t('groups.thing.base', { name: wordOf(x.words, x.base, t.lang) });

  if (done !== null) {
    return (
      <Modal title={t('groups.done.title')} onClose={onClose}>
        <div className="wk-group-new" data-group-made={done.areaId}>
          {done.links.length > 0 && (
            <>
              <p>{t('groups.done.links')}</p>
              <ul className="wk-group-links">
                {done.links.map((l) => (
                  <li key={l.key} data-group-link={l.key}>
                    <span className="wk-group-link-name">{l.name}</span>
                    <LinkShare url={l.url} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {done.missing.length > 0 && <p className="wk-warn" data-group-missing="">{t('groups.done.missing', { what: done.missing.map(thingWord).join(', ') })}</p>}
          {waitsForController(done.missing) && <p className="wk-card-muted" data-group-waits="">{t('groups.things.waitsController')}</p>}
          <div className="wk-actions">
            <button type="button" className="wk-btn" onClick={() => { onClose(); openGroup(done.areaId, name.trim()); }}>{t('groups.done.open')}</button>
            <button type="button" className="wk-link-btn" onClick={onClose}>{t('common.close')}</button>
          </div>
        </div>
      </Modal>
    );
  }

  const busy = stage !== null;
  return (
    <Modal title={t('groups.new.title')} onClose={busy ? () => undefined : onClose} wide>
      <form className="wk-group-new" onSubmit={(e) => { e.preventDefault(); void go(); }} data-group-new="">
        <fieldset className="wk-field" disabled={busy}>
          <legend>{t('groups.new.kind')}</legend>
          {builtIn === null && <p className="wk-card-muted">{t('groups.new.loading')}</p>}
          {all.length > 0 && (
            <ul className="wk-group-kinds">
              {all.map((b) => (
                <li key={b.id}>
                  <label className="wk-check">
                    <input type="radio" name="group-kind" value={b.id} checked={chosen === b.id} onChange={() => setChosen(b.id)} data-group-kind={b.id} />
                    <span>
                      {blueprintName(b, t.lang)}
                      <span className="wk-card-muted"> · {t(`groups.new.from.${b.from}`)}</span>
                    </span>
                  </label>
                  {b.from === 'device' && (
                    <button type="button" className="wk-link-btn" onClick={() => {
                      forgetBlueprint(b.blueprint.key);
                      setSaved(savedBlueprints());
                      if (chosen === b.id) setChosen(builtIn?.[0]?.id ?? '');
                    }}>{t('groups.new.forget')}</button>
                  )}
                </li>
              ))}
            </ul>
          )}
          <label className="wk-group-file">
            <span>{t('groups.new.fromFile')}</span>
            <input type="file" accept=".json,application/json" onChange={(e) => { const f = e.target.files?.[0]; if (f !== undefined) void readFile(f); }} data-group-file="" />
          </label>
          {fileError !== null && <p className="wk-error" role="alert">{fileError}</p>}
        </fieldset>

        <label className="wk-field">
          <span>{t('groups.new.name')}</span>
          <input value={name} maxLength={120} placeholder={t('groups.new.nameExample')} disabled={busy} onChange={(e) => setName(e.target.value)} data-group-name="" />
        </label>

        <div className="wk-field">
          <span>{t('groups.new.parent')}</span>
          <AreaPick areas={areas} only={parents} value={parent} onChange={setParent} label={t('groups.new.parent')} disabled={busy}
            extras={[{ value: '', label: t('groups.new.parentNone') }]} />
          {underWord !== null && <p className="wk-card-muted" data-group-under="">{t('groups.new.usuallyUnder', { what: underWord })}</p>}
        </div>

        {bp !== null && plan !== null && (
          <section className="wk-group-plan" aria-label={t('groups.new.what')} data-group-plan={bp.id}>
            <h3 className="wk-h3">{t('groups.new.roles')}</h3>
            <ul className="wk-group-roles">
              {bp.positions.map((p) => (
                <li key={p.key} data-group-role={p.key}>
                  <strong>{positionName(p, t.lang)}</strong>
                  <span className="wk-card-muted"> · {rightsLabel(p.rights)}</span>
                  {p.learns === true && <span className="wk-card-muted"> · {t('groups.new.learns')}</span>}
                  {p.link !== undefined && <span className="wk-card-muted"> · {t('groups.new.link', { count: p.link.days })}</span>}
                </li>
              ))}
            </ul>
            {(plan.now.length > 0 || plan.waits.length > 0 || plan.later.length > 0) && (
              <>
                <h3 className="wk-h3">{t('groups.new.things')}</h3>
                <ul className="wk-group-things">
                  {plan.now.map((x) => <li key={x}>{thingWord(x)}</li>)}
                  {plan.waits.map((x) => <li key={x} data-group-waits={x}>{thingWord(x)} <span className="wk-card-muted">· {t('groups.new.waits')}</span></li>)}
                  {plan.later.map((x) => <li key={'form' in x ? `form:${x.form}` : `base:${x.base}`}>{thingWord(x)} <span className="wk-card-muted">· {t('groups.new.later')}</span></li>)}
                </ul>
              </>
            )}
            {bp.warnings.length > 0 && (
              <details className="wk-fold">
                <summary>{t('groups.new.warnings', { count: bp.warnings.length })}</summary>
                <ul>{bp.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
              </details>
            )}
          </section>
        )}

        {failed !== null && <p className="wk-error" role="alert" data-group-failed="">{failed}</p>}
        {busy && <p className="wk-working" role="status" aria-live="polite" data-group-stage="">{stage}</p>}

        <div className="wk-actions">
          <button type="submit" className="wk-btn" disabled={busy || bp === null || name.trim() === ''} data-group-create="">
            {busy ? t('groups.new.creating') : t('groups.new.create')}
          </button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}
