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

import { lazy, Suspense, useEffect, useMemo, useState, type ReactNode } from 'react';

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
import { keepMode, keptHome, readSermonTrail, reviewPath, SERMON_MODES, sermonPath, sermonsPath, type SermonMode } from './modes';
import { SermonHome } from './home/SermonHome';
import { shelfAddress } from './oldAddresses';
import { SermonView } from './page/SermonView';
import { Loading } from '../../ui/Loading';
import { StrandView } from './archive/StrandView';
import { OrganizeMode } from './OrganizeMode';
import { uncheckedIn } from './publish';
import { PublishMode } from './PublishMode';
import { searchText } from './room';
import { hasRecording, positionOf, type Sermon } from './sermonModel';
import { str } from '../../library/libraryKinds';
import { fold } from './transcript';
import { useSermonDesk, type SermonDesk } from './useSermonDesk';

/* 2026-12-28 — with the boards of the check view: loaded when somebody checks */
const ReviewQueue = lazy(() => import('./review/ReviewQueue').then((m) => ({ default: m.ReviewQueue })));

export function SermonsView({ me, who, store, library, trail }: { me: Me; who: Who; store: LibraryStore; library: OpenLibrary; trail: readonly string[] }) {
  const desk = useSermonDesk(me, store, library);
  const route = readSermonTrail(trail);
  /* 2026-12-23 — the home, the one sermon page, a strand, the review queue; the five ways of working stay at their addresses. */
  if (route.kind === 'sermon') return <SermonView desk={desk} me={me} who={who} textId={route.id} view={route.view} point={route.point} delivery={route.delivery} />;
  if (route.kind === 'review') return <Suspense fallback={<Loading />}><ReviewQueue desk={desk} at={route.at} /></Suspense>;
  if (route.kind === 'strand') return <StrandPage desk={desk} project={route.project} strand={route.strand} />;
  if (route.kind === 'home') {
    /* 2026-12-25 (package 6) — the entrances moved to the Library's shelf; a kept address opens the nearest one there. */
    const moved = shelfAddress(trail);
    if (moved !== null) return <MovedTo href={moved} />;
    return <SermonHome desk={desk} entry={route.entry ?? keptHome() ?? 'droga'} arg={route.arg} />;
  }
  return <Modes desk={desk} me={me} who={who} mode={route.mode} chosen={route.chosen} />;
}

/** An old address: go to where it lives now (replacing it in the history, so Back does not bounce). */
function MovedTo({ href }: { href: string }) {
  useEffect(() => { window.location.replace(href); }, [href]);
  return null;
}

/** One strand of a booklet, read through. */
function StrandPage({ desk, project, strand }: { desk: SermonDesk; project: string; strand: string }) {
  const t = useT();
  const model = desk.structures.find((m) => m.project.id === project) ?? null;
  /* An address of a booklet that is gone said nothing at all. */
  if (model === null) return <p className="wk-empty">{t('common.notFound')}</p>;
  return <StrandView model={model} strand={strand} look={desk.store} hrefOf={(id) => sermonPath(desk.library.libraryId, id)} />;
}

/** The five ways of working (C56). */
function Modes({ desk, me, who, mode, chosen }: { desk: SermonDesk; me: Me; who: Who; mode: SermonMode; chosen: string }) {
  const t = useT();
  const library = desk.library;
  useEffect(() => { keepMode(mode); }, [mode]);

  const unchecked = useMemo(() => desk.sermons.reduce((n, s) => n + (uncheckedIn(s) > 0 ? 1 : 0), 0), [desk.sermons]);
  const changed = useMemo(() => [...(desk.states?.values() ?? [])].filter((s) => s === 'changed').length, [desk.states]);
  const badge = (m: SermonMode): number => (m === 'describe' ? unchecked : m === 'publish' ? changed : 0);

  return (
    <div className="sm-desk" data-sermon-mode={mode}>
      <nav className="wk-seg sm-modes" aria-label={t('sermons.modes.label')}>
        {/* 2026-12-23 — the home (organised by belonging) is the way in; the five ways of working stay reachable from it and back. */}
        <a className="wk-seg-opt" href={viewPath('scriptorium', library.libraryId)} data-sermon-home="">{t('workshop.tab')}</a>
        {SERMON_MODES.map((m) => (
          <a key={m} className={m === mode ? 'wk-seg-opt wk-seg-on' : 'wk-seg-opt'} aria-current={m === mode ? 'page' : undefined} title={t(`sermons.modeSays.${m}`)} href={sermonsPath(library.libraryId, m, m === 'capture' ? '' : chosen)}>
            {t(`sermons.modes.${m}`)}{badge(m) > 0 && <span className="lib-count" title={t(m === 'publish' ? 'sermons.modes.changed' : 'sermons.modes.unchecked')}> {badge(m)}</span>}
          </a>
        ))}
      </nav>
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
                  {/* 2026-12-23 — where it belongs: the structure and the day (the same context as the home). */}
                  {s.places.length > 0 && <span className="lib-meta">{s.places.map((p) => { const at = positionOf(p, desk.store); return [str(p.model.project.data, 'title'), at === null ? '' : t('sermons.page.position', { level: at.level || t('sermons.page.part'), index: at.index, count: at.count })].filter(Boolean).join(' › '); }).join(' · ')}</span>}
                </a>
                {uncheckedIn(s) > 0 && <a className="sm-proposal" href={reviewPath(desk.library.libraryId, s.id)}>{t('sermons.proposal.count', { count: uncheckedIn(s) })}</a>}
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
