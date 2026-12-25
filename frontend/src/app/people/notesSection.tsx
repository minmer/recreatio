/**
 * §9 Personenfenster, Abschnitt 8 — DIE EIGENEN NOTIZEN (Entscheidung 1, §13.1): „derselbe Mensch" und „nicht
 * derselbe", eine Notiz, rückgängig — nur für den, der sie schreibt, im eigenen Bereich (`notes.ts`). Vorschläge kommen
 * von gleichen Namen, die dieser Browser öffnet: in den Gruppen, in denen der Mensch steht (Mitglieder und persönliche
 * Links). Der Dienst erfährt weder die Namen noch die Paare.
 *
 * 2026-12-25 (Auftrag, Paket 1, Entscheidung 8) — DIE NOTIZ NIMMT NICHTS NEUES AN: sie zeigt, was schon dasteht, und bleibt
 * so, bis die Sammlung `notes` sie übernimmt (`oldNoteTexts`, `clearOldNoteText` in `notes.ts`). „Derselbe Mensch"
 * bleibt, wie er ist.
 */

import { useState } from 'react';

import { fmtDate, t as tr, useT } from '../core/i18n';
import { loadSeats } from '../seats/seat';
import { Icon, type IconName } from '../ui/icons';
import { memberLines } from './groupData';
import { namesFor } from './names';
import { changeNotes, notesNow } from './notes';
import {
  noteWithin, pairsWithin, refOfKey, setVerdict, suggestionsOf, undoPair,
  type Candidate, type NotePair, type PeopleNotes, type Suggestion
} from './notesDoc';
import { contactPeople, formPeople, registerPeople, within } from './knownPeople';
import { PersonName } from './PersonName';
import { personRef, refKey, type PersonRef } from './refs';
import { PERSON_ORDER, registerPersonSection, type PersonInput, type SectionResult } from './sections';
import { areasNow, membersNow } from './sheetData';

/** In so vielen Gruppen wird nach gleichen Namen gesucht (die ersten, in denen der Mensch steht). */
const AREAS = 6;

/** So long the section waits for the forms; later they count as not looked at (and are ready the next time). */
const FORMS_WAIT_MS = 10_000;

const ICON: Record<PersonRef['kind'], IconName> = { person: 'user', seat: 'link', link: 'key', contact: 'phone', household: 'home' };

interface NotesData {
  doc: PeopleNotes;
  primary: PersonRef;
  refs: readonly PersonRef[];
  same: NotePair[];
  different: NotePair[];
  note: string;
  suggestions: (Suggestion & { place: string | null })[];
  names: ReadonlyMap<string, string>;
  /** Where it did not look (rule 10): said, never hidden. */
  missing: readonly string[];
}

async function notesFor(input: PersonInput): Promise<SectionResult<NotesData>> {
  const held = await notesNow();
  const primary = input.refs[0];
  if (primary === undefined) return { state: 'none' };

  /* Wo der Mensch steht: dort, und nur dort, wird nach gleichen Namen gesucht. */
  const areaIds = [...new Set([input.hint.areaId ?? null, ...input.where.filter((i) => !i.locked).map((i) => i.areaId)]
    .filter((a): a is string => a !== null && a !== undefined))].slice(0, AREAS);
  const candidates: Candidate[] = [];
  const names = new Map<string, string>();
  await Promise.all(areaIds.map(async (areaId) => {
    const [members, seats] = await Promise.all([
      membersNow(areaId),
      loadSeats(areaId).then((r) => r.seats).catch(() => [])
    ]);
    const persons = memberLines(members ?? []).filter((m) => m.person).map((m) => m.roleId);
    const called = await namesFor(persons, [areaId]).catch(() => new Map<string, string>());
    for (const [id, name] of called) {
      names.set(`person:${id}`, name);
      const ref = personRef('person', id);
      if (ref !== null) candidates.push({ ref, name, areaId });
    }
    for (const s of seats) {
      const ref = personRef('seat', s.seatId);
      if (ref === null || s.revokedAt !== null || s.recipientName === null) continue;
      names.set(refKey(ref), s.recipientName);
      candidates.push({ ref, name: s.recipientName, areaId });
    }
  }));

  /* 2026-12-25 — the address book, the registers where the person stands, the forms this account reads: equal numbers first. */
  const known = await Promise.all([
    contactPeople().catch(() => null),
    ...areaIds.map((areaId) => registerPeople(areaId).catch(() => null)),
    within(formPeople(), FORMS_WAIT_MS)
  ]);
  const missing = [...new Set(known.flatMap((k) => k?.missing ?? []))];
  if (known[known.length - 1] === null) missing.push(tr('people.known.forms'));
  const everyone = known.flatMap((k) => k?.people ?? []);
  const mineKeys = new Set(input.refs.map(refKey));
  const phones = [...new Set(everyone.filter((c) => mineKeys.has(refKey(c.ref))).flatMap((c) => c.phones ?? []))];
  for (const c of everyone) if (!names.has(refKey(c.ref))) names.set(refKey(c.ref), c.name);
  candidates.push(...everyone);

  const own = input.refs.filter((r) => r.kind === 'person' || r.kind === 'link').map((r) => r.id);
  if (own.length > 0) for (const [id, name] of await namesFor(own, areaIds).catch(() => new Map<string, string>())) names.set(`person:${id}`, name);
  const name = input.hint.name ?? input.refs.map((r) => names.get(refKey(r)) ?? names.get(`person:${r.id}`)).find((n) => n !== undefined) ?? null;

  const areas = await areasNow();
  const placeOf = (areaId: string | null) => areas.find((a) => a.areaId === areaId)?.name ?? null;
  return {
    state: 'shown',
    locked: false,
    data: {
      doc: held.doc,
      primary,
      refs: input.refs,
      same: pairsWithin(held.doc, input.refs, 'same'),
      different: pairsWithin(held.doc, input.refs, 'different'),
      note: noteWithin(held.doc, input.refs),
      suggestions: suggestionsOf(held.doc, input.refs, name, candidates, phones).map((c) => ({ ...c, place: c.place ?? placeOf(c.areaId) })),
      names,
      missing
    }
  };
}

function NotesView({ data }: { data: NotesData }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  const act = async (change: (doc: PeopleNotes) => PeopleNotes) => {
    setBusy(true);
    setFailed(false);
    try {
      await changeNotes(change);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const now = () => new Date().toISOString();
  const day = (at: string) => fmtDate(new Date(at), { day: 'numeric', month: 'short', year: 'numeric' }, t.lang);
  const other = (p: NotePair): PersonRef | null => refOfKey(p.a === refKey(data.primary) ? p.b : p.a);
  const label = (ref: PersonRef | null) => {
    if (ref === null) return t('people.person.unknownName');
    const name = data.names.get(refKey(ref)) ?? null;
    return <><Icon name={ICON[ref.kind]} /> <PersonName refs={ref} hint={{ name }}>{name ?? t(`people.person.entry.${ref.kind}`)}</PersonName></>;
  };

  return (
    <div data-person-notes="">
      {data.same.length > 0 && (
        <ul className="wk-side-list" data-notes-same="">
          {data.same.map((p) => (
            <li key={`${p.a}|${p.b}`}>
              <span className="wk-side-main">{t('people.notes.connected', { when: day(p.at) })}</span>
              <button type="button" className="wk-link-btn" disabled={busy}
                onClick={() => { const a = refOfKey(p.a); const b = refOfKey(p.b); if (a !== null && b !== null) void act((doc) => undoPair(doc, a, b)); }}>
                {t('people.notes.undo')}
              </button>
            </li>
          ))}
        </ul>
      )}

      {data.suggestions.length > 0 && (
        <>
          <h4 className="wk-side-sub">{t('people.notes.samePerson')}</h4>
          <ul className="wk-side-list" data-notes-suggest="">
            {data.suggestions.map((c) => (
              <li key={refKey(c.ref)}>
                <span className="wk-side-main">{label(c.ref)}{c.place !== null && <span className="wk-side-quiet"> · {c.place}</span>}
                  <span className="wk-side-quiet"> · {t(c.why === 'number' ? 'people.notes.sameNumber' : 'people.notes.sameName')}</span></span>
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy} data-notes-same-btn=""
                  onClick={() => void act((doc) => setVerdict(doc, data.primary, c.ref, 'same', now()))}>{t('people.notes.same')}</button>
                <button type="button" className="wk-btn wk-btn-line wk-btn-small" disabled={busy}
                  onClick={() => void act((doc) => setVerdict(doc, data.primary, c.ref, 'different', now()))}>{t('people.notes.different')}</button>
              </li>
            ))}
          </ul>
        </>
      )}

      {data.different.length > 0 && (
        <details className="wk-fold">
          <summary>{t('people.notes.differentList', { count: data.different.length })}</summary>
          <ul className="wk-side-list">
            {data.different.map((p) => (
              <li key={`${p.a}|${p.b}`}>
                <span className="wk-side-main">{label(other(p))}</span>
                <span className="wk-side-quiet">{day(p.at)}</span>
                <button type="button" className="wk-link-btn" disabled={busy}
                  onClick={() => { const a = refOfKey(p.a); const b = refOfKey(p.b); if (a !== null && b !== null) void act((doc) => undoPair(doc, a, b)); }}>
                  {t('people.notes.undo')}
                </button>
              </li>
            ))}
          </ul>
        </details>
      )}

      {data.note.trim() !== '' && (
        <div className="wk-side-note" data-notes-old="">
          <span className="wk-side-sub">{t('people.notes.note')}</span>
          <p className="wk-side-quote">{data.note}</p>
          <span className="wk-side-quiet">{t('people.notes.readOnly')}</span>
        </div>
      )}
      {data.missing.length > 0 && <p className="wk-side-locked" data-notes-missing="">{t('people.lastContact.missing', { stores: data.missing.join(', ') })}</p>}
      {failed && <p className="wk-side-locked">{t('people.notes.failed')}</p>}
      <p className="wk-side-quiet">{t('people.notes.private')}</p>
    </div>
  );
}

registerPersonSection<NotesData>({
  id: 'notes',
  order: PERSON_ORDER.notes,
  title: 'people.section.notes',
  load: (input) => notesFor(input),
  View: NotesView
});
