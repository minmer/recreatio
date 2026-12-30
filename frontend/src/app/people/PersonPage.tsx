/**
 * ONE PERSON, EVERYTHING ON ONE PAGE (2026-12-26). First the form entries — each with what is still to do, the answers,
 * every sub-form, the link and the actions, in the office's own panel, so all of it is worked on right here — then the
 * other sections of the person window (`sections.ts`): last contact, notes, contact, groups, appointments,
 * conversations, learning, how they came in.
 *
 * Entries: those of the group, those the service names for the person's link or account, and those in the other forms
 * this account leads with the same full name and number (said on the entry; nothing is connected by it).
 */

import { useEffect, useMemo, useState } from 'react';

import { PersonActions } from '../chat/ContactRuleParts';
import { fmtDate, useT } from '../core/i18n';
import type { Ring } from '../core/keys';
import { loadEntryDesk, officeEntryPath, onDeskChange, type PanelSection } from '../forms/entryDesk';
import { useOfficeRing } from '../forms/entrySubject';
import { EntryDeskPanel } from '../forms/FormPeople';
import { loadModules, type ModuleRow } from '../modules/module';
import { viewPath } from '../routes';
import { Unlock } from '../shell/Unlock';
import { bookingTagClass, bookingTags, progressOf } from '../steps/steps';
import { useKept } from '../workspace/viewData';
import { chatOf, usePairs, usePeopleList, useSeatChats } from './groupLoad';
import { entriesOfPerson, mainForms, type GroupEntry, type GroupPerson } from './peopleGroups';
import { Sections, usePersonInput } from './PersonSheet';
import type { OpenPerson } from './personStore';
import { refKey, refsOfText, type PersonRef } from './refs';
import { personSections, type PersonInput } from './sections';
import { deskEntries } from './sheetData';

interface Nav {
  readonly back: string;
  readonly group: string;
  readonly prev: { readonly name: string; readonly href: string } | null;
  readonly next: { readonly name: string; readonly href: string } | null;
  readonly at: number;
  readonly of: number;
}

/** An entry on this page — `matched`: found by the same name and number only. */
interface Shown extends GroupEntry { readonly matched: boolean }

/** Every entry of this person: the known ones, the service's, then one form after the other. */
function useEntries(known: readonly GroupEntry[], input: PersonInput | null, modules: readonly ModuleRow[], ring: Ring | null | undefined): { entries: readonly Shown[]; looking: number } {
  const pairs = usePairs();
  const [found, setFound] = useState<readonly Shown[]>([]);
  const [looking, setLooking] = useState(0);
  const [stamp, setStamp] = useState(0);
  const forms = useMemo(() => mainForms(modules).map((m) => m.moduleId), [modules]);

  useEffect(() => {
    if (ring == null || input === null) return undefined;
    let live = true;
    void (async () => {
      const { entries } = await deskEntries(input.where).catch(() => ({ entries: [] }));
      const all = new Map<string, Shown>();
      for (const e of [...known, ...entries]) all.set(e.row.s.registrationId, { desk: e.desk, row: e.row, matched: false });
      const sure = [...all.values()];
      if (!live) return;
      setFound(sure);
      const seen = new Set(sure.map((e) => e.desk.formId));
      const rest = forms.filter((id) => !seen.has(id));
      for (const [i, id] of rest.entries()) {
        setLooking(rest.length - i);
        const desk = await loadEntryDesk(id, ring).catch(() => null);
        if (!live) return;
        if (desk === null) continue;
        const more = entriesOfPerson({ refs: input.refs, entries: sure }, desk, pairs).filter((e) => !all.has(e.row.s.registrationId));
        if (more.length === 0) continue;
        for (const e of more) all.set(e.row.s.registrationId, { ...e, matched: true });
        setFound([...all.values()]);
      }
      setLooking(0);
    })();
    return () => { live = false; };
  }, [known, input, forms, ring, pairs, stamp]);

  const watch = [...new Set(found.map((e) => e.desk.formId))].join(',');
  useEffect(() => {
    const offs = (watch === '' ? [] : watch.split(',')).map((id) => onDeskChange(id, () => setStamp((n) => n + 1)));
    return () => { for (const off of offs) off(); };
  }, [watch]);

  return { entries: found.length > 0 ? found : known.map((e) => ({ ...e, matched: false })), looking };
}

/** The office's sections, each a card (the steps bring their own heading). */
const CARDS: readonly { readonly key: string; readonly sections: readonly PanelSection[]; readonly when: (e: GroupEntry) => boolean }[] = [
  { key: 'steps', sections: ['steps'], when: (e) => e.row.states.length > 0 },
  { key: 'answers', sections: ['answers'], when: () => true },
  { key: 'subforms', sections: ['extensions'], when: (e) => (e.desk.info?.extensions.length ?? 0) > 0 },
  { key: 'link', sections: ['areas', 'link', 'actions'], when: () => true }
];

function EntryCards({ entry, ring, person }: { entry: Shown; ring: Ring; person: string }) {
  const t = useT();
  const s = entry.row.s;
  return (
    <section className="wk-person-entry" data-person-entry={s.registrationId}>
      <header className="wk-person-entry-head">
        <h2 className="wk-h2">{entry.desk.module?.name ?? t('people.forms.unnamed')}</h2>
        <span className="wk-side-quiet">{fmtDate(new Date(s.submittedAt), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang)}</span>
        {(s.hidden || s.withdrawnAt !== null) && <span className="wk-tag">{t(s.hidden ? 'formsOffice.people.tagHidden' : 'formsOffice.people.tagWithdrawn')}</span>}
        <a className="wk-link" href={officeEntryPath(entry.desk.formId, s.registrationId)}>{t('people.forms.open')}</a>
        {entry.matched && <span className="wk-side-quiet" data-entry-matched="">{t('peopleGroup.matched', { name: person })}</span>}
      </header>
      <div className="wk-person-cards">
        {CARDS.filter((c) => c.when(entry)).map((c) => (
          <section key={c.key} className="wk-side-section" data-card={c.key}>
            {c.key !== 'steps' && <h3 className="wk-h3">{t(`peopleGroup.card.${c.key}`)}</h3>}
            <EntryDeskPanel desk={entry.desk} row={entry.row} ring={ring} sections={c.sections} />
          </section>
        ))}
      </div>
    </section>
  );
}

const NONE: readonly GroupEntry[] = [];

function Whole({ name: given, refs, known, areaId, modules, nav }: {
  name: string | null; refs: readonly PersonRef[]; known: readonly GroupEntry[]; areaId: string | null; modules: readonly ModuleRow[]; nav: Nav | null;
}) {
  const t = useT();
  const { who, ring, retry } = useOfficeRing();
  const id = refs.map(refKey).join(',');
  const open = useMemo<OpenPerson>(() => ({ refs: refsOfText(id), hint: { name: given, areaId } }), [id, given, areaId]);
  const { name: found, input, own } = usePersonInput(open);
  const { entries, looking } = useEntries(known, input, modules, ring);
  const chats = useSeatChats();
  /* The entries and their steps stand above, in full. */
  const sections = useMemo(() => personSections().filter((s) => s.id !== 'forms' && s.id !== 'steps'), []);

  const called = given ?? found ?? entries[0]?.row.name ?? null;
  const name = called ?? t('people.person.unknownName');
  const states = entries.filter((e) => !e.row.s.hidden && e.row.s.withdrawnAt === null).flatMap((e) => e.row.states);
  const progress = progressOf(states);
  const phones = [...new Map(entries.flatMap((e) => e.row.phones.map((p) => [p.dial, p] as const))).values()];
  const chat = chatOf(chats, { refs: input?.refs ?? refs });

  return (
    <div className="wk-person-page" data-person-page="">
      <header className="wk-group-top">
        <a className="wk-link" href={nav?.back ?? viewPath('people')}>{nav === null ? t('peopleGroup.back') : t('peopleGroup.backTo', { group: nav.group })}</a>
        <div className="wk-side-title">
          <h2 className="wk-h1">{name}</h2>
          {nav !== null && (
            <nav className="wk-person-nav" aria-label={t('peopleGroup.walk')}>
              {nav.prev !== null && <a className="wk-btn wk-btn-line wk-btn-small" href={nav.prev.href} title={nav.prev.name} aria-label={t('peopleGroup.prev', { name: nav.prev.name })}>◀</a>}
              {nav.at > 0 && <span className="wk-side-quiet">{t('peopleGroup.at', { at: nav.at, of: nav.of })}</span>}
              {nav.next !== null && <a className="wk-btn wk-btn-line wk-btn-small" href={nav.next.href} title={nav.next.name} aria-label={t('peopleGroup.next', { name: nav.next.name })}>▶</a>}
            </nav>
          )}
        </div>
        <p className="wk-person-facts">
          {phones.map((p) => <a key={p.dial} className="wk-entry-phone" href={`tel:${p.dial}`}>{p.shown}</a>)}
          {chat !== null && <a className="wk-link" href={viewPath('chat', chat.chatId)}>{chat.unread > 0 ? t('peopleGroup.chatUnread', { count: chat.unread }) : t('peopleGroup.chat')}</a>}
          {progress.total > 0 && <span className={progress.done === progress.total ? 'wk-tag wk-tag-open' : progress.overdue > 0 ? 'wk-tag wk-tag-warn' : 'wk-tag'}>{t('peopleGroup.progress', { done: progress.done, total: progress.total })}</span>}
          {bookingTags(states).map((tag) => <span key={tag.key} className={bookingTagClass(tag)} title={tag.title}>{tag.text}</span>)}
        </p>
      </header>

      {ring === null && who != null && <Unlock who={who} why={t('peopleGroup.unlock')} onDone={retry} />}
      {ring != null && entries.map((e) => <EntryCards key={e.row.s.registrationId} entry={e} ring={ring} person={name} />)}
      {looking > 0 && <p className="wk-side-quiet" role="status">{t('peopleGroup.looking', { count: looking })}</p>}

      <section className="wk-person-entry">
        <h2 className="wk-h2">{t('peopleGroup.moreAbout')}</h2>
        {input === null ? <p className="wk-side-quiet">{t('people.person.loading')}</p>
          : <Sections sections={sections} input={input} className="wk-person-cards" />}
        <PersonActions refs={refs} name={called} own={own} />
      </section>
    </div>
  );
}

export function PersonInGroup({ person, modules, nav }: { person: GroupPerson; modules: readonly ModuleRow[]; nav: Nav }) {
  return <Whole name={person.name} refs={person.refs} known={person.entries} areaId={person.areaId} modules={modules} nav={nav} />;
}

/** `#/workspace/people/person/<entry,entry>` — from the person window or a link. */
export function PersonAlonePage({ refs: text }: { refs: string }) {
  const t = useT();
  const refs = useMemo(() => refsOfText(text), [text]);
  const list = usePeopleList();
  const modules = useKept((from) => loadModules(from), []);
  const row = list?.rows.find((r) => r.refs.some((a) => refs.some((b) => refKey(a) === refKey(b))));
  if (refs.length === 0) return <p className="wk-empty">{t('peopleGroup.personGone')}</p>;
  return <Whole name={row?.name ?? null} refs={refs} known={NONE} areaId={row?.areaId ?? null} modules={modules?.modules ?? []} nav={null} />;
}
