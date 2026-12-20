/**
 * KAZANIA — EIN ARBEITSPLATZ, FÜNF AUFGABEN (2026-12-20). Der Reiter „Kazania" eines Skryptorium; dieselben Einträge, je nach
 * dem, was man gerade tut, eine andere Ansicht:
 *
 * <code>
 *   zapis        viele Nagrania und Transkripte schnell hinein: Tag, Ort, Anlass — sonst nichts im Weg
 *   pisanie      vorher: Plan und Treść, der gewöhnliche Editor
 *   opis         nachher: hören und lesen, daneben Konspekt, Berichtigungen, Materialien; Vorschläge der KI prüfen
 *   porzadek     Strukturen, Gemeinsames, Tags für viele auf einmal; was noch fehlt
 *   publikacja   was ist öffentlich, was bereit, was fehlt; mit den Augen des Besuchers; ein Kazanie oder das Ganze
 *   #/workspace/scriptorium/&lt;id&gt;/kazania/&lt;ansicht&gt;[/&lt;kazanie oder struktur&gt;]
 * </code>
 *
 * Das gewählte Kazanie bleibt beim Wechseln gewählt (es steht in der Adresse); die Ansicht merkt sich dieses Gerät. Nur für
 * Kazania: ein Buch oder ein Artikel hat seine eigenen Stufen (`work/WorkView.tsx`).
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import type { Me } from '../../core/me';
import type { Who } from '../../core/session';
import { useT } from '../../core/i18n';
import type { OpenLibrary } from '../../library/library';
import type { LibraryStore } from '../../library/libraryStore';
import { viewPath } from '../../routes';
import { dateWords } from '../sermon';
import { WritingEditor } from '../WritingEditor';
import { CaptureMode } from './CaptureMode';
import { DescribeMode } from './DescribeMode';
import { litDayName } from './litDay';
import { keepMode, keptMode, modeOfTrail, SERMON_MODES, sermonsPath, type SermonMode } from './modes';
import { OrganizeMode } from './OrganizeMode';
import { uncheckedIn } from './publish';
import { PublishMode } from './PublishMode';
import { searchText } from './room';
import { hasRecording, type Sermon } from './sermonModel';
import { fold } from './transcript';
import { useSermonDesk, type SermonDesk } from './useSermonDesk';

export function SermonsView({ me, who, store, library, trail }: { me: Me; who: Who; store: LibraryStore; library: OpenLibrary; trail: readonly string[] }) {
  const t = useT();
  const desk = useSermonDesk(me, store, library);
  const asked = modeOfTrail(trail);
  const [first] = useState<SermonMode>(() => keptMode() ?? (desk.sermons.length === 0 ? 'capture' : 'describe'));
  const mode = asked ?? first;
  const chosen = trail[1] ?? '';
  useEffect(() => { if (asked !== null) keepMode(asked); }, [asked]);

  const unchecked = useMemo(() => desk.sermons.reduce((n, s) => n + (uncheckedIn(s) > 0 ? 1 : 0), 0), [desk.sermons]);
  const changed = useMemo(() => [...(desk.states?.values() ?? [])].filter((s) => s === 'changed').length, [desk.states]);
  const badge = (m: SermonMode): number => (m === 'describe' ? unchecked : m === 'publish' ? changed : 0);

  return (
    <div className="sm-desk" data-sermon-mode={mode}>
      <nav className="wk-seg sm-modes" aria-label={t('sermons.modes.label')}>
        {SERMON_MODES.map((m) => (
          <a key={m} className={m === mode ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={m === mode ? 'page' : undefined} href={sermonsPath(library.libraryId, m, m === 'capture' ? '' : chosen)}>
            {t(`sermons.modes.${m}`)}{badge(m) > 0 && <span className="lib-count" title={t(m === 'publish' ? 'sermons.modes.changed' : 'sermons.modes.unchecked')}> {badge(m)}</span>}
          </a>
        ))}
      </nav>
      <p className="wk-hint sm-mode-says">{t(`sermons.modeSays.${mode}`)}</p>
      {mode === 'capture' ? <CaptureMode desk={desk} />
        : mode === 'write' ? <WriteMode desk={desk} me={me} who={who} chosen={chosen} />
        : mode === 'describe' ? <WithList desk={desk} mode="describe" chosen={chosen}>{(s) => <DescribeMode key={s.id} desk={desk} sermon={s} />}</WithList>
        : mode === 'organize' ? <OrganizeMode desk={desk} chosen={chosen} />
        : <PublishMode desk={desk} chosen={chosen} />}
    </div>
  );
}

/** Schreiben: die Liste, und der gewöhnliche Editor eines Textes — nichts Eigenes daneben. */
function WriteMode({ desk, me, who, chosen }: { desk: SermonDesk; me: Me; who: Who; chosen: string }) {
  const t = useT();
  return (
    <WithList desk={desk} mode="write" chosen={chosen}
      extra={desk.library.writes && <a className="wk-btn" href={viewPath('scriptorium', desk.library.libraryId, 'nowy', 'text', 'kinds=sunday')}>{t('sermons.write.new')}</a>}>
      {(s) => <WritingEditor key={s.id} me={me} who={who} store={desk.store} library={desk.library} entryId={s.id} kind="text" />}
    </WithList>
  );
}

/* -- Liste und Auswahl --------------------------------------------------------------------------------------- */

const FILTERS = ['all', 'unchecked', 'undescribed'] as const;

/** Links die Kazania, rechts das gewählte; auf dem Telefon eines von beiden. */
export function WithList({ desk, mode, chosen, extra, children }: { desk: SermonDesk; mode: SermonMode; chosen: string; extra?: ReactNode; children: (sermon: Sermon) => ReactNode }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [only, setOnly] = useState<(typeof FILTERS)[number]>('all');
  const [shown, setShown] = useState(60);
  const sermon = desk.byId.get(chosen) ?? desk.sermons.find((s) => s.deliveries.some((d) => d.id === chosen));
  const words = fold(query).split(' ').filter((w) => w !== '');
  const rows = desk.sermons.filter((s) => words.every((w) => searchText(s).includes(w))
    && (only === 'all' || (only === 'unchecked' ? uncheckedIn(s) > 0 : typeof s.text.data.konspekt !== 'string')));
  const at = (id: string) => sermonsPath(desk.library.libraryId, mode, id);
  return (
    <div className={sermon === undefined ? 'sm-split' : 'sm-split has-chosen'}>
      <aside className="sm-side" aria-label={t('sermons.list.label')}>
        {extra}
        <input type="search" value={query} placeholder={t('sermons.list.search')} aria-label={t('sermons.list.search')} onChange={(e) => setQuery(e.target.value)} />
        <select value={only} aria-label={t('sermons.list.filter')} onChange={(e) => setOnly(e.target.value as (typeof FILTERS)[number])}>
          {FILTERS.map((f) => <option key={f} value={f}>{t(`sermons.list.only.${f}`)}</option>)}
        </select>
        {rows.length === 0 ? <p className="wk-empty">{desk.sermons.length === 0 ? t('sermons.list.empty') : t('sermons.list.none')}</p> : (
          <ul className="sm-list">
            {rows.slice(0, shown).map((s) => (
              <li key={s.id}>
                <a className={s.id === sermon?.id ? 'sm-row is-on' : 'sm-row'} href={at(s.id)} aria-current={s.id === sermon?.id ? 'true' : undefined}>
                  <span className="sm-row-title">{s.title || t('common.untitled')}</span>
                  <span className="lib-meta">{[s.date === '' ? '' : dateWords(s.date, t.lang), s.litDay === '' ? '' : litDayName(s.litDay, s.litTitle), s.deliveries.some(hasRecording) ? t('sermons.room.recorded') : ''].filter(Boolean).join(' · ')}</span>
                  {uncheckedIn(s) > 0 && <span className="sm-proposal">{t('sermons.proposal.count', { count: uncheckedIn(s) })}</span>}
                </a>
              </li>
            ))}
          </ul>
        )}
        {rows.length > shown && <button type="button" className="wk-link-btn" onClick={() => setShown((n) => n + 60)}>{t('sermons.room.more')}</button>}
      </aside>
      <div className="sm-main">
        {sermon === undefined ? <p className="wk-empty sm-choose">{t('sermons.list.choose')}</p> : (
          <>
            <a className="wk-link sm-to-list" href={at('')}>{t('sermons.list.back')}</a>
            {children(sermon)}
          </>
        )}
      </div>
    </div>
  );
}
