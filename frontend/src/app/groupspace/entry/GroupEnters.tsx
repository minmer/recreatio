/**
 * A WHOLE GROUP ENTERS (0170, GROUP-RULES.md section 6): whoever leads a small group opens the link of the large one, chooses "my group",
 * reads what is asked about the group and what its members will be asked, answers the first and sends it. One link, one page.
 *
 * In come those who lead the small group, with the role they lead it with; the page says how many that is. The members do not: they are asked
 * at the entrance of their own group (`ForMembers.tsx`), and until they send something themselves the large group knows nothing about them.
 */

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { loadAreas, type AreaRow } from '../../areas/area';
import { useT } from '../../core/i18n';
import type { Ring, SealedRole } from '../../core/keys';
import { loadMe, type Me } from '../../core/me';
import { forgetKeys } from '../../core/ringOf';
import type { Who } from '../../core/session';
import type { LinkInfo } from '../../links/linkAccess';
import { createCommonRole } from '../../roles/commonRole';
import { Loading } from '../../ui/Loading';
import { splitPath } from '../../ui/pathName';
import { entrancePath } from '../arrange';
import { same } from '../caller';
import { enter, leaveGroup, shownName, writeName } from './enter';
import { EnterForm } from './EnterPage';
import { bestRole, GROUPS_PAGE, ledGroups, loadOurs, type Ours } from './groups';
import { loadDescription, sideOf, type Entrance } from './model';
import { Overview } from './Overview';
import { asksMembers } from './Sides';

const nameOf = (a: AreaRow): string => splitPath(a.name).last;

export function GroupEnters({ whole, me, who, link, alone, personIn, onIn, below }: {
  /** The whole description of the large group. */
  readonly whole: Entrance;
  readonly me: Me;
  readonly who: Who;
  readonly link: { readonly token: string; readonly info: LinkInfo } | null;
  /** What somebody sees who enters for themselves; `null`: only whole groups enter here, or this person is in. */
  readonly alone: ReactNode;
  readonly personIn: boolean;
  readonly onIn: () => void;
  readonly below?: ReactNode;
}) {
  const t = useT();
  const [led, setLed] = useState<readonly AreaRow[] | null>(null);
  const [as, setAs] = useState<'me' | 'group' | null>(null);
  const [pick, setPick] = useState<string | null>(null);
  const inside = useRef(onIn);
  useEffect(() => { inside.current = onIn; });
  useEffect(() => {
    let live = true;
    loadAreas().then(({ areas }) => { if (live) setLed(ledGroups(areas, whole.areaId)); }, () => { if (live) setLed([]); });
    return () => { live = false; };
  }, [whole.areaId]);

  const nothingLed = led !== null && led.length === 0;
  /* In already, and no group to bring along: this page has nothing to say. */
  const done = personIn && nothingLed;
  useEffect(() => { if (done) inside.current(); }, [done]);

  if (led === null || done) return <Loading lines={4} />;
  if (nothingLed) {
    return whole.who === 'both' ? <>{alone}</> : (
      <div className="ge-enter" data-entry-no-group="">
        <p className="gs-note" role="status">{t('groupGoing.enter.noGroup')}</p>
        <Overview description={sideOf(whole, 'group')} title={t('groupGoing.enter.aboutGroup')} />
      </div>
    );
  }
  const coming = whole.who === 'groups' ? 'group' : as ?? (personIn ? 'group' : 'me');
  const small = led.find((a) => a.areaId === pick) ?? led[0]!;
  return (
    <div className="ge-enter" data-entry-coming={coming}>
      {whole.who === 'both' && (
        <fieldset className="ge-coming">
          <legend>{t('groupGoing.enter.who')}</legend>
          {(['me', 'group'] as const).map((one) => (
            <label key={one} className="wk-check"><input type="radio" name="coming" checked={coming === one} data-coming={one} onChange={() => setAs(one)} /><span>{t(`groupGoing.enter.as.${one}`)}</span></label>
          ))}
        </fieldset>
      )}
      {coming === 'me' ? (personIn ? (
        <><p className="gs-note" role="status">{t('groupGoing.enter.youAreIn')}</p>
          <div className="wk-actions"><button type="button" className="wk-btn" data-entry-open="" onClick={onIn}>{t('groupGoing.enter.open')}</button></div></>
      ) : alone) : (
        <>
          {led.length > 1 && (
            <label className="wk-field ge-which"><span>{t('groupGoing.enter.which')}</span>
              <select value={small.areaId} data-entry-which="" onChange={(e) => setPick(e.target.value)}>{led.map((a) => <option key={a.areaId} value={a.areaId}>{nameOf(a)}</option>)}</select>
            </label>
          )}
          <OneGroup key={small.areaId} whole={whole} small={small} me={me} who={who} link={link} onIn={onIn} below={below} />
        </>
      )}
    </div>
  );
}

function OneGroup({ whole, small, me, who, link, onIn, below }: {
  readonly whole: Entrance; readonly small: AreaRow; readonly me: Me; readonly who: Who;
  readonly link: { readonly token: string; readonly info: LinkInfo } | null; readonly onIn: () => void; readonly below?: ReactNode;
}) {
  const t = useT();
  const group = nameOf(small);
  const [ours, setOurs] = useState<Ours | 'failed' | null>(null);
  const [failed, setFailed] = useState(false);
  const [turn, setTurn] = useState(0);
  /* The role made on this page, should sending it fail the first time: not a second one. */
  const [latest, setLatest] = useState(whole);
  const made = useRef<{ readonly ring: Ring; readonly role: SealedRole } | null>(null);
  const look = useCallback(() => loadOurs(small.areaId).then(setOurs, () => setOurs('failed')), [small.areaId]);
  useEffect(() => { void look(); }, [look, turn]);

  const best = useMemo(() => (ours === null || ours === 'failed' ? null : bestRole(ours.roles, (id) => me.ring.maySign(id) && me.roles.some((r) => same(r.id, id)))), [ours, me]);
  if (ours === null) return <Loading lines={4} />;
  if (ours === 'failed') return <p className="wk-error" role="alert">{t('groupEntry.failed')}</p>;

  const page = `${entrancePath(small.areaId)}/${GROUPS_PAGE}`;
  const there = ours.going.find((g) => same(g.areaId, whole.areaId) && g.endedAt === null);
  if (there?.letIn === true) {
    return (
      <div className="ge-enter" data-entry-group-in={small.areaId}>
        <div className="gs-note" role="status">
          <p>{t('groupGoing.enter.isIn', { group })}</p>
          <p>{there.asks.length > 0 ? t('groupGoing.enter.nowMembers', { group }) : t('groupGoing.nothing')}</p>
        </div>
        <div className="wk-actions">
          <a className="wk-btn" href={page} data-entry-our-page="">{t('groupGoing.enter.toOurs', { group })}</a>
          <button type="button" className="wk-btn wk-btn-line" data-entry-open="" onClick={onIn}>{t('groupGoing.enter.open')}</button>
        </div>
      </div>
    );
  }
  if (there !== undefined) {
    return (
      <div className="ge-enter" data-entry-group-waiting={small.areaId}>
        <p className="gs-note" role="status">{t('groupGoing.enter.waiting', { group })}</p>
        {there.mine && (
          <p><button type="button" className="wk-link-btn" data-entry-withdraw="" onClick={() => {
            setFailed(false);
            void leaveGroup({ kind: 'account', ring: me.ring }, whole.areaId, { registrationId: there.entryId }).then(() => setTurn((n) => n + 1), () => setFailed(true));
          }}>{t('groupEntry.mine.withdraw')}</button></p>
        )}
        {failed && <p className="wk-error" role="alert">{t('groupEntry.failed')}</p>}
      </div>
    );
  }

  const leading = async (): Promise<{ readonly ring: Ring; readonly role: SealedRole }> => {
    const role = best === null ? undefined : me.roles.find((r) => same(r.id, best.roleId));
    if (role !== undefined) return { ring: me.ring, role };
    if (made.current === null) {
      const one = await createCommonRole(me.ring, me.person, { name: t('groupGoing.enter.roleName', { group }), areas: [{ areaId: small.areaId, capability: 'admin' }] });
      made.current = { ring: one.ring, role: one.ring.roleOf(one.roleId)! };
    }
    return made.current;
  };

  return (
    <EnterForm first={sideOf(whole, 'group')} name={group} agreeWords="groupGoing.enter.agree"
      button={t(link === null ? 'groupEntry.enter.ask' : 'groupGoing.enter.go', { group })}
      again={async () => { const now = await loadDescription(whole.areaId); setLatest(now); return sideOf(now, 'group'); }}
      send={async (d, place, answers, agreed) => {
        const { ring, role } = await leading();
        return enter(d, place, answers, agreed, { ...(link === null ? { kind: 'ask' } : { kind: 'link', token: link.token, info: link.info }), person: { ring, role, groupId: small.areaId } });
      }}
      onDone={async ({ state, answers }, agreed, d) => {
        forgetKeys();
        const name = state === 'in' && agreed ? shownName(d.entries, answers) : null;
        if (name !== null) {
          const { role } = await leading();
          await loadMe(who).then((now) => (now === null ? undefined : writeName({ kind: 'account', ring: now.ring }, whole.areaId, { registrationId: '', roleId: role.id }, name))).catch(() => undefined);
        }
        await look();
      }}
      head={(d) => (
        <>
          <section className="ge" data-entry-along={best?.people ?? 1}>
            <h2 className="ge-title">{t('groupGoing.enter.along')}</h2>
            <p className="gs-say">{best === null ? t(ours.roles.some((r) => r.open) ? 'groupGoing.enter.alongOpen' : 'groupGoing.enter.alongYou', { group }) : t('groupGoing.enter.alongLeaders', { group, count: best.people })}</p>
            <p className="gs-say">{t('groupGoing.enter.notMembers')}</p>
          </section>
          <Overview description={d} title={t('groupGoing.enter.aboutGroup')} clause={false} />
          <Overview description={sideOf(latest, 'member')} member title={t('groupGoing.enter.aboutMembers')} nothing={t('groupGoing.nothing')} />
          {asksMembers(latest) && <p className="ge-who">{t('groupGoing.enter.themselves')}</p>}
        </>
      )}>
      {link === null && <p className="gs-say">{t('groupEntry.enter.askLede')}</p>}
      {below}
    </EnterForm>
  );
}
