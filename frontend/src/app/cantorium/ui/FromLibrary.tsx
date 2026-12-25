/**
 * 2026-12-25 — A NEW SESSION FROM A LIBRARY SCORE (order §7: "Ein Partitur-Werk der Bibliothek kann direkt eine Sitzung im Cantorium
 * öffnen"): the address `cantorium/nowa?nuty=<library>~<entry>~<item>` names one MusicXML file of a `score` work. The session goes
 * into the studio of the score's area; when that area has no studio yet, the page offers to found it (where I may write) or lets me
 * pick another studio of mine — it never guesses silently. Then the new-session dialog opens with the score chosen.
 */

import { useEffect, useState } from 'react';
import type { AreaRow } from '../../areas/area';
import { useT } from '../../core/i18n';
import type { Me } from '../../core/me';
import type { OpenLibrary } from '../../library/library';
import { hashQuery } from '../../routes';
import { Loading } from '../../ui/Loading';
import { PageHeader } from '../../ui/PageHeader';
import { WorkButton } from '../../ui/WorkButton';
import { openStudio } from '../store/studio';
import { errorWords } from './errors';
import { findScoreFile, type ScoreFileChoice } from './libraryScores';
import { NewSession } from './NewSession';
import { parseNuty } from './sessionDraft';
import { sessionPath, studioPath, studiosPath } from './paths';
import { useStudio } from './useStudio';

type Found = { readonly state: 'loading' } | { readonly state: 'none' } | { readonly state: 'ready'; readonly choice: ScoreFileChoice } | { readonly state: 'failed'; readonly error: unknown };

export function FromLibrary({ me, studios, areas, onChanged }: {
  me: Me;
  studios: readonly OpenLibrary[];
  areas: readonly AreaRow[];
  onChanged: () => void;
}) {
  const t = useT();
  const nuty = parseNuty(hashQuery().get('nuty'));
  const [found, setFound] = useState<Found>({ state: nuty === null ? 'none' : 'loading' });
  const [target, setTarget] = useState<string | null>(null);
  const [going, setGoing] = useState<OpenLibrary | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const nutyKey = nuty === null ? '' : `${nuty.libraryId}~${nuty.entryId}~${nuty.itemId}`;

  useEffect(() => {
    if (nuty === null) { setFound({ state: 'none' }); return undefined; }
    let alive = true;
    findScoreFile(me.ring, nuty).then(
      (choice) => { if (alive) setFound(choice === null ? { state: 'none' } : { state: 'ready', choice }); },
      (error: unknown) => { if (alive) setFound({ state: 'failed', error }); }
    );
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me.ring, nutyKey]);

  const choice = found.state === 'ready' ? found.choice : null;
  const own = choice === null ? undefined : studios.find((s) => s.areaId.toLowerCase() === choice.areaId.toLowerCase() && s.writes);
  const writable = studios.filter((s) => s.writes);
  const area = choice === null ? undefined : areas.find((a) => a.areaId.toLowerCase() === choice.areaId.toLowerCase());
  const mayFound = area !== undefined && (area.myLevel === 'write' || area.myLevel === 'admin') && area.heldEpochs > 0
    && !studios.some((s) => s.areaId.toLowerCase() === area.areaId.toLowerCase());

  /* The studio of the score's area opens at once; otherwise I choose. */
  useEffect(() => { if (own !== undefined && going === null) setGoing(own); }, [own, going]);

  if (going !== null && choice !== null) return <Target key={going.libraryId} me={me} library={going} choice={choice} />;

  const header = <PageHeader title={t('cantorium.fromLibrary.title')} meta={choice === null ? undefined : t('cantorium.fromLibrary.meta', { title: choice.title, label: choice.label || choice.fileName })} />;
  if (found.state === 'loading') return <div className="ct-page">{header}<Loading shape="card" /></div>;
  if (found.state === 'failed') return <div className="ct-page">{header}<p className="wk-error" role="alert">{errorWords(found.error, t)}</p></div>;
  if (found.state === 'none' || choice === null) {
    return <div className="ct-page">{header}<p className="wk-empty">{t('cantorium.fromLibrary.none')} <a href={studiosPath(true)}>{t('cantorium.view.all')}</a></p></div>;
  }

  const found1 = async () => {
    setFailed(null);
    try {
      const made = await openStudio(me.ring, choice.areaId, { create: true, name: t('app.view.cantorium') });
      onChanged();
      if (made !== null) setGoing(made.library);
    } catch (e) {
      setFailed(errorWords(e, t, true));
      throw e;
    }
  };
  const picked = writable.find((s) => s.libraryId === target) ?? writable[0];

  return (
    <div className="ct-page">
      {header}
      <p className="wk-lede">{t('cantorium.fromLibrary.noStudio', { area: area?.name ?? choice.libraryName })}</p>
      {mayFound && (
        <div className="wk-actions">
          <WorkButton label={t('cantorium.fromLibrary.found', { area: area?.name ?? choice.libraryName })} icon="plus" run={found1} />
        </div>
      )}
      {writable.length > 0 && (
        <form className="wk-form" onSubmit={(e) => { e.preventDefault(); if (picked !== undefined) setGoing(picked); }}>
          <label className="wk-field">
            <span>{t('cantorium.fromLibrary.other')}</span>
            <select value={picked?.libraryId ?? ''} onChange={(e) => setTarget(e.target.value)}>
              {writable.map((s) => <option key={s.libraryId} value={s.libraryId}>{s.name || t('app.view.cantorium')}</option>)}
            </select>
          </label>
          <div className="wk-actions"><button type="submit" className="wk-btn">{t('common.next')}</button></div>
        </form>
      )}
      {!mayFound && writable.length === 0 && <p className="wk-note">{t('cantorium.fromLibrary.nowhere')}</p>}
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}

function Target({ me, library, choice }: { me: Me; library: OpenLibrary; choice: ScoreFileChoice }) {
  const t = useT();
  const { studio, failed } = useStudio(me.ring, library);
  if (studio === null) return failed !== null ? <p className="wk-error">{errorWords(failed, t)}</p> : <Loading shape="card" />;
  return (
    <div className="ct-page">
      <PageHeader title={t('cantorium.fromLibrary.title')} meta={library.name} />
      <NewSession
        me={me} studio={studio} preset={choice}
        onClose={() => { window.location.hash = studioPath(library.libraryId); }}
        onMade={(id) => { window.location.hash = sessionPath(library.libraryId, id); }}
      />
    </div>
  );
}
