/**
 * THE ONE DIALOG FOR LINKS THAT LET SOMEBODY IN (documentation/recreatio, plan no. 4): every place that makes one opens this.
 *
 * <b>First for whom</b>; from that follow how long, for how many and with which right (`shareRules.ts`). One sentence says what will
 * happen, and behind it everything can be changed, each time.
 *
 * <b>Public things need no link</b>: then the address stands here. <b>"Everybody who gets it" opens a group to nobody</b> where people can
 * ask to be let in: the address leads to the entrance, and whoever leads the group lets each person in by name (`groupspace/ask.ts`).
 *
 * A place says what the link opens (`ShareTarget`), and where it knows better, for whom to begin (`whom`), whom to offer (`only`), the
 * longest time (`most`) or how the link is made (`make`). It gets back what was made, never the terms: those belong here.
 */

import { useEffect, useMemo, useState } from 'react';

import type { AreaRow } from '../areas/area';
import { rich, useT } from '../core/i18n';
import type { Ring, SealedRole } from '../core/keys';
import { forgetKeys, keysFor } from '../core/ringOf';
import { WorkspaceError, whoNow } from '../core/session';
import type { Asking } from '../groupspace/ask';
import { useAsksFirst } from '../groupspace/entry/onlyAdmins';
import { createCommonRole, draftProblem, reachWords, type GivableRole, type NewRoleDraft } from '../roles/commonRole';
import { CommonRoleChoice, EMPTY_DRAFT, NEW_ROLE, useGivableRoles } from '../roles/CommonRoleField';
import { selfOf } from '../roles/roles';
import { viewPath } from '../routes';
import { ask } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { Loading } from '../ui/Loading';
import { Modal } from '../ui/Modal';
import { Segment } from '../ui/Segment';
import { areasNow, invalidate } from '../workspace/viewData';
import { AimField, useAimChoices } from './AimField';
import { aimOf, createLink, revokeLink, type LinkLevel } from './linkAccess';
import { LinkShare } from './LinkShare';
import { comersFor, fitTerms, termsBody, termsFor, termsWords, whomsFor, type ForWhom, type LinkTerms, type TermsCase } from './shareRules';
import { EndField, TermsFold, UsesField } from './ShareTerms';

export interface ShareTarget {
  /** What it is called — the link is called the same. Empty: a link for whatever is chosen in the dialog. */
  readonly title: string;
  /** Where the link leads (the way behind `#/`); `null`: to the first page of the link. */
  readonly aim: string | null;
  /** The groups it needs access to. */
  readonly areaIds: readonly string[];
  /** Everybody may read it: the address is enough. */
  readonly open?: boolean;
  /** The place knows as whom somebody comes in; then nothing is asked about it. */
  readonly as?: { readonly roleId: string; readonly name: string; readonly level: LinkLevel; readonly lead?: boolean };
}

export interface MadeLink { readonly url: string; readonly invitationId: string; readonly token?: string }

interface ShareProps {
  readonly target: ShareTarget;
  /** Chosen at the beginning; without it the dialog asks first. */
  readonly whom?: ForWhom;
  /** Only these can be chosen here. */
  readonly only?: readonly ForWhom[];
  /** The longest time a template names, in days. */
  readonly most?: number;
  /** What else happens, before the button. */
  readonly note?: string;
  /** This place makes the link itself, with these terms. */
  readonly make?: (terms: LinkTerms) => Promise<MadeLink>;
  readonly onMade?: (made: MadeLink) => void;
}

/** The longest name of a link the service takes is longer; this is what one can read. */
const NAME_MAX = 120;

const addressOf = (aim: string | null) => `${window.location.origin}${window.location.pathname}#/${aim ?? ''}`;

export function ShareButton({ label, className = 'wk-btn wk-btn-quiet', onClosed, disabled = false, ...rest }: ShareProps & {
  readonly label?: string;
  readonly className?: string;
  readonly disabled?: boolean;
  /** The dialog is closed again; `made`: a link was made in it. */
  readonly onClosed?: (made: boolean) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [made, setMade] = useState(false);
  return (
    <>
      <button type="button" className={className} disabled={disabled} data-share={rest.target.as?.roleId ?? ''} onClick={() => { setMade(false); setOpen(true); }}>
        {className.includes('wk-btn') && <Icon name="share" />}{label ?? t('common.share')}
      </button>
      {open && <ShareDialog {...rest} onMade={(m) => { setMade(true); rest.onMade?.(m); }} onClose={() => { setOpen(false); onClosed?.(made); }} />}
    </>
  );
}

interface Keys { readonly ring: Ring | null; readonly self: SealedRole | null }
interface Result { readonly url: string; readonly says: string; readonly once: boolean; readonly byName: boolean; readonly end: () => Promise<void> }

const lower = (id: string) => id.toLowerCase();

/** The one group this link is for, if people may ask there — `undefined`: not known yet; `null`: no asking here. */
function useAsking(areaId: string | null): Asking | null | undefined {
  const [asking, setAsking] = useState<Asking | null | undefined>(areaId === null ? null : undefined);
  useEffect(() => {
    if (areaId === null) { setAsking(null); return undefined; }
    let alive = true;
    setAsking(undefined);
    void import('../groupspace/ask').then((m) => m.askingOf(areaId)).then((found) => { if (alive) setAsking(found.lost === true ? null : found); }, () => { if (alive) setAsking(null); });
    return () => { alive = false; };
  }, [areaId]);
  return asking;
}

export function ShareDialog({ target, whom: begin, only, most, note, make, onMade, onClose }: ShareProps & { readonly onClose: () => void }) {
  const t = useT();
  const [keys, setKeys] = useState<Keys | null>(null);
  const [areas, setAreas] = useState<readonly AreaRow[] | null>(null);
  const [whom, setWhom] = useState<ForWhom | null>(begin ?? (only?.length === 1 ? only[0]! : null));
  const [changed, setChanged] = useState<LinkTerms | null>(null);
  const [level, setLevel] = useState<'read' | 'write'>('read');
  const [comer, setComer] = useState<string | null>(null);
  /* Chosen exactly, one by one: which rights, new ones too. */
  const [picked, setPicked] = useState<ReadonlyMap<string, boolean> | null>(null);
  const [draft, setDraft] = useState<NewRoleDraft>(EMPTY_DRAFT);
  const [label, setLabel] = useState(target.title);
  const [aimText, setAimText] = useState(target.aim ?? '');
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [made, setMade] = useState<Result | null>(null);
  const [round, setRound] = useState(0);

  const open = target.open === true && target.areaIds.length === 0;
  const fixed = target.as !== undefined || make !== undefined;
  /** Nothing is given: what the link opens is chosen here. */
  const free = !open && !fixed && target.areaIds.length === 0;
  const exact = free || picked !== null;

  useEffect(() => {
    if (open) return undefined;
    let alive = true;
    const who = whoNow();
    void (who === null ? Promise.resolve<Keys>({ ring: null, self: null }) : keysFor(who).then(({ ring, graph }) => ({ ring, self: selfOf(graph) })))
      .then((found) => { if (alive) setKeys(found); }, () => { if (alive) setKeys({ ring: null, self: null }); });
    void areasNow().then((found) => { if (alive) setAreas(found); }, () => { if (alive) setAreas([]); });
    return () => { alive = false; };
  }, [open, round]);

  const { roles, failed: rolesFailed } = useGivableRoles(fixed ? null : keys?.ring ?? null);
  /* Without a ring the hook says "none" at once; that is not an answer yet. */
  const [asked, setAsked] = useState(false);
  useEffect(() => { if (keys?.ring != null && roles === null) setAsked(true); }, [keys, roles]);
  const rolesReady = fixed || (keys !== null && roles !== null && (keys.ring === null || asked));

  const mine = target.areaIds.map((id) => areas?.find((a) => lower(a.areaId) === lower(id)));
  const mayAdmit = areas === null || mine.every((a) => a?.mayCertify === true);
  const mayWrite = mine.length > 0 && mine.every((a) => a?.myLevel === 'write' || a?.myLevel === 'admin');
  const asking = useAsking(!open && !fixed && target.areaIds.length === 1 && areas !== null && mayAdmit ? target.areaIds[0]! : null);
  const mayAsk = asking != null && (asking.open || asking.controller);

  const comers = useMemo(() => comersFor(roles ?? [], target.areaIds, level), [roles, target.areaIds, level]);
  const comerNow = comer !== null && (comer === NEW_ROLE || comers.list.some((r) => r.roleId === comer)) ? comer
    : comers.own === 1 ? comers.list[0]!.roleId : comers.own === 0 ? NEW_ROLE : '';
  /* More than one fits, candidates and their parents for instance: only the leader knows which. */

  const exactLevel = (): LinkLevel => {
    const given = picked ?? new Map<string, boolean>();
    if ([...given.values()].some(Boolean)) return 'admin';
    const levels = [...(roles ?? []).filter((r) => given.has(r.roleId)).flatMap((r) => r.areas.map((a) => a.capability)), ...(given.has(NEW_ROLE) ? draft.areas.map((a) => a.capability) : [])];
    return levels.includes('admin') ? 'admin' : levels.includes('write') ? 'write' : 'read';
  };
  const linkLevel: LinkLevel = target.as?.level ?? (make !== undefined ? 'read' : exact ? exactLevel() : level);

  const whoms = whomsFor(linkLevel).filter((w) => only === undefined || only.includes(w));
  const choice = whom !== null && whoms.includes(whom) ? whom : null;
  const of: TermsCase | null = choice === null ? null : { whom: choice, level: linkLevel, mayAsk: mayAsk && !exact, ...(most === undefined ? {} : { most }) };
  const terms = of === null ? null : fitTerms(changed ?? termsFor(of), of);
  const byName = terms?.byName === true;

  const reached = useMemo(() => new Set([
    ...target.areaIds,
    ...(roles ?? []).filter((r) => picked?.has(r.roleId) === true).flatMap((r) => r.areas.map((a) => a.areaId)),
    ...(picked?.has(NEW_ROLE) === true ? draft.areas.map((a) => a.areaId) : [])
  ]), [roles, picked, draft, target.areaIds]);
  /* 0170 — a link to help or to lead past the questions of a group is made by its administrators only. */
  const asksFirst = useAsksFirst(open || areas === null || linkLevel === 'read' ? [] : [...reached].filter((id) => areas.find((a) => lower(a.areaId) === lower(id))?.myLevel !== 'admin'));
  const aimed = aimOf(aimText);

  const chooseExactly = () => {
    setPicked(comerNow === '' ? new Map() : new Map([[comerNow, false]]));
    setDraft({ name: newName(), areas: target.areaIds.map((areaId) => ({ areaId, capability: level })) });
  };
  function newName(): string { return t(level === 'write' ? 'links.make.newWriters' : 'links.make.newReaders', { name: target.title }).slice(0, 80); }

  const blocker = keys !== null && (keys.ring === null || keys.self === null) ? t('links.make.needPassword')
    : !fixed && !free && !mayAdmit && comers.list.length === 0 ? t('links.error.cannotAdmit')
    : byName ? null
    : asksFirst && linkLevel !== 'read' ? t('core.session.adminOnly')
    : !exact && !fixed && comerNow === '' ? t('links.make.comePick')
    : exact && !fixed && (picked?.size ?? 0) === 0 ? t('links.make.pickRight')
    : exact && picked?.has(NEW_ROLE) === true ? draftProblem(draft)
    : 'error' in aimed ? aimed.error
    : free && label.trim() === '' ? t('links.make.needName')
    : null;
  const ready = terms !== null && keys !== null && rolesReady && (fixed || free || (areas !== null && asking !== undefined)) && blocker === null;

  const create = async () => {
    if (terms === null || of === null || keys?.ring == null || keys.self === null || 'error' in aimed) return;
    setFailed(null);
    setBusy(t('links.busy.create'));
    try {
      const says = termsWords(t, terms, linkLevel);
      if (terms.byName) {
        const { closeAsking, askingOf, openAsking } = await import('../groupspace/ask');
        const areaId = target.areaIds[0]!, ring = keys.ring;
        if (asking?.open !== true) await openAsking({ areaId, me: { ring } }, asking!);
        invalidate();
        setMade({ url: addressOf(`moje/${encodeURIComponent(areaId)}`), says, once: false, byName: true, end: async () => closeAsking(await askingOf(areaId)) });
        return;
      }
      const link = make !== undefined ? await make(terms) : await letIn(keys.ring, keys.self, terms, aimed.aim);
      forgetKeys();
      invalidate();
      onMade?.(link);
      setMade({ url: link.url, says, once: terms.uses === 1, byName: false, end: async () => {
        /* The keys of before do not know the link yet. */
        const who = whoNow();
        await revokeLink(link.invitationId, false, who === null ? null : (await keysFor(who)).ring);
      } });
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('links.make.failed'));
    } finally {
      setBusy(null);
    }
  };

  const letIn = async (ringNow: Ring, self: SealedRole, what: LinkTerms, aim: string | null): Promise<MadeLink> => {
    let ring = ringNow;
    const chosen = target.as !== undefined ? new Map([[target.as.roleId, target.as.lead === true]]) : exact ? picked! : new Map([[comerNow, false]]);
    const given = [...chosen].filter(([id]) => id !== NEW_ROLE).map(([roleId, lead]) => ({ roleId, lead }));
    if (chosen.has(NEW_ROLE)) {
      const role = await createCommonRole(ring, self, exact ? draft : { name: newName(), areas: target.areaIds.map((areaId) => ({ areaId, capability: level })) }, setBusy);
      ring = role.ring;
      given.push({ roleId: role.roleId, lead: chosen.get(NEW_ROLE) === true });
    }
    return createLink(ring, self, { label: (label.trim() || target.title).slice(0, NAME_MAX), roles: given, aim, ...termsBody(what) }, setBusy);
  };

  const title = target.title === '' ? t('links.make.titleNew') : t('links.make.title', { title: target.title });
  if (open) {
    return (
      <Modal title={title} onClose={onClose}>
        <p>{t('links.make.public')}</p>
        <LinkShare url={addressOf(target.aim)} title={target.title} opens={false} />
      </Modal>
    );
  }
  if (made !== null) {
    return (
      <Modal title={title} onClose={onClose}>
        <Made made={made} name={label.trim() || target.title} areaId={target.areaIds[0] ?? null} onAgain={make === undefined ? () => { setMade(null); setChanged(null); setRound((n) => n + 1); } : undefined} onClose={onClose} />
      </Modal>
    );
  }

  const as = target.as?.name ?? (exact || byName || make !== undefined || comers.list.length > 1 ? null : comers.list.find((r) => r.roleId === comerNow)?.name ?? null);
  const change = { terms: terms!, of: of!, busy: busy !== null, onTerms: setChanged };
  return (
    <Modal title={title} onClose={busy === null ? onClose : () => undefined}>
      <form className="wk-form wk-share" data-share-dialog={choice ?? ''} onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); if (ready && busy === null) void create(); }}>
        {whoms.length > 1 && (
          <fieldset className="wk-whom" disabled={busy !== null}>
            <legend>{t('links.make.forWhom')}</legend>
            {whoms.map((w) => (
              <label key={w} className={w === choice ? 'is-on' : undefined}>
                <input type="radio" name="link-whom" value={w} checked={w === choice} data-link-whom={w} onChange={() => { setWhom(w); setChanged(null); }} />
                <span><strong>{t(`links.make.whom.${w}.name`)}</strong><span className="wk-hint">{t(`links.make.whom.${w}.says`)}</span></span>
              </label>
            ))}
          </fieldset>
        )}
        {note !== undefined && <p>{note}</p>}
        {choice !== null && terms !== null && (!rolesReady || areas === null || (asking === undefined && !fixed && !free) ? <Loading /> : (
          <>
            {free && (
              <>
                <label className="wk-field">
                  <span>{t('links.make.name')}</span>
                  <input value={label} maxLength={NAME_MAX} autoComplete="off" placeholder={t('links.make.namePlaceholder')} data-link-name="" onChange={(e) => setLabel(e.target.value)} />
                </label>
                <Rights roles={roles} failed={rolesFailed} areas={areas} picked={picked ?? new Map()} onPicked={setPicked} draft={draft} onDraft={setDraft} busy={busy !== null} />
              </>
            )}
            {!byName && choice === 'group' && <EndField {...change} />}
            {!byName && !exact && !fixed && comers.list.length > 1 && <Comer list={comers.list} now={comerNow} busy={busy !== null} onPick={setComer} />}
            {as !== null && as !== '' && <p data-link-as="">{rich(t('links.make.as', { name: as }), { b: (s, k) => <strong key={k}>{s}</strong> })}</p>}
            <TermsFold says={termsWords(t, terms, linkLevel)}>
              {mayAsk && !exact && (
                <label className="wk-check">
                  <input type="checkbox" checked={byName} disabled={busy !== null} data-link-by-name="" onChange={(e) => setChanged({ ...terms, byName: e.target.checked })} />
                  <span>{t('links.make.byName')}</span>
                </label>
              )}
              {!byName && (
                <>
                  {!fixed && !exact && mayWrite && (
                    <div className="wk-field">
                      <span>{t('links.make.may')}</span>
                      <Segment now={level} busy={busy !== null} onPick={setLevel} options={[{ value: 'read', label: t('links.make.mayRead') }, { value: 'write', label: t('links.make.mayWrite') }]} />
                      {level === 'read' && <span className="wk-hint">{t('links.make.chatHint')}</span>}
                    </div>
                  )}
                  {choice !== 'group' && <EndField {...change} />}
                  <UsesField {...change} />
                  {!free && make === undefined && (
                    <label className="wk-field">
                      <span>{t('links.make.name')}</span>
                      <input value={label} maxLength={NAME_MAX} autoComplete="off" data-link-name="" onChange={(e) => setLabel(e.target.value)} />
                    </label>
                  )}
                  {make === undefined && <Aim value={aimText} onChange={setAimText} areaIds={reached} />}
                  {!fixed && !free && (picked === null
                    ? <button type="button" className="wk-link-btn" disabled={busy !== null} data-link-exact="" onClick={chooseExactly}>{t('links.make.exactly')}</button>
                    : <Rights roles={roles} failed={rolesFailed} areas={areas} focusAreaId={target.areaIds[0]} picked={picked} onPicked={setPicked} draft={draft} onDraft={setDraft} busy={busy !== null} />)}
                </>
              )}
            </TermsFold>
            {choice === 'all' && !byName && <p className="wk-warn" data-link-warn="">{t(linkLevel === 'read' ? 'links.make.allReads' : 'links.make.allWrites')}</p>}
            {linkLevel === 'admin' && <p className="wk-warn" data-link-warn-leads="">{t('links.make.leads')}</p>}
          </>
        ))}
        {choice !== null && blocker !== null && (byName || comerNow !== '' || exact || fixed) && <p className="wk-blocker">{blocker}</p>}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        {busy !== null && <p className="wk-working" role="status">{busy}</p>}
        <div className="wk-actions">
          <button type="submit" className="wk-btn" disabled={busy !== null || !ready} data-link-create="">{t(byName ? 'links.make.showAddress' : 'links.make.create')}</button>
          <button type="button" className="wk-link-btn" disabled={busy !== null} onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </form>
    </Modal>
  );
}

/** As whom somebody comes in, where a group has more than one way for this right. */
function Comer({ list, now, busy, onPick }: { readonly list: readonly GivableRole[]; readonly now: string; readonly busy: boolean; readonly onPick: (id: string) => void }) {
  const t = useT();
  return (
    <label className="wk-field">
      <span>{t('links.make.comeAs')}</span>
      <select value={now} disabled={busy} data-link-comer="" onChange={(e) => onPick(e.target.value)}>
        {now === '' && <option value="" disabled>{t('links.make.comePick')}</option>}
        {list.map((r) => <option key={r.roleId} value={r.roleId}>{r.areas.length > 1 ? `${r.name} (${reachWords(r.areas)})` : r.name}</option>)}
        <option value={NEW_ROLE}>{t('links.make.comeNew')}</option>
      </select>
    </label>
  );
}

function Rights(props: {
  readonly roles: readonly GivableRole[] | null; readonly failed: string | null; readonly areas: readonly AreaRow[]; readonly focusAreaId?: string; readonly busy: boolean;
  readonly picked: ReadonlyMap<string, boolean>; readonly onPicked: (next: ReadonlyMap<string, boolean>) => void; readonly draft: NewRoleDraft; readonly onDraft: (next: NewRoleDraft) => void;
}) {
  const t = useT();
  return <CommonRoleChoice {...props} many leadLabel={t('links.make.lead')} />;
}

function Aim({ value, onChange, areaIds }: { readonly value: string; readonly onChange: (next: string) => void; readonly areaIds: ReadonlySet<string> }) {
  return <AimField value={value} onChange={onChange} choices={useAimChoices(areaIds)} />;
}

function Made({ made, name, areaId, onAgain, onClose }: { readonly made: Result; readonly name: string; readonly areaId: string | null; readonly onAgain?: () => void; readonly onClose: () => void }) {
  const t = useT();
  const [ended, setEnded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const end = () => void ask({ title: t(made.byName ? 'links.make.endAskNames' : 'links.make.endAsk'), body: made.byName ? undefined : t('links.make.endSays'), confirm: t(made.byName ? 'links.make.endNames' : 'links.make.end'), danger: true }).then(async (yes) => {
    if (!yes) return;
    setBusy(true);
    setFailed(null);
    try { await made.end(); invalidate(); setEnded(true); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('links.make.endFailed')); } finally { setBusy(false); }
  });
  return (
    <div className="wk-form wk-share" data-link-made={ended ? 'ended' : 'works'}>
      {ended ? <p className="wk-done" role="status">{t('links.make.ended')}</p> : (
        <>
          <p className="wk-done" role="status">{t(made.byName ? 'links.make.readyNames' : 'links.make.ready')} {made.says}</p>
          <LinkShare url={made.url} title={name} says={made.byName ? t('links.make.paperNames') : made.says} opens={!made.byName} />
          <p className="wk-hint">
            {made.once && `${t('links.make.onceSays')} `}
            {made.byName ? t('links.make.endWhereNames')
              : rich(t('links.make.endWhere'), { a: (s, k) => <a key={k} className="wk-link" href={areaId === null ? viewPath('areas') : viewPath('areas', areaId, 'dostep')} onClick={onClose}>{s}</a> })}{' '}
            <button type="button" className="wk-link-btn" disabled={busy} data-link-end="" onClick={end}>{t(made.byName ? 'links.make.endNames' : 'links.make.end')}</button>
          </p>
        </>
      )}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={busy} data-link-done="" onClick={onClose}>{t('common.done')}</button>
        {onAgain !== undefined && <button type="button" className="wk-link-btn" disabled={busy} data-link-again="" onClick={onAgain}>{t('links.make.again')}</button>}
      </div>
    </div>
  );
}
