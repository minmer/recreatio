/**
 * ORBIS — WHAT A LEARNER KNOWS COMES ALONG FROM THE EARLIER WORLD (`run/brought.ts`): a quiet line over the map, and the comparison of both
 * worlds, tower by tower, before anything is written. One button takes it along, one leaves it; it can be taken back later.
 */

import { useEffect, useState } from 'react';

import { fmtDate, fmtNumber, useT, type T } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { LevelMark } from '../../../ui/LevelMark';
import { Modal } from '../../../ui/Modal';
import { ask } from '../../../ui/dialogs';
import type { CarryChoice, CarryFault, CarryTrial, TrialRow } from '../../run/brought';
import type { Session } from '../../run/session';
import type { Level } from '../../core/types';
import { wordsOf } from '../wordsOf';
import { levelWord } from './Panel';

const MOST = 40;
/** So far away nobody needs a day. */
const YEARS = 3 * 365 * 86_400_000;
const day = (at: number, t: T): string => fmtDate(at, { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
const percent = (share: number, t: T): string => fmtNumber(Math.round(share * 100) / 100, { style: 'percent' }, t.lang);

const Stands = ({ level, share }: { readonly level: Level; readonly share: number }) => {
  const t = useT();
  return (
    <span className="orb-carry-stands">
      <LevelMark level={Math.max(0, level)} label={levelWord(level, t)} />
      <span>{level === -1 ? t('orbisCarry.fallen') : t('orbisCarry.known', { share: percent(share, t) })}</span>
    </span>
  );
};

const Row = ({ row, name, mixed }: { readonly row: TrialRow; readonly name: string; readonly mixed: boolean }) => {
  const t = useT();
  const { falls } = row.after;
  return (
    <tr data-orb-carry={row.tower}>
      <th scope="row">{name}{row.after.level > 0 && falls !== null && <small>{falls > Date.now() + YEARS ? t('orbisCarry.untilLong') : t('orbisCarry.until', { date: day(falls, t) })}</small>}</th>
      <td data-label={t('orbisCarry.head.before')}><Stands {...row.before} /></td>
      {mixed && <td data-label={t('orbisCarry.head.now')}><Stands {...row.now} /></td>}
      <td data-label={t('orbisCarry.head.after')}><Stands {...row.after} /></td>
    </tr>
  );
};

/** What has no place here, by name. Long lists are cut, and it is said. */
const Stays = ({ title, names }: { readonly title: string; readonly names: readonly string[] }) => {
  const t = useT();
  return names.length === 0 ? null : (
    <div>
      <p>{title}</p>
      <ul>{names.slice(0, MOST).map((n, i) => <li key={`${n}${i}`}>{n}</li>)}{names.length > MOST && <li>{t('orbisCarry.more', { count: names.length - MOST })}</li>}</ul>
    </div>
  );
};

function Compared({ trial, session }: { readonly trial: CarryTrial; readonly session: Session }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const { rows, stays } = trial;
  const name = (id: string): string => wordsOf(session.world.towers.get(id)?.title, t.lang, session.world.language);
  const won = rows.filter((r) => r.before.level > 0).length, touched = rows.filter((r) => r.before.level <= 0).length;
  const mixed = rows.some((r) => r.now.level !== 0 || r.now.share > 0);
  /* The conquered ones first, in the order of the world. */
  const sorted = [...rows.filter((r) => r.before.level > 0), ...rows.filter((r) => r.before.level <= 0)];
  const place = (x: { readonly tower: string; readonly name: string }): string => (x.tower === '' ? x.name : t('orbisCarry.place', { name: x.name, tower: x.tower }));
  return (
    <>
      <p>{won > 0 ? t('orbisCarry.won', { count: won }) : t('orbisCarry.noneWon')} {touched > 0 && t('orbisCarry.touched', { count: touched })}</p>
      <p>{t('orbisCarry.same')} {t('orbisCarry.after')}</p>
      {trial.partly && <p className="wk-warn" data-orb-carry-partly="">{t('orbisCarry.partly')}</p>}
      {rows.length > 0 && (
        <table className={`orb-carry-list${mixed ? ' is-mixed' : ''}`}>
          <thead><tr><th scope="col">{t('orbisCarry.head.tower')}</th><th scope="col">{t('orbisCarry.head.before')}</th>{mixed && <th scope="col">{t('orbisCarry.head.now')}</th>}<th scope="col">{t('orbisCarry.head.after')}</th></tr></thead>
          <tbody>{(all ? sorted : sorted.slice(0, MOST)).map((r) => <Row key={r.tower} row={r} name={name(r.tower)} mixed={mixed} />)}</tbody>
        </table>
      )}
      {!all && sorted.length > MOST && <button type="button" className="wk-btn wk-btn-line" onClick={() => setAll(true)}>{t('orbisCarry.showAll', { count: sorted.length })}</button>}
      <section className="orb-carry-stays" data-orb-carry-stays="">
        <h3>{t('orbisCarry.stays.title')}</h3>
        <Stays title={t('orbisCarry.stays.towers', { count: stays.towers.length })} names={stays.towers} />
        <Stays title={t('orbisCarry.stays.groups', { count: stays.groups.length })} names={stays.groups.map(place)} />
        <Stays title={t('orbisCarry.stays.joined', { count: stays.joined.length })} names={stays.joined.map(place)} />
        {stays.rest > 0 && <p data-orb-carry-rest="">{t('orbisCarry.stays.more', { count: stays.rest })}</p>}
        {trial.aside > 0 && <p>{t('orbisCarry.stays.aside', { count: trial.aside })}</p>}
        <p>{t('orbisCarry.stays.rest')}</p>
      </section>
    </>
  );
}

/** Whose it is, in the words of a list, of the line over the map, or as the warning before it is taken. `null`: the learner's own. */
function whose(one: CarryChoice, where: 'from' | 'line' | 'whose', byLink: boolean, t: T): string | null {
  const { kind, name } = one, said = name === null ? '' : { name };
  if (kind === 'me') return where === 'from' ? t('orbisCarry.from.me') : null;
  if (kind === 'browser') return t(where === 'from' ? 'orbisCarry.from.browser' : where === 'line' ? 'orbisCarry.line.unsigned' : byLink ? 'orbisCarry.unsignedLink' : 'orbisCarry.unsigned');
  if (said === '') return t(where === 'from' ? 'orbisCarry.from.linkNoName' : where === 'line' ? 'orbisCarry.line.linkNoName' : 'orbisCarry.whose.linkNoName');
  return kind === 'person' ? t(where === 'from' ? 'orbisCarry.from.person' : where === 'line' ? 'orbisCarry.line.person' : 'orbisCarry.whose.person', said)
    : t(where === 'from' ? 'orbisCarry.from.link' : where === 'line' ? 'orbisCarry.line.link' : 'orbisCarry.whose.link', said);
}

export default function Carry({ session, onClose, again }: { readonly session: Session; readonly onClose: () => void; readonly again?: (() => void) | undefined }) {
  const t = useT();
  const brought = session.brought!;
  const { about, choices, takenAt, notMine } = brought;
  const { line, state } = about, some = choices.some((c) => c.line === line);
  /** Compared once more although it is taken along already. */
  const [more, setMore] = useState<string | null>(null);
  const wanted = some && (state !== 'taken' || more === line);
  const [share, setShare] = useState(0);
  const [trial, setTrial] = useState<CarryTrial | CarryFault | null>(null);
  const [round, setRound] = useState(0);
  useEffect(() => {
    if (!wanted) return undefined;
    let alive = true;
    setTrial(null);
    setShare(0);
    void brought.trial((x) => { if (alive) setShare(x); }).then((got) => { if (alive) setTrial(got); }, () => { if (alive) setTrial('unread'); });
    return () => { alive = false; };
  }, [brought, wanted, line, round]);
  const ready = trial !== null && typeof trial !== 'string' ? trial : null;
  const back = async (): Promise<void> => {
    if (!await ask({ title: t('orbisCarry.back.title'), body: t('orbisCarry.back.text'), confirm: t('orbisCarry.back.do') })) return;
    brought.back();
    onClose();
  };
  return (
    <Modal wide title={t('orbisCarry.title')} onClose={onClose}>
      <div className="orb-carry" data-orb-carry-state={state}>
        {choices.length > 1 && (
          <label className="wk-field">
            <span>{t('orbisCarry.from.title')}</span>
            <select className="wk-input" value={line} onChange={(e) => { setMore(null); setTrial(null); brought.choose(e.target.value); }} data-orb-carry-whose="">
              {choices.map((c) => <option key={c.line} value={c.line}>{whose(c, 'from', brought.byLink, t)}</option>)}
            </select>
          </label>
        )}
        {about.takenAt !== null ? <p role="status">{t('orbisCarry.taken', { date: day(about.takenAt, t) })} {state === 'newer' && t('orbisCarry.newer')}</p> : takenAt !== null && !some && <p role="status">{t('orbisCarry.taken', { date: day(takenAt, t) })}</p>}
        {wanted && trial === null && <p role="status" aria-live="polite">{t('orbisCarry.reading', { share: percent(share, t) })}</p>}
        {typeof trial === 'string' && (
          <p className="wk-warn" role="status">
            {t(trial === 'offline' ? 'orbisCarry.fault.offline' : trial === 'nothing' ? 'orbisCarry.fault.nothing' : 'orbisCarry.fault.unread')}{' '}
            {trial !== 'nothing' && <button type="button" className="wk-link-btn" onClick={() => setRound((n) => n + 1)}>{t('orbisCarry.again')}</button>}
          </p>
        )}
        {wanted && about.kind !== 'me' && <p className="wk-warn" data-orb-carry-unsigned={about.kind}>{whose(about, 'whose', brought.byLink, t)}</p>}
        {ready !== null && <Compared trial={ready} session={session} />}
        <div className="wk-actions orb-carry-do">
          {ready !== null && <button type="button" className="wk-btn" onClick={() => { brought.take(ready); setMore(null); setTrial(null); }} data-orb-carry-take="">{t(about.takenAt === null ? 'orbisCarry.take' : 'orbisCarry.takeAgain')}</button>}
          {some && about.takenAt === null && (about.kind !== 'me' || brought.byLink) && <button type="button" className="wk-btn wk-btn-line" onClick={() => { if (brought.notMe()) again?.(); onClose(); }} data-orb-carry-notme="">{t('orbisCarry.notMe')}</button>}
          {some && about.takenAt === null && <button type="button" className="wk-btn wk-btn-line" onClick={() => { brought.putOff(); onClose(); }} data-orb-carry-later="">{t('orbisCarry.later')}</button>}
          {some && !wanted && <button type="button" className="wk-btn wk-btn-line" onClick={() => setMore(line)}>{t('orbisCarry.compare')}</button>}
          {takenAt !== null && <button type="button" className="wk-btn wk-btn-line" onClick={() => { void back(); }} data-orb-carry-back="">{t('orbisCarry.back.do')}</button>}
        </div>
        {notMine > 0 && <p data-orb-carry-notmine="">{t('orbisCarry.notMine', { count: notMine })} <button type="button" className="wk-link-btn" onClick={() => { if (brought.mineAfterAll()) { again?.(); onClose(); } }}>{t('orbisCarry.mineAfterAll')}</button></p>}
      </div>
    </Modal>
  );
}

/** Over the map, only while there is something to decide. */
export function CarryLine({ session, onOpen, again }: { readonly session: Session; readonly onOpen: () => void; readonly again?: (() => void) | undefined }) {
  const t = useT();
  const { brought } = session;
  if (brought == null || !brought.asks) return null;
  const { about, byLink } = brought;
  return (
    <div className="orb-carry-line" role="status" data-orb-carry-line={brought.state}>
      <Icon name="next" />
      <p>{whose(about, 'line', byLink, t) ?? t(about.state === 'newer' ? 'orbisCarry.line.newer' : 'orbisCarry.line.offer')}</p>
      <button type="button" className="wk-btn" onClick={onOpen}>{t('orbisCarry.line.look')}</button>
      <button type="button" className="wk-btn wk-btn-line" onClick={() => brought.putOff()}>{t('orbisCarry.later')}</button>
      {about.kind !== 'me' && about.takenAt === null && <button type="button" className="wk-btn wk-btn-line" onClick={() => { if (brought.notMe()) again?.(); }} data-orb-carry-line-notme="">{t('orbisCarry.notMe')}</button>}
    </div>
  );
}
