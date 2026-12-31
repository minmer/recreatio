/**
 * „WHO READS THIS" AT A THING (package 6, joint 7) — the one line, and behind „Why?" the chain (person, role, group,
 * since when, given by whom) and the question the other way round: „Can she read this?".
 *
 * Three taps: the line says who; „Why?" opens the chain; a name in „Can … read this?" says yes because …, or no
 * because … is missing. The facts come from `whoReads.ts`; nothing here decides anything of its own.
 */

import { useEffect, useId, useMemo, useState } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { Icon } from '../ui/icons';
import { filterPeople, keptPeople, peopleHere, peopleNow, type PeopleRow } from './peopleList';
import { PersonName } from './PersonName';
import { personRef, type PersonRef } from './refs';
import { besideWords, canRead, readersChain, readersWords, verdictWords, whoReads, wordsText, type ReaderFacts, type ReaderMember } from './whoReads';

/** The line, and on request why. `areaId`: the group the thing lies in. */
export function WhoReads({ areaId, label }: { areaId: string; label?: string }) {
  const t = useT();
  const [facts, setFacts] = useState<ReaderFacts | null | 'failed'>(null);

  useEffect(() => {
    let live = true;
    setFacts(null);
    whoReads(areaId).then((f) => { if (live) setFacts(f); }, () => { if (live) setFacts('failed'); });
    return () => { live = false; };
  }, [areaId]);

  if (facts === null) return <p className="wk-who-reads wk-side-quiet" data-who-reads={areaId}>{t('whoReads.loading')}</p>;
  if (facts === 'failed') return <p className="wk-who-reads wk-side-quiet" data-who-reads={areaId}>{t('whoReads.failed')}</p>;

  return (
    <div className="wk-who-reads" data-who-reads={areaId}>
      <p className="wk-who-reads-line">
        <Icon name="eye" />
        <span>{label !== undefined && <span className="wk-side-quiet">{label} </span>}{wordsText(readersWords(facts), t)}{besideWords(facts, t).map((one) => <span key={one} data-who-beside="">{'. '}{one.replace(/\.$/, '')}</span>)}</span>
      </p>
      {!facts.personal && (
        <details className="wk-fold wk-who-why" data-who-why="">
          <summary>{t('whoReads.why')}</summary>
          <Chain facts={facts} />
          <Ask facts={facts} />
        </details>
      )}
    </div>
  );
}

const how = (m: ReaderMember): string => `whoReads.how.${m.how}`;

function Chain({ facts }: { facts: ReaderFacts }) {
  const t = useT();
  const rows = readersChain(facts, t.lang);
  const day = (iso: string) => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang);
  const name = facts.name ?? t('whoReads.thisGroup');
  if (facts.members === null && facts.open === 'none') return <p className="wk-side-quiet">{t('whoReads.chain.notLoaded')}</p>;

  return (
    <>
      <ul className="wk-side-list wk-who-chain">
        {rows.map((row) => {
          if (row.kind === 'public') {
            return <li key="public" data-chain="public"><span className="wk-side-main">{t(row.waiting ? 'whoReads.chain.publicSoon' : 'whoReads.chain.public', { name })}</span></li>;
          }
          if (row.kind === 'seats') {
            return <li key="seats" data-chain="seats"><span className="wk-side-main">{t(row.reads ? 'whoReads.chain.seatsRead' : 'whoReads.chain.seatsOwn', { count: row.count })}</span></li>;
          }
          const m = row.member;
          const when = m.since === null ? null : m.byName === null ? t('whoReads.chain.since', { date: day(m.since) }) : t('whoReads.chain.sinceBy', { date: day(m.since), by: m.byName });
          return (
            <li key={m.id} data-chain={m.kind} data-member={m.id}>
              <span className="wk-side-main">
                {m.kind === 'person'
                  ? <PersonName refs={personRef('person', m.id)} hint={{ name: m.name, areaId: facts.areaId }}>{m.you ? t('whoReads.chain.you') : m.name ?? t('whoReads.chain.hiddenPerson')}</PersonName>
                  : <>{m.name ?? t('whoReads.chain.aRole')} <span className="wk-side-quiet">{t(m.you ? 'whoReads.chain.roleYours' : 'whoReads.chain.roleWord')}</span></>}
              </span>
              <span className="wk-side-quiet">{t(how(m))}{when === null ? '' : ` · ${when}`}</span>
              {m.kind === 'role' && <Holders member={m} areaId={facts.areaId} />}
            </li>
          );
        })}
      </ul>
      {!facts.dates && facts.members !== null && <p className="wk-side-quiet">{t('whoReads.chain.datesLeaders')}</p>}
    </>
  );
}

function Holders({ member, areaId }: { member: ReaderMember; areaId: string }) {
  const t = useT();
  if (member.holders === null) return <p className="wk-side-quiet wk-who-holders">{t('whoReads.chain.holdersHidden')}</p>;
  if (member.holders.length === 0) return <p className="wk-side-quiet wk-who-holders">{t('whoReads.chain.holdersNone')}</p>;
  return (
    <p className="wk-side-quiet wk-who-holders">
      {t('whoReads.chain.holders', { count: member.holders.length })}{' '}
      {member.holders.map((h, i) => (
        <span key={h.id}>
          {i > 0 ? ', ' : ''}
          {h.kind === 'person'
            ? <PersonName refs={personRef('person', h.id)} hint={{ name: h.name, areaId }}>{h.you ? t('whoReads.chain.you') : h.name ?? t('whoReads.chain.hiddenPerson')}</PersonName>
            : h.kind === 'link' ? t('whoReads.chain.byLink') : h.name ?? t('whoReads.chain.aRole')}
        </span>
      ))}
    </p>
  );
}

interface Candidate { key: string; name: string; refs: readonly PersonRef[] }

/** „Can … read this?" — a name from the people this account knows, and the answer. */
function Ask({ facts }: { facts: ReaderFacts }) {
  const t = useT();
  const id = useId();
  const [rows, setRows] = useState<readonly PeopleRow[]>(() => peopleHere()?.rows ?? []);
  const [query, setQuery] = useState('');
  const [chosen, setChosen] = useState<Candidate | null>(null);

  useEffect(() => {
    let live = true;
    if (rows.length === 0) void keptPeople().then((k) => { if (live && k !== null) setRows((had) => (had.length === 0 ? k.rows : had)); });
    void peopleNow().then((l) => { if (live) setRows(l.rows); }).catch(() => undefined);
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* The members with a name stand there too — even if the list of people does not have them. */
  const candidates = useMemo((): Candidate[] => {
    const out = new Map<string, Candidate>();
    for (const r of rows) out.set(r.key, { key: r.key, name: r.name, refs: r.refs });
    for (const m of facts.members ?? []) {
      const ref = m.kind === 'person' ? personRef('person', m.id) : null;
      if (ref !== null && m.name !== null && !m.you && !out.has(`person:${m.id}`)) out.set(`person:${m.id}`, { key: `person:${m.id}`, name: m.name, refs: [ref] });
    }
    return [...out.values()];
  }, [rows, facts]);

  const shown = query.trim() === '' ? [] : filterPeople(candidates.map((c) => ({ ...c, from: [], areaId: null })), query, new Map(), t.lang).slice(0, 6);
  const verdict = chosen === null ? null : canRead(facts, chosen.refs);

  return (
    <div className="wk-who-ask" data-who-ask="">
      <label className="wk-field" htmlFor={id}>
        <span>{t('whoReads.ask.label')}</span>
        <input id={id} type="search" value={query} autoComplete="off" placeholder={t('whoReads.ask.placeholder')}
          onChange={(e) => { setQuery(e.target.value); setChosen(null); }} data-who-ask-input="" />
      </label>
      {shown.length > 0 && chosen === null && (
        <ul className="wk-who-pick">
          {shown.map((c) => (
            <li key={c.key}><button type="button" className="wk-link-btn" onClick={() => { setChosen(candidates.find((x) => x.key === c.key) ?? null); setQuery(c.name); }} data-who-pick={c.key}>{c.name}</button></li>
          ))}
        </ul>
      )}
      {query.trim() !== '' && shown.length === 0 && chosen === null && <p className="wk-side-quiet">{t('whoReads.ask.nobody')}</p>}
      {verdict !== null && chosen !== null && (
        <p className={`wk-who-verdict is-${verdict.answer}`} role="status" data-verdict={verdict.answer}>
          {[wordsText(verdictWords(verdict, facts, chosen.name), t), ...(verdict.answer === 'yes' ? [] : besideWords(facts, t))].join(' ')}
        </p>
      )}
    </div>
  );
}
