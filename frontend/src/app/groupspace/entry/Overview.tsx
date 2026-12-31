/**
 * "WHAT THIS GROUP ASKS FOR, AND WHO SEES IT" (0170) — the one drawing of it: before entering, inside, and as the preview for whoever writes
 * the description. Sentences, not a table: first what the others in the group see. What an answer is for stands one tap away.
 */

import { ControllerClause } from '../../areas/ControllerClause';
import { useT, type T } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { listed, sentencesOf, type Asked, type Description, type Sentence } from './model';
import './entry.css';

const dayWords = (day: string, locale: string): string =>
  new Date(`${day}T12:00:00`).toLocaleDateString(locale, { day: 'numeric', month: 'long', year: 'numeric' });

/** "Needed." / "Needed only from whoever is under 18." / "You can leave it out." and how long. */
function termsOf(e: Asked, t: T): string {
  const need = t(e.required ? (e.when === 'minor' ? 'groupEntry.need.minor' : 'groupEntry.need.yes') : 'groupEntry.need.no');
  if (e.until === null) return need;
  return `${need} ${typeof e.until === 'string' ? t('groupEntry.until.day', { day: dayWords(e.until, t.locale) }) : t('groupEntry.until.after')}`;
}

function SentenceLine({ s }: { readonly s: Sentence }) {
  const t = useT();
  const note = (n: Sentence['notes'][number]) => t(`groupEntry.${n.text}`, n.count === undefined ? undefined : { count: n.count });
  const asked = (n: Sentence['notes'][number]) => n.text === 'sees.ifYouAgree';
  return (
    <li className="ge-one" data-sees={s.text}>
      <p className="ge-say">{t(`groupEntry.${s.text}`, { what: listed(s.entries.map((e) => e.label), t.locale) })}</p>
      {(s.count !== null || s.notes.length > 0) && (
        <p className="ge-who">
          {[...s.notes.filter(asked).map(note), ...(s.count === null ? [] : [t('groupEntry.sees.count', { count: s.count })]), ...s.notes.filter((n) => !asked(n)).map(note)].join(' ')}
        </p>
      )}
      <details className="gs-details ge-why">
        <summary><Icon name="next" />{t('groupEntry.why')}</summary>
        <dl>
          {s.entries.map((e) => (
            <div key={e.id} data-asked={e.id}>
              <dt>{e.label}</dt>
              <dd>{e.purpose}</dd>
              <dd className="ge-need">{termsOf(e, t)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </li>
  );
}

/** Only the sentences: for a part of the questions (what has come since somebody was asked). */
export function Sentences({ of }: { readonly of: Pick<Description, 'entries' | 'parts' | 'places'> }) {
  return <>{sentencesOf(of).map((s) => <SentenceLine key={s.key} s={s} />)}</>;
}

export function Overview({ description, heading = 2 }: { readonly description: Description; readonly heading?: 1 | 2 }) {
  const t = useT();
  const Title = heading === 2 ? 'h2' : 'h1';
  const sentences = sentencesOf(description);
  return (
    <section className="ge" data-entry-overview={description.version}>
      <Title className={heading === 2 ? 'ge-title' : 'wk-h1'}>{t('groupEntry.title')}</Title>
      {sentences.length === 0
        ? <p className="gs-say">{t('groupEntry.nothing')}</p>
        : <ul className="ge-list">{sentences.map((s) => <SentenceLine key={s.key} s={s} />)}</ul>}
      <ControllerClause controller={description.controller} context="collect" />
    </section>
  );
}
