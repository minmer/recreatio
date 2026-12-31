/**
 * 0170 — GROUPS IN A GROUP, at the entrance (package E): this group goes to another one, or other groups are here. `EntrancePage.tsx` puts it
 * on the first page behind everything of the group itself.
 *
 * Most groups go nowhere, and for them nothing may get slower: it asks only when the page is there and the browser has nothing else to do,
 * and not at all where the service does not know groups in groups.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { entrancePath } from '../arrange';
import type { Caller } from '../caller';
import { dayOf, GROUPS_PAGE, loadGoing, open, quietHere, sentThere, type Going, type Mine } from './groups';
import { entryFeatures, listed } from './model';
import { loadEntryPeople } from './requests';
import './entry.css';

/** `lead`: whoever leads the group or lets people in. `again`: load the entrance once more, quietly. */
export interface GroupSlotProps { readonly caller: Caller; readonly lead: boolean; readonly again: () => void }

/** When everything else is drawn. A browser without a word for that (Safari) waits a moment instead. */
function later(run: () => void): () => void {
  if (typeof window.requestIdleCallback === 'function') { const id = window.requestIdleCallback(run, { timeout: 4000 }); return () => window.cancelIdleCallback(id); }
  const id = window.setTimeout(run, 1200);
  return () => window.clearTimeout(id);
}

export function GroupSlot({ caller, lead }: GroupSlotProps) {
  const t = useT();
  const [mine, setMine] = useState<Mine | null>(null);
  const [here, setHere] = useState(0);
  useEffect(() => {
    let live = true;
    const stop = later(() => {
      void (async () => {
        if (!(await entryFeatures()).enter || !live) return;
        const found = await loadGoing(caller).catch(() => null);
        if (live) setMine(found);
        if (!lead) return;
        const people = await loadEntryPeople(caller.areaId).catch(() => null);
        if (live && people !== null) setHere(people.people.filter((p) => p.group === true && p.letIn).length + (people.through?.left.length ?? 0));
      })().catch(() => undefined);
    });
    return () => { live = false; stop(); };
  }, [caller, lead]);

  const goes = mine !== null && mine.list.going.length + mine.list.ended.length > 0;
  if (!goes && here === 0) return null;
  return (
    <section className="ge-slot" data-group-slot="">
      {goes && <MemberNotice caller={caller} mine={mine} />}
      {(here > 0 || (goes && lead)) && (
        <p className="gs-hint"><a className="wk-link" href={`${entrancePath(caller.areaId)}/${GROUPS_PAGE}`} data-groups-page="">{t(here > 0 ? 'groupGoing.here.title' : 'groupGoing.lead.who')}</a></p>
      )}
    </section>
  );
}

/** Where my group goes and which data the other one asks of me; one way to the page where I decide. */
function MemberNotice({ caller, mine }: { readonly caller: Caller; readonly mine: Mine }) {
  const t = useT();
  const { list, self } = mine;
  const href = `${entrancePath(caller.areaId)}/${GROUPS_PAGE}`;
  /* Whoever has nobody here yet is asked as well: first who they are, then this. */
  const asked = list.going.filter((g) => (self === null ? g.open && g.entries.length > 0 && !quietHere(g) : list.members.some((m) => open(g, m))));
  const calm = list.going.filter((g) => !asked.includes(g));
  /* It asks nothing (any more), and something still lies there. */
  const stays = calm.filter((g) => g.entries.length === 0 && sentThere(g));
  /* What of mine is there, of those who are asked: only whoever sent nothing reads that nothing went there. */
  const there = (g: Going) => {
    const said = g.mine.filter((m) => open(g, m.memberId));
    return said.some((m) => m.state === 'sent') ? 'stillThere' : said.some((m) => m.state === 'gone') ? 'changed' : 'nothingYet';
  };
  return (
    <>
      {asked.map((g) => (
        <div key={g.entryId} className="gs-note ge-going" data-going-asks={g.entryId}>
          <p><strong>{t('groupGoing.member.goes', { group: g.name })}</strong> {t('groupGoing.member.asksYou', { group: g.name, what: listed(g.entries.map((e) => e.label), t.locale) })}</p>
          <p data-going-there={there(g)}>{t(`groupGoing.member.${there(g)}`)}</p>
          <p className="wk-actions"><a className="wk-btn" href={href} data-going-look="">{t('groupGoing.member.look')}</a></p>
        </div>
      ))}
      {calm.length > 0 && (
        <p className="gs-hint" data-going-calm="">
          {t('groupGoing.member.goesTo', { groups: listed(calm.map((g) => g.name), t.locale), count: calm.length })}{' '}
          {calm.every((g) => g.entries.length === 0) && stays.length === 0 && `${t('groupGoing.nothing')} `}
          {stays.map((g) => <span key={g.entryId} data-going-stays={g.entryId}>{t('groupGoing.member.sentStays', { group: g.name })} </span>)}
          <a className="wk-link" href={href}>{t('groupGoing.member.more')}</a>
        </p>
      )}
      {list.ended.map((g) => (
        <p key={g.entryId} className="gs-hint" data-going-ended={g.entryId}>{t('groupGoing.ended.say', { group: g.name, day: dayOf(g.endedAt, t.locale) })}{g.sent && ` ${t('groupGoing.ended.sent')}`}</p>
      ))}
    </>
  );
}
