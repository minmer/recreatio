/**
 * P5 — „NOWA GRUPA": eine Art wählen (mitgeliefert, auf diesem Gerät gespeichert oder aus einer Datei), den Namen
 * tippen, sagen, worunter sie liegt. Darunter steht, was entsteht: die Rollen mit ihren Rechten und die Dinge. Ein
 * Knopf legt alles an, was Rechte trägt, in einem Schritt (`createGroup`); danach lädt man ein, je Position mit dem
 * einen Dialog für Links.
 */

import { useEffect, useMemo, useState } from 'react';

import { isPart, loadAreas, type AreaRow } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { kindLabel } from '../areas/profile';
import { rightsLabel, wordOf } from '../communities/community';
import { useT } from '../core/i18n';
import { WorkspaceError, type Who } from '../core/session';
import { entryFeatures, mayDescribe, offersEntry } from '../groupspace/entry/model';
import { ShareButton } from '../links/Share';
import { openGroup } from '../people/personStore';
import { viewPath } from '../routes';
import { Modal } from '../ui/Modal';
import { builtInBlueprints, forgetBlueprint, savedBlueprints } from './blueprints';
import { createGroup, mayTalk, parentsThatTalk, type Created } from './groupCreate';
import { blueprintName, optionalOf, planGroup, positionName, readBlueprint, waitsForController, withEntry, withOptional, type GroupBlueprint } from './groupPlan';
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
  /** Where a conversation would start at once; `null`: not known. */
  const [talkers, setTalkers] = useState<readonly AreaRow[] | null>(null);
  /** 0170 — a new group gets protected parts, where the service lets people enter through a description. */
  const [offered, setOffered] = useState(false);
  /** Who answers for the data of the group above, by name; `null`: nobody, or not known. */
  const [above, setAbove] = useState<string | null>(null);

  useEffect(() => { let live = true; void entryFeatures().then((f) => { if (live) setOffered(offersEntry(f)); }); return () => { live = false; }; }, []);
  useEffect(() => {
    let live = true;
    setAbove(null);
    if (offered && parent !== '') {
      void import('../areas/controllers').then((m) => m.loadAreaControllerState(parent)).then((s) => { if (live) setAbove(s.controller?.name ?? null); }, () => undefined);
    }
    return () => { live = false; };
  }, [offered, parent]);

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
  const whole = all.find((b) => b.id === chosen) ?? null;
  /* Ticked optional positions, "<blueprint> <position>": another kind of group starts without. */
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const optional = whole === null ? [] : optionalOf(whole);
  const also = optional.filter((p) => ticked.has(`${chosen} ${p.key}`)).map((p) => p.key);
  const withParts = offered && whole !== null && mayDescribe(whole.blueprint.kind);
  const bp = whole === null ? null : withEntry(withOptional(whole, also), withParts);
  const plan = bp === null ? null : planGroup(bp, name.trim() === '' ? t('groups.new.nameExample') : name, t.lang, talk ?? true);
  const parents = areas.filter((a) => a.myLevel === 'admin' && a.personal !== true && (a.ownChat ?? null) === null && !isPart(a));
  const waiting = talk === false && (plan?.waits.length ?? 0) > 0;
  useEffect(() => {
    if (!waiting || talkers !== null || areas.length === 0) return undefined;
    let live = true;
    void parentsThatTalk(parents).then((found) => { if (live) setTalkers(found); }, () => undefined);
    return () => { live = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [waiting, areas]);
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
      const made = await createGroup({ who, blueprint: whole!, optional: also, name, parentAreaId: parent === '' ? null : parent, lang: t.lang, stage: setStage, parts: withParts, ...(talk === null ? {} : { talk }) });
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
          {done.withParts && (above === null
            ? <p data-group-describe="nobody">{t('groupEntry.make.nobody')} <a className="wk-link" href={viewPath('areas', done.areaId, 'ustawienia')} onClick={onClose}>{t('groups.done.setController')}</a></p>
            : <p data-group-describe="">{t('groupEntry.make.next')} <a className="wk-link" href={`#/moje/${done.areaId}/wejscie`} onClick={onClose}>{t('groupEntry.make.describe')}</a></p>)}
          {done.invites.length > 0 && (
            <>
              <p>{t('groups.done.invite')}</p>
              <ul className="wk-group-links">
                {done.invites.map((l) => (
                  <li key={l.key} data-group-invite={l.key}>
                    <span className="wk-group-link-name">{l.name}</span>
                    <ShareButton label={t('groups.done.inviteOne')} className="wk-btn wk-btn-line" whom={l.level === 'admin' ? 'one' : 'group'} most={l.days}
                      target={{ title: l.name, aim: `moje/${done.areaId}`, areaIds: [done.areaId], as: { roleId: l.roleId, name: l.name, level: l.level, lead: l.leads } }} />
                  </li>
                ))}
              </ul>
            </>
          )}
          {done.partsMissing && <p className="wk-warn" role="alert" data-group-parts-missing="">{t('groupEntry.make.partsMissing')}</p>}

          {done.missing.length > 0 && <p className="wk-warn" data-group-missing="">{t('groups.done.missing', { what: done.missing.map(thingWord).join(', ') })}</p>}
          {waitsForController(done.missing) && <p className="wk-card-muted" data-group-waits="">{t('groups.things.waitsController')} <a className="wk-link" href={viewPath('areas', done.areaId, 'ustawienia')} onClick={onClose} data-group-controller="">{t('groups.done.setController')}</a></p>}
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
                  {p.link !== undefined && <span className="wk-card-muted"> · {t('groups.new.link')}</span>}
                </li>
              ))}
            </ul>
            {optional.map((p) => (
              <label key={p.key} className="wk-check" data-group-optional={p.key}>
                <input type="checkbox" checked={also.includes(p.key)} disabled={busy} onChange={(e) => {
                  const next = new Set(ticked);
                  if (e.target.checked) next.add(`${chosen} ${p.key}`); else next.delete(`${chosen} ${p.key}`);
                  setTicked(next);
                }} />
                <span>{t(bp.blueprint.things?.includes('chat') === true ? 'groups.new.alsoReads' : 'groups.new.also', { name: positionName(p, t.lang) })}</span>
              </label>
            ))}
            {(plan.now.length > 0 || plan.waits.length > 0 || plan.later.length > 0) && (
              <>
                <h3 className="wk-h3">{t('groups.new.things')}</h3>
                <ul className="wk-group-things">
                  {plan.now.map((x) => <li key={x}>{thingWord(x)}</li>)}
                  {plan.waits.map((x) => <li key={x} data-group-waits={x}>{thingWord(x)} <span className="wk-card-muted">· {t('groups.new.waits')}</span></li>)}
                  {plan.later.map((x) => <li key={'form' in x ? `form:${x.form}` : `base:${x.base}`}>{thingWord(x)} <span className="wk-card-muted">· {t('groups.new.later')}</span></li>)}
                </ul>
                {waiting && talkers !== null && (
                  <div data-group-talkers={talkers.length}>
                    <p className="wk-card-muted">{t(talkers.length > 0 ? 'groups.new.talkUnder' : 'groups.new.talkNobody')}</p>
                    {talkers.length > 0 && (
                      <div className="wk-actions">
                        {talkers.map((a) => (
                          <button key={a.areaId} type="button" className="wk-btn wk-btn-line" disabled={busy} data-group-under-go={a.areaId} onClick={() => setParent(a.areaId)}>
                            {t('groups.new.putUnder', { name: a.name })}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
            {withParts && (
              <div data-group-parts="">
                <h3 className="wk-h3">{t('groupEntry.make.title')}</h3>
                <p className="wk-card-muted">{t('groupEntry.make.say')}</p>
                <p className="wk-card-muted" data-group-above={above === null ? 'nobody' : 'named'}>{above === null ? t('groupEntry.make.nobodyYet') : t('groupEntry.make.above', { name: above })}</p>
              </div>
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
