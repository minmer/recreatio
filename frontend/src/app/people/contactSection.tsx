/**
 * "CONTACT" IN THE PERSON WINDOW (joint 6, after "my notes") — what the own address book and the register say about this
 * person, each with where it comes from. Nothing of it is asked of the service by name: a contact is opened from the own
 * private area, a household from its register (`registry/postal.ts`, `householdById`).
 *
 * The notes of the register belong to the office, the note of a contact to the address book: both stay where they are
 * and are only shown here (decision 7).
 */

import { fmtDate, useT, type Lang } from '../core/i18n';
import { whoNow } from '../core/session';
import { contactsOf } from '../phone/lines';
import { phoneShown } from '../phone/numbers';
import { PhoneLink } from '../phone/PhoneLink';
import { householdById } from '../registry/postal';
import { viewPath } from '../routes';
import { closeSheet } from './personStore';
import { PERSON_ORDER, registerPersonSection, type SectionResult } from './sections';
import { ringNow } from './sheetData';

interface CardLine {
  /** `contacts` or `register` — where it comes from (said under it). */
  from: 'contacts' | 'register';
  name: string;
  phones: string[];
  emails: string[];
  born: string | null;
  notes: string[];
  family: string | null;
  open: string;
}

async function cardsOf(refs: readonly { kind: string; id: string; place?: string }[]): Promise<SectionResult<CardLine[]>> {
  const contacts = refs.filter((r) => r.kind === 'contact');
  const households = refs.filter((r) => r.kind === 'household' && r.place !== undefined);
  if (contacts.length === 0 && households.length === 0) return { state: 'none' };
  const out: CardLine[] = [];
  let locked = false;

  const who = whoNow();
  if (contacts.length > 0 && who !== null) {
    const book = await contactsOf(who).catch(() => null);
    if (book === null) locked = true;
    for (const ref of contacts) {
      const c = book?.find((one) => one.id.toLowerCase() === ref.id);
      if (c === undefined) { if (book !== null) locked = true; continue; }
      out.push({
        from: 'contacts', name: c.name, phones: c.phones.map((p) => p.number), emails: c.emails.map((e) => e.address),
        born: c.birthday, notes: c.note === null || c.note.trim() === '' ? [] : [c.note.trim()], family: c.org,
        open: viewPath('contacts', c.id)
      });
    }
  }

  if (households.length > 0) {
    const ring = await ringNow();
    for (const ref of households) {
      const h = ring === null ? null : await householdById(ring, ref.id).catch(() => null);
      const p = h?.people.find((one) => one.id === ref.place);
      if (h === null || h === undefined || p === undefined) { locked = true; continue; }
      out.push({
        from: 'register', name: p.name, phones: h.phone.trim() === '' ? [] : [h.phone.trim()], emails: h.email.trim() === '' ? [] : [h.email.trim()],
        born: p.born ?? null, notes: [p.note ?? '', h.notes].map((n) => n.trim()).filter((n) => n !== ''), family: h.family.trim() === '' ? null : h.family.trim(),
        open: viewPath('registry', h.areaId)
      });
    }
  }

  if (out.length === 0) return locked ? { state: 'locked' } : { state: 'none' };
  return { state: 'shown', data: out, locked };
}

const bornShown = (born: string, lang: Lang): string =>
  /^\d{4}-\d{2}-\d{2}$/.test(born) ? fmtDate(new Date(`${born}T12:00:00`), { day: 'numeric', month: 'long', year: 'numeric' }, lang) : born;

function ContactView({ data }: { data: CardLine[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-person-contact="">
      {data.map((card, at) => (
        <li key={`${card.from}-${at}`} data-contact-from={card.from}>
          <span className="wk-side-main">
            <a className="wk-link" href={card.open} onClick={closeSheet}>{card.name}</a>
            {card.family !== null && <span className="wk-side-quiet"> · {card.family}</span>}
          </span>
          {card.phones.map((n) => <span key={n}><PhoneLink text={phoneShown(n)} number={n} /></span>)}
          {card.emails.map((e) => <span key={e}><a className="wk-link" href={`mailto:${e}`}>{e}</a></span>)}
          {card.born !== null && <span className="wk-side-quiet">{t('people.contact.born', { day: bornShown(card.born, t.lang) })}</span>}
          {card.notes.map((n, i) => <p key={i} className="wk-side-quote">{n}</p>)}
          <span className="wk-side-quiet">{t(card.from === 'contacts' ? 'people.contact.fromContacts' : 'people.contact.fromRegister')}</span>
        </li>
      ))}
    </ul>
  );
}

registerPersonSection<CardLine[]>({
  id: 'contact',
  order: PERSON_ORDER.contact,
  title: 'people.section.contact',
  load: (input) => cardsOf(input.refs),
  View: ContactView
});
