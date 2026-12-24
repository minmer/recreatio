/**
 * §9, Abschnitt 1 — WIE JEMAND HEREINKAM: als Konto, über einen persönlichen Link (von der Kanzlei, selbst, über
 * einen Zugangslink oder Klassencode), mit einer Einsendung, über einen Zugangslink. Nur aus den Einträgen und dem,
 * was die Stellen (`where.ts`) sagen — der Abschnitt fragt nichts Eigenes.
 */

import { fmtDate, useT } from '../core/i18n';
import { Icon, type IconName } from '../ui/icons';
import { PERSON_ORDER, registerPersonSection, type PersonInput, type SectionResult } from './sections';
import { dateOf } from './sheetData';

export interface CameIn {
  key: string;
  icon: IconName;
  /** Ein Schlüssel unter `people.cameIn` und das Datum, wenn es eines gibt. */
  what: string;
  at: Date | null;
  ended: boolean;
}

/** Rein — `app-people-check`. Die früheste Mitgliedschaft eines Kontos gilt als „seit". */
export function cameInOf(input: PersonInput): CameIn[] {
  const out: CameIn[] = [];
  for (const ref of input.refs) {
    if (ref.kind === 'person') {
      const since = input.where
        .filter((i) => i.ref.id === ref.id && i.thing === 'member' && !i.locked)
        .map((i) => dateOf(i.at))
        .filter((d): d is Date => d !== null)
        .sort((a, b) => a.getTime() - b.getTime())[0] ?? null;
      out.push({ key: `account:${ref.id}`, icon: 'user', what: 'account', at: since, ended: false });
    } else if (ref.kind === 'link') {
      out.push({ key: `link:${ref.id}`, icon: 'key', what: 'link', at: null, ended: false });
    } else {
      const seat = input.where.find((i) => i.ref.id === ref.id && i.thing === 'seat' && !i.locked);
      const origin = seat?.origin === 'office' || seat?.origin === 'self' || seat?.origin === 'link' ? seat.origin : 'unknown';
      out.push({ key: `seat:${ref.id}`, icon: 'link', what: `seat.${origin}`, at: dateOf(seat?.at), ended: seat?.revoked === true });
    }
  }
  for (const entry of input.where.filter((i) => i.thing === 'entry' && !i.locked)) {
    out.push({ key: `entry:${entry.id}`, icon: 'form', what: 'entry', at: dateOf(entry.at), ended: false });
  }
  return out;
}

function CameInView({ data }: { data: CameIn[] }) {
  const t = useT();
  return (
    <ul className="wk-side-list" data-came-in="">
      {data.map((one) => (
        <li key={one.key}>
          <span className="wk-side-main"><Icon name={one.icon} /> {t(`people.cameIn.${one.what}`)}</span>
          {one.at !== null && <span className="wk-side-quiet">{fmtDate(one.at, { day: 'numeric', month: 'short', year: 'numeric' }, t.lang)}</span>}
          {one.ended && <span className="wk-side-quiet">{t('people.cameIn.ended')}</span>}
        </li>
      ))}
    </ul>
  );
}

registerPersonSection<CameIn[]>({
  id: 'came-in',
  order: PERSON_ORDER.cameIn,
  title: 'people.section.cameIn',
  load: async (input): Promise<SectionResult<CameIn[]>> => {
    const data = cameInOf(input);
    return data.length === 0 ? { state: 'none' } : { state: 'shown', data, locked: false };
  },
  View: CameInView
});
