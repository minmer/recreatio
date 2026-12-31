/**
 * "WHAT THIS GROUP ASKS FOR, AND WHO SEES IT" (0170) — the one drawing of it: before entering, inside, and as the preview for whoever writes
 * the description. Sentences, not a table: first what the others in the group see. What an answer is for stands one tap away.
 */

import { ControllerClause } from '../../areas/ControllerClause';
import { useT, type T } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { saidDay, listed, sentencesOf, type Asked, type Description, type Sentence } from './model';
import './entry.css';

/** "Needed." / "Needed only from whoever is under 18." / "You can leave it out." and how long. */
function termsOf(e: Asked, t: T): string {
  const need = t(e.required ? (e.when === 'minor' ? 'groupEntry.need.minor' : 'groupEntry.need.yes') : 'groupEntry.need.no');
  if (e.until === null) return need;
  return `${need} ${typeof e.until === 'string' ? t('groupEntry.until.day', { day: saidDay(e.until, t.locale) }) : t('groupEntry.until.after')}`;
}

function SentenceLine({ s, there, member }: { readonly s: Sentence; readonly there: string | null; readonly member: boolean }) {
  const t = useT();
  const what = listed(s.entries.map((e) => e.label), t.locale);
  const note = (n: Sentence['notes'][number]) => t(`groupEntry.${n.text}`, n.count === undefined ? undefined : { count: n.count });
  const asked = (n: Sentence['notes'][number]) => n.text === 'sees.ifYouAgree' || n.text === 'sees.leadersToo';
  return (
    <li className="ge-one" data-sees={s.text}>
      <p className="ge-say">{there !== null ? t(`groupGoing.${s.text}`, { what, group: there }) : member ? t(`groupGoing.memberSees.${s.text.slice('sees.'.length)}`, { what }) : t(`groupEntry.${s.text}`, { what })}</p>
      {(s.count !== null || s.notes.length > 0) && (
        <p className="ge-who">
          {[...s.notes.filter(asked).map(note), ...(s.count === null ? [] : [t('groupEntry.sees.count', { count: s.count })]), ...s.notes.filter((n) => !asked(n)).map(note)].join(' ')}
        </p>
      )}
      {s.text !== 'sees.leadersAnyway' && <details className="gs-details ge-why">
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
      </details>}
    </li>
  );
}

/** Only the sentences: for a part of the questions (what has come since somebody was asked). */
export function Sentences({ of }: { readonly of: Pick<Description, 'entries' | 'parts' | 'places'> }) {
  return <>{sentencesOf(of).map((s) => <SentenceLine key={s.key} s={s} there={null} member={false} />)}</>;
}

/** Anybody with the code or the link joins the lesson that is open now, without a question. They read no answers, so it stands beside the sentences. */
export function LiveNow({ places, there = null }: { readonly places: Description['places']; readonly there?: string | null }) {
  const t = useT();
  if (!places.some((p) => p.live === true)) return null;
  return <p className="gs-say" data-live="">{there === null ? t('groupEntry.live') : t('groupGoing.live', { group: there })}</p>;
}

/**
 * `there`: the reader is not in this group but in another one that goes there, so each sentence names the group whose people see it.
 * `member`: the reader is not asked this, a member of the group they lead (or of one that comes) is: no sentence says "you".
 * `title` and `nothing` say it in other words, `clause`: who answers for the data, and whether a live lesson is open (once on a page).
 */
export function Overview({ description, heading = 2, there = null, member = false, title, nothing, clause = true }: {
  readonly description: Pick<Description, 'version' | 'entries' | 'parts' | 'places' | 'controller'>; readonly heading?: 1 | 2;
  readonly there?: string | null; readonly member?: boolean; readonly title?: string; readonly nothing?: string; readonly clause?: boolean;
}) {
  const t = useT();
  const Title = heading === 2 ? 'h2' : 'h1';
  const sentences = sentencesOf(description);
  return (
    <section className="ge" data-entry-overview={description.version}>
      <Title className={heading === 2 ? 'ge-title' : 'wk-h1'}>{title ?? t('groupEntry.title')}</Title>
      {sentences.length === 0
        ? <p className="gs-say">{nothing ?? t('groupEntry.nothing')}</p>
        : <ul className="ge-list">{sentences.map((s) => <SentenceLine key={s.key} s={s} there={there} member={member} />)}</ul>}
      {clause && <LiveNow places={description.places} there={there} />}
      {clause && <ControllerClause controller={description.controller} context="collect" />}
    </section>
  );
}
