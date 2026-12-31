/**
 * `#/moje/<group>/wejscie` — HOW ONE ENTERS (0170): whoever leads the group writes what it asks for, what each answer is for and whether the
 * others may see it. The questions are those of an ordinary form (`forms/FieldEditors.tsx`); their answers go to a protected part. One
 * button shows first what somebody will read, with the people who are in the group today, and only then publishes.
 */

import { useCallback, useEffect, useRef, useState } from 'react';

import { areaKeys, setMemberName } from '../../chat/chat';
import { nameText } from '../../core/names';
import { loadAreas, loadMembers, myEpochKeys, type AreaRow } from '../../areas/area';
import { newId } from '../../core/ids';
import type { Ring, SealedRole } from '../../core/keys';
import { useT, type T } from '../../core/i18n';
import { keysFor } from '../../core/ringOf';
import { Unreachable, WorkspaceError, type Who } from '../../core/session';
import { addField, editField, KIND_LABEL, loadFields, openFields, removeField, type IdentityRole, type OpenField } from '../../forms/form';
import { FieldEditor, NewFieldForm, type FieldChange } from '../../forms/FieldEditors';
import { createModule } from '../../modules/module';
import { viewPath } from '../../routes';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Away } from '../bits';
import {
  docOf, draftOf, linesOf, loadEntrySettings, membersOf, missingIn, MOST_PURPOSE, previewOf, publishEntry, REFUSED, setEntry,
  replaceable, rewordedIn, type Draft, type EntrySettings, type Extra, type Line
} from './description';
import { OldLinks, StillGives, TiedForms } from './Past';
import { Sides } from './Sides';
import { loadPartDoc, saveDraft } from './partDoc';
import './entry.css';

interface Work {
  readonly settings: EntrySettings;
  readonly name: string;
  readonly ring: Ring;
  readonly person: SealedRole | null;
  /** The parts under their short names, as places an answer can go to. */
  readonly places: readonly AreaRow[];
  readonly fields: readonly OpenField[];
  /** The next free place in the form, behind every question that was ever there. */
  readonly position: number;
  /** The roles somebody can enter with: those that read nothing of what the leaders are told. */
  readonly roles: readonly { readonly id: string; readonly name: string }[];
}

const partArea = (s: EntrySettings, part: 'person' | 'leaders'): string | null => s.parts.find((p) => p.part === part)?.areaId ?? null;

async function keyOf(ring: Ring, area: AreaRow): Promise<Uint8Array> {
  const key = (await myEpochKeys(ring, area.areaId)).get(area.currentEpoch);
  if (key === undefined) throw new WorkspaceError('');
  return key;
}

const said = (e: unknown, t: T): string => {
  if (e instanceof Unreachable) return t('groupEntry.offline');
  const code = e instanceof WorkspaceError ? (e.detail as { code?: unknown } | null)?.code : undefined;
  if (typeof code === 'string' && REFUSED.includes(code)) return t(`groupEntry.refused.${code}`);
  return e instanceof WorkspaceError && e.message !== '' ? e.message : t('groupEntry.failed');
};

export function EditEntry({ areaId, who, back }: { readonly areaId: string; readonly who: Who; readonly back: string }) {
  const t = useT();
  const [work, setWork] = useState<Work | 'away' | 'none' | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  /* The name the others see of whoever publishes: put in as it is known, sent as they leave it. */
  const [shownAs, setShownAs] = useState('');
  const [spelling, setSpelling] = useState(false);
  /* What is written is kept one after the other, always the newest. */
  const kept = useRef<{ version: number; next: Draft | null; running: Promise<void> | null }>({ version: 0, next: null, running: null });

  const load = useCallback(async () => {
    try {
      await kept.current.running;
      const settings = await loadEntrySettings(areaId);
      const [{ ring, graph }, { areas }, { members }] = await Promise.all([keysFor(who), loadAreas(), loadMembers(areaId)]);
      if (ring === null) throw new WorkspaceError(t('groups.create.needPassword'));
      const rowOf = (id: string) => areas.find((a) => a.areaId.toLowerCase() === id.toLowerCase());
      const places = settings.parts.flatMap((p) => {
        const row = p.areaId === null ? undefined : rowOf(p.areaId);
        return row === undefined ? [] : [{ ...row, name: p.part === 'extra' ? row.name : t(`groupEntry.part.${p.part}`), partOf: null, parentAreaId: null }];
      });
      const home = partArea(settings, 'person');
      const homeRow = home === null ? undefined : rowOf(home);
      let fields: readonly OpenField[] = [];
      let position = 0;
      if (settings.formId !== null && homeRow !== undefined) {
        const sealed = (await loadFields(settings.formId)).fields;
        position = sealed.reduce((most, f) => Math.max(most, f.position + 1), 0);
        const asked = new Set((settings.fields ?? []).map((f) => f.id.toLowerCase()));
        fields = await openFields(sealed.filter((f) => asked.has(f.fieldId.toLowerCase())), new Map([[homeRow.areaId, await keyOf(ring, homeRow)]]));
      }
      const leading = new Set(settings.parts.flatMap((p) => (p.part === 'extra' ? [] : p.readers ?? [])).map((r) => r.toLowerCase()));
      const roles = await Promise.all(members
        .filter((m) => m.kind === 'group' && !m.capabilities.includes('admin') && !leading.has(m.roleId.toLowerCase()))
        .map(async (m) => ({ id: m.roleId, name: (await ring.name(m.roleId)) ?? t('groupEntry.edit.member') })));
      const doc = home === null ? { doc: null, version: 0 } : await loadPartDoc(ring, home);
      kept.current = { version: doc.version, next: null, running: null };
      if (settings.nameFor !== null) { const known = await ring.name(settings.nameFor); setShownAs((was) => (was === '' ? known ?? '' : was)); }
      setDraft(draftOf(settings, doc.doc?.draft ?? null, roles.map((r) => r.id)));
      setWork({ settings, name: rowOf(areaId)?.name ?? '', ring, person: graph.roles.find((r) => r.kind === 'person' && ring.maySign(r.id)) ?? null, places, fields, position, roles });
    } catch (e) {
      if (e instanceof Unreachable) { setWork((was) => was ?? 'away'); setError(said(e, t)); return; }
      setError(said(e, t));
      setWork((was) => was ?? 'none');
    }
  }, [areaId, who, t]);
  useEffect(() => { void load(); }, [load]);

  if (work === null) return <div className="gs-page gs-plain"><Loading label={t('groupHome.opening')} lines={4} /></div>;
  if (work === 'away') return <Away onAgain={() => { setWork(null); void load(); }} />;
  const top = <p className="ge-back"><a href={back}><Icon name="back" />{work === 'none' || work.name === '' ? t('groupEntry.back') : work.name}</a></p>;
  if (work === 'none' || draft === null) {
    return <div className="gs-page gs-plain" data-group-entry="none">{top}<p className="gs-say" role="alert">{error ?? t('groupEntry.failed')}</p></div>;
  }

  const { settings, ring, person, places } = work;
  const home = partArea(settings, 'person');
  const lines = linesOf(settings, work.fields, draft);
  const missing = missingIn(settings, lines, draft);
  const coming = draft.who ?? 'persons';
  const taken = work.fields.map((f) => f.identityRole).filter((r) => r !== 'none');

  const act = async (what: () => Promise<void>) => {
    setBusy(true); setError(null); setNote(null);
    try { await what(); } catch (e) { setError(said(e, t)); } finally { setBusy(false); }
  };

  const keep = (next: Draft) => {
    setDraft(next); setNote(null);
    if (home === null) return;
    kept.current.next = next;
    kept.current.running ??= (async () => {
      try {
        while (kept.current.next !== null) {
          const one = kept.current.next;
          kept.current.next = null;
          kept.current.version = await saveDraft(ring, home, areaId, one, kept.current.version);
        }
      } catch (e) {
        setError(e instanceof Unreachable ? t('groupEntry.offline') : t('groupEntry.edit.notKept'));
      } finally {
        kept.current.running = null;
      }
    })();
  };
  /* While somebody types it is only held here; it is saved when they leave the field. */
  const change = (id: string, extra: Extra, typing: boolean) => {
    const next = { ...draft, extras: { ...draft.extras, [id]: extra } };
    if (typing) setDraft(next); else keep(next);
  };

  /* The first two questions: a name, so that the leaders know who is coming. */
  const begin = () => act(async () => {
    const homeRow = places.find((p) => p.areaId === home);
    const leaders = places.find((p) => p.areaId === partArea(settings, 'leaders')) ?? homeRow;
    if (homeRow === undefined || leaders === undefined) throw new WorkspaceError(t('groupEntry.missing.parts'));
    const formId = newId();
    await createModule(formId, 'form', t('groupEntry.edit.formName'), homeRow.areaId, 'person');
    const labelArea = { areaId: homeRow.areaId, key: await keyOf(ring, homeRow), epoch: homeRow.currentEpoch };
    const areaKey = await keyOf(ring, leaders);
    for (const [position, role] of (['given_name', 'surname'] as const).entries()) {
      await addField(formId, {
        labelArea, areaId: leaders.areaId, areaKey, epoch: leaders.currentEpoch, kind: 'line', position, label: t(`groupEntry.first.${role}`),
        isRequired: true, identityRole: role, selfEdit: true
      });
    }
    await setEntry(areaId, { formId });
    await load();
  });

  /* A group has to say its name; the rest about it is free. */
  const askName = () => act(async () => {
    const homeRow = places.find((p) => p.areaId === home);
    const leaders = places.find((p) => p.areaId === partArea(settings, 'leaders')) ?? homeRow;
    if (homeRow === undefined || leaders === undefined || settings.formId === null) throw new WorkspaceError(t('groupEntry.missing.parts'));
    const { fieldId } = await addField(settings.formId, {
      labelArea: { areaId: homeRow.areaId, key: await keyOf(ring, homeRow), epoch: homeRow.currentEpoch }, areaId: leaders.areaId, areaKey: await keyOf(ring, leaders), epoch: leaders.currentEpoch,
      kind: 'line', position: work.position, label: t('groupGoing.edit.nameQuestion'), isRequired: true, selfEdit: true
    });
    keep({ ...draft, extras: { ...draft.extras, [fieldId]: { purpose: t('groupGoing.edit.namePurpose'), shown: true, when: null, until: null, replaces: null, about: 'name' } } });
    await load();
  });

  const save = (f: OpenField, c: FieldChange) => act(async () => {
    const homeRow = places.find((p) => p.areaId === home);
    if (homeRow === undefined) throw new WorkspaceError(t('groupEntry.missing.parts'));
    const key = await keyOf(ring, homeRow);
    await editField(f.fieldId, {
      key, labelArea: { areaId: homeRow.areaId, epoch: homeRow.currentEpoch }, label: c.label, help: c.help, options: c.options, kind: c.kind,
      isRequired: c.isRequired, isHalfWidth: c.isHalfWidth, identityRole: c.identityRole, selfEdit: c.selfEdit, personOnly: c.personOnly,
      /* Nobody has answered a question that was never published: there is nothing to take along. */
      ...(c.areaId === f.areaId ? {} : { moveTo: { areaId: c.areaId, moved: [] } })
    });
    setOpen(null);
    await load();
  });

  const reworded = rewordedIn(settings, lines);
  const publish = () => act(async () => {
    const done = await publishEntry(areaId, settings.version, docOf(settings, draft, lines), reworded.map((r) => r.id));
    /* After it: only a group that asks says who leads it by name. Not written: the entrance asks again. */
    const name = nameText(shownAs);
    if (settings.nameFor !== null && name !== '') await areaKeys(ring, areaId, true).then((keys) => setMemberName(areaId, keys, settings.nameFor!, name, settings.nameFor!)).catch(() => undefined);
    setPreview(false);
    await load();
    setNote(t(done.changed ? 'groupEntry.edit.published' : 'groupEntry.edit.same'));
  });

  const messages = (
    <>
      {error !== null && <p className="wk-error" role="alert" data-entry-error="">{error}</p>}
      {note !== null && <p className="gs-note" role="status" data-entry-note="">{note}</p>}
    </>
  );

  if (preview) {
    return (
      <div className="gs-page gs-plain" data-group-entry="preview">
        <h1 className="wk-h1">{t('groupEntry.edit.previewTitle')}</h1>
        <p className="gs-say">{t('groupEntry.edit.previewSay')}</p>
        <div className="ge-paper"><Sides description={previewOf(settings, work.name, draft, lines)} /></div>
        {settings.nameFor !== null && (
          <label className="wk-field" data-entry-leader-name="">
            <span>{t('groupEntry.mine.name')}</span>
            <input value={shownAs} maxLength={120} autoComplete="name" onChange={(e) => setShownAs(e.target.value)} />
            <span className="ge-who">{t('groupEntry.leader.say')}</span>
          </label>
        )}
        {reworded.length > 0 && (
          <div className="ge-missing" data-entry-reworded={reworded.length}>
            <p>{t('groupEntry.edit.rewordedTitle')}</p>
            <ul>{reworded.map((r) => <li key={r.id}>{t('groupEntry.edit.rewordedOne', { before: r.before, now: r.now })}</li>)}</ul>
            <label className="wk-check"><input type="checkbox" checked={spelling} data-entry-spelling="" onChange={(e) => setSpelling(e.target.checked)} /><span>{t('groupEntry.edit.spelling')}</span></label>
            <p className="ge-who">{t('groupEntry.edit.spellingElse')}</p>
          </div>
        )}
        {messages}
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || (reworded.length > 0 && !spelling)} onClick={() => void publish()} data-entry-publish="">{t(busy ? 'groupEntry.edit.publishing' : 'groupEntry.edit.publish')}</button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setPreview(false)}>{t('groupEntry.edit.backToWriting')}</button>
        </div>
      </div>
    );
  }

  const closed = settings.isClass ? 'class' : settings.parts.length === 0 ? 'older' : settings.parts.some((p) => p.areaId === null) ? 'notMine' : null;
  return (
    <div className="gs-page gs-plain" data-group-entry="edit">
      {top}
      <h1 className="wk-h1">{t('groupEntry.edit.title')}</h1>
      {closed !== null ? <>
        <p className="gs-say" data-entry-closed={closed}>{t(`groupEntry.closed.${closed}`)}</p>
        {closed === 'older' && <p className="wk-actions"><a className="wk-btn" href={`${back}/czesci`} data-entry-give-parts="">{t('groupEntry.older.title')}</a></p>}
      </> : (
        <>
          <p className="gs-say">{t('groupEntry.edit.say')}</p>
          <p className="gs-note">{t('groupEntry.edit.noNames')}</p>
          {settings.controller === null && (
            <p className="wk-warn" data-entry-controller="">
              {t('groupEntry.missing.controller')} <a className="wk-link" href={viewPath('areas', areaId, 'ustawienia')}>{t('groups.done.setController')}</a>
            </p>
          )}
          {settings.formId === null ? (
            <div className="ge-begin">
              <p className="gs-say">{t('groupEntry.edit.beginSay')}</p>
              <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} onClick={() => void begin()} data-entry-begin="">{t(busy ? 'groupEntry.edit.working' : 'groupEntry.edit.begin')}</button></div>
              {messages}
            </div>
          ) : (
            <>
              <fieldset className="ge-coming" data-entry-who={coming}>
                <legend>{t('groupGoing.edit.who')}</legend>
                {(['persons', 'groups', 'both'] as const).map((one) => (
                  <label key={one} className="wk-check"><input type="radio" name="who" checked={coming === one} data-who={one} onChange={() => keep({ ...draft, who: one })} /><span>{t(`groupGoing.edit.coming.${one}`)}</span></label>
                ))}
                {coming !== 'persons' && <p className="ge-who">{t('groupGoing.edit.whoSay')}</p>}
              </fieldset>
              {coming !== 'persons' && !lines.some((l) => l.extra.about === 'name') && (
                <div className="ge-begin"><p className="gs-say">{t('groupGoing.edit.nameFirst')}</p>
                  <div className="wk-actions"><button type="button" className="wk-btn" disabled={busy} data-entry-ask-name="" onClick={() => void askName()}>{t('groupGoing.edit.askName')}</button></div></div>
              )}
              <ul className="ge-questions">
                {lines.map((l) => open === l.field.fieldId ? (
                  <li key={l.field.fieldId}>
                    <FieldEditor field={l.field} areas={l.published ? places.filter((p) => p.areaId === l.field.areaId) : places} taken={taken.filter((r: IdentityRole) => r !== l.field.identityRole)}
                      busy={busy} onCancel={() => setOpen(null)} onSave={(c) => void save(l.field, c)} />
                  </li>
                ) : (
                  <QuestionCard key={l.field.fieldId} line={l} busy={busy} olds={replaceable(settings, l)} coming={coming} member={draft.members?.some((id) => id.toLowerCase() === l.field.fieldId.toLowerCase()) === true}
                    onMember={(yes) => keep({ ...draft, members: [...(draft.members ?? []).filter((id) => id.toLowerCase() !== l.field.fieldId.toLowerCase()), ...(yes ? [l.field.fieldId] : [])] })} onChange={(x, typing = false) => change(l.field.fieldId, x, typing)} onEdit={() => setOpen(l.field.fieldId)}
                    onRemove={() => void act(async () => { await removeField(l.field.fieldId); await load(); })} />
                ))}
              </ul>

              {open === 'new' ? (
                <div className="ge-new">
                  <NewFieldForm areas={places} ring={ring} partId={settings.formId} position={work.position} taken={taken} formAreaId={home}
                    officeRoleId={person?.id ?? null} busy={busy} onAdded={() => { setOpen(null); void load(); }} onError={setError} />
                  <button type="button" className="wk-link-btn" onClick={() => setOpen(null)}>{t('common.cancel')}</button>
                </div>
              ) : (
                <div className="wk-actions"><button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => setOpen('new')} data-entry-add="">{t('groupEntry.edit.add')}</button></div>
              )}

              {work.roles.length > 1 && (
                <fieldset className="wk-field">
                  <legend>{t('groupEntry.edit.roles')}</legend>
                  {work.roles.map((r) => (
                    <label key={r.id} className="wk-check">
                      <input type="checkbox" checked={draft.roles.includes(r.id)}
                        onChange={(e) => keep({ ...draft, roles: e.target.checked ? [...draft.roles, r.id] : draft.roles.filter((x) => x !== r.id) })} />
                      <span>{r.name}</span>
                    </label>
                  ))}
                </fieldset>
              )}

              <label className="wk-check">
                <input type="checkbox" checked={settings.asking !== 'no'} disabled={busy} data-entry-asking=""
                  onChange={(e) => { const asking = e.target.checked ? 'ask' : 'no'; void act(async () => { await setEntry(areaId, { asking }); await load(); }); }} />
                <span>{t('groupEntry.edit.asking')}<span className="ge-who">{t('groupEntry.edit.askingSay')}</span></span>
              </label>

              <TiedForms past={settings.past} busy={busy} act={(work) => act(async () => { await work(); await load(); })} />
              <StillGives past={settings.past} busy={busy} act={(work) => act(async () => { await work(); await load(); })} />
              {messages}
              {coming !== 'persons' && missing.length === 0 && membersOf(draft, lines)?.length === 0 && <p className="gs-note" data-entry-asks-no-members="">{t('groupGoing.edit.noMembers')}</p>}
              {missing.length > 0 && (
                <div className="ge-missing" data-entry-missing={missing.length}>
                  <p>{t('groupEntry.missing.title')}</p>
                  <ul>{missing.map((m, i) => <li key={i}>{t(`groupEntry.missing.${m.key}`, { what: m.label ?? '' })}</li>)}</ul>
                </div>
              )}
              <div className="wk-actions">
                <button type="button" className="wk-btn" disabled={busy || missing.length > 0 || open !== null} onClick={() => { setError(null); setNote(null); setSpelling(false); setPreview(true); }} data-entry-look="">
                  {t('groupEntry.edit.look')}
                </button>
              </div>
              <p className="gs-hint">{t(settings.described ? 'groupEntry.edit.nowDescribed' : 'groupEntry.edit.nowNot')}</p>
              {!settings.described && <p className="gs-hint" data-entry-first="">{t('groupEntry.edit.firstTime')}</p>}
              {settings.described && <OldLinks past={settings.past} busy={busy} act={(work) => act(async () => { await work(); await load(); })} />}
            </>
          )}
        </>
      )}
    </div>
  );
}

function QuestionCard({ line, olds, busy, coming, member, onMember, onChange, onEdit, onRemove }: {
  readonly line: Line; readonly olds: ReturnType<typeof replaceable>; readonly busy: boolean;
  /** Who enters; and whether each member of a group is asked this too. */
  readonly coming: 'persons' | 'groups' | 'both'; readonly member: boolean; readonly onMember: (yes: boolean) => void;
  readonly onChange: (next: Extra, typing?: boolean) => void; readonly onEdit: () => void; readonly onRemove: () => void;
}) {
  const t = useT();
  const { field, extra, part } = line;

  const [removing, setRemoving] = useState(false);
  const label = field.label ?? t('groupEntry.edit.closedQuestion');
  const about = extra.about ?? null;
  return (
    <li className="ge-question" data-question={field.fieldId}>
      <h2 className="ge-label">{label}</h2>
      <p className="ge-who">{KIND_LABEL[field.kind]} · {t(field.isRequired ? 'groupEntry.need.yes' : 'groupEntry.need.no')} {t(part === null ? 'groupEntry.where.elsewhere' : `groupEntry.where.${part.part}`)}</p>
      <label className="wk-field">
        <span>{t('groupEntry.edit.purpose')}</span>
        <textarea rows={2} maxLength={MOST_PURPOSE} value={extra.purpose} placeholder={t('groupEntry.edit.purposeExample')}
          onChange={(e) => onChange({ ...extra, purpose: e.target.value }, true)} onBlur={() => onChange(extra)} data-purpose="" />
      </label>
      {(coming !== 'persons' || about !== null) && (
        <label className="wk-field"><span>{t('groupGoing.edit.about')}</span>
          <select value={about ?? 'person'} data-about="" onChange={(e) => onChange({ ...extra, about: e.target.value === 'person' ? null : e.target.value as 'name' | 'lead' | 'group' })}>
            {(['person', 'name', 'lead', 'group'] as const).map((one) => <option key={one} value={one}>{t(`groupGoing.edit.aboutWhom.${one}`)}</option>)}
          </select>
        </label>
      )}
      {coming === 'both' && about === null && (
        <label className="wk-check">
          <input type="checkbox" checked={member} onChange={(e) => onMember(e.target.checked)} data-member-too="" />
          <span>{t('groupGoing.edit.memberToo')}</span>
        </label>
      )}
      {coming === 'groups' && about === null ? <p className="ge-who">{t('groupGoing.edit.memberOnly')}</p> : (
        <label className="wk-check">
          <input type="checkbox" checked={extra.shown} onChange={(e) => onChange({ ...extra, shown: e.target.checked })} data-shown="" />
          <span>{t(about === null ? 'groupEntry.edit.shown' : 'groupGoing.edit.shownGroup')}</span>
        </label>
      )}
      {olds.length > 0 && (
        <label className="wk-field">
          <span>{t('groupEntry.edit.replaces')}</span>
          <select value={extra.replaces ?? ''} data-replaces="" onChange={(e) => onChange({ ...extra, replaces: e.target.value === '' ? null : e.target.value })}>
            <option value="">{t('groupEntry.edit.replacesNone')}</option>
            {olds.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
          </select>
          {extra.replaces !== null && <span className="ge-who">{t('groupEntry.edit.replacesSay')}</span>}
        </label>
      )}
      <details className="gs-details ge-why" open={extra.when !== null || extra.until !== null}>
        <summary><Icon name="next" />{t('groupEntry.edit.more')}</summary>
        {field.isRequired && about === null && (
          <label className="wk-check">
            <input type="checkbox" checked={extra.when === 'minor'} onChange={(e) => onChange({ ...extra, when: e.target.checked ? 'minor' : null })} />
            <span>{t('groupEntry.edit.minor')}</span>
          </label>
        )}
        <label className="wk-field ge-until">
          <span>{t('groupEntry.edit.until')}</span>
          <input type="date" value={typeof extra.until === 'string' ? extra.until : ''} onChange={(e) => onChange({ ...extra, until: e.target.value === '' ? null : e.target.value })} />
        </label>
      </details>
      {removing ? (
        <div className="ge-removing">
          <p>{t(line.published ? 'groupEntry.edit.removeAsked' : 'groupEntry.edit.removeNew', { what: label })}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={onRemove}>{t('groupEntry.edit.remove')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setRemoving(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      ) : (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn" disabled={busy} onClick={onEdit}>{t('groupEntry.edit.change')}</button>
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setRemoving(true)}>{t('groupEntry.edit.remove')}</button>
        </div>
      )}
    </li>
  );
}
