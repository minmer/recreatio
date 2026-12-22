/**
 * A BUILDING BLOCK'S PAGE (2026-12-23) — `kazania/bloki/<block>`: its points, and the usage table — rows the texts that include
 * it (what each leaves out, in which order it takes the points) and under each its deliveries; columns the block's points;
 * a cell says used / left out, or said at a minute — a click plays exactly that stretch (`blockPlayer.tsx`). Below: the
 * book (chapters that include the block, texts it was made from or that were made from it — `parallels` basis/derived) and
 * the blocks it stands in. Model: `blockUsage.ts`.
 */

import { useCallback, useMemo } from 'react';

import { useT } from '../../../core/i18n';
import { str, type LibEntry } from '../../../library/libraryKinds';
import { viewPath } from '../../../routes';
import { pointLine } from '../../sermon';
import { blockUsage, derivationsOf, type BlockUse } from '../blockUsage';
import { blockPath, homePath, sermonPath } from '../modes';
import { PlayerBusContext } from '../playerBus';
import { placesOf } from '../sermonModel';
import { SermonPlayer, type OpenFile } from '../SermonPlayer';
import type { SermonDesk } from '../useSermonDesk';
import { useBlockPlayer } from './blockPlayer';
import { outlineNumbers, shortDate, UsageTable } from './UsageTable';
import { timeText } from '../../sermon';

export function BlockPage({ desk, blockId }: { desk: SermonDesk; blockId: string }) {
  const t = useT();
  const { store } = desk;
  const lib = desk.library.libraryId;
  const block = store.get(blockId) ?? store.byKey(blockId);
  const revision = store.revision;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const usage = useMemo(() => (block === undefined ? null : blockUsage(block, store, desk.stations)), [block, store, revision, desk.stations]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const derived = useMemo(() => (block === undefined ? [] : derivationsOf(block, store)), [block, store, revision]);
  const deliveries = useMemo(() => new Map((usage?.uses ?? []).flatMap((u) => u.deliveries.map((d) => [d.delivery.id, d.delivery] as const))), [usage]);
  const playerState = useBlockPlayer(deliveries);
  const openFile = useCallback<OpenFile>((ref) => store.openFile(ref), [store]);

  if (block === undefined || usage === null) {
    return (
      <div className="sb-page" data-block-page="missing">
        <p className="wk-empty">{t('sermonBlocks.page.missing')}</p>
        <a className="wk-link" href={homePath(lib, 'bloki')}>{t('sermonBlocks.page.allBlocks')}</a>
      </div>
    );
  }

  const title = str(block.data, 'title').trim() || t('common.untitled');
  const summary = str(block.data, 'summary').trim();
  const numbers = outlineNumbers(usage.columns);
  const textLink = (text: LibEntry, point: string | null = null, delivery: string | null = null): string =>
    desk.byId.has(text.id) ? sermonPath(lib, text.id, null, point, delivery) : viewPath('scriptorium', lib, text.id);
  const sermonUses = usage.uses.filter((u) => !u.inBlock && desk.byId.has(u.text.id));
  const bookUses = usage.uses.filter((u) => !u.inBlock && !desk.byId.has(u.text.id));
  const inBlocks = usage.uses.filter((u) => u.inBlock);
  const leftOutTimes = (column: string): number => usage.uses.filter((u) => !u.inBlock && u.plan.some((c) => c.column === column && !c.taken)).length;
  const asked = playerState.asked;
  const playing = playerState.delivery;
  const playingUse = playing === null ? undefined : usage.uses.find((u) => u.deliveries.some((d) => d.delivery.id === playing.id));
  const playingRow = playingUse?.deliveries.find((d) => d.delivery.id === playing?.id);
  const placeOf = (u: BlockUse): string => {
    const at = placesOf(u.text.id, store)[0];
    return at === undefined ? '' : [str(at.model.project.data, 'title'), ...at.path.map((n) => n.title)].filter((x) => x.trim() !== '').join(' › ');
  };

  return (
    <PlayerBusContext.Provider value={playerState.bus}>
      <div className="sb-page" data-block-page={block.id}>
        <header className="sb-head">
          <p className="sb-kicker"><a className="wk-link" href={homePath(lib, 'bloki')}>{t('sermonBlocks.page.allBlocks')}</a></p>
          <h1 className="wk-h1 sb-title">{title}</h1>
          {summary !== '' && <p className="wk-lede">{summary}</p>}
          <p className="sb-facts" data-block-facts="">
            <span className="wk-tag">{t('sermonBlocks.page.usedIn', { count: usage.texts })}</span>
            <span className="wk-tag">{t('sermonBlocks.page.saidIn', { count: usage.deliveries })}</span>
            <a className="wk-link-btn" href={viewPath('scriptorium', lib, block.id)}>{t('sermonBlocks.page.edit')}</a>
          </p>
        </header>

        <section className="sb-section" aria-label={t('sermonBlocks.page.points')}>
          <h2 className="wk-h2">{t('sermonBlocks.page.points')}</h2>
          {usage.columns.length === 0 ? <p className="wk-empty">{t('sermonBlocks.page.noPoints')}</p> : (
            <ol className="sb-points">
              {usage.columns.map((c) => {
                const said = usage.saidTimes.get(c.id) ?? 0;
                const left = leftOutTimes(c.id);
                return (
                  <li key={c.id} className="sb-point" data-depth={c.depth} data-block-point={c.id}>
                    <span className="sb-no">{numbers.get(c.id)}</span>
                    <span className="sb-point-text">{pointLine(c.text, store, 300) || t('sermonBlocks.page.emptyPoint')}</span>
                    <span className="sb-point-facts">
                      {said > 0 && <span className="wk-tag wk-tag-ok">{t('sermonBlocks.page.saidTimes', { count: said })}</span>}
                      {left > 0 && <span className="wk-tag">{t('sermonBlocks.page.leftOutTimes', { count: left })}</span>}
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        <section className="sb-section" aria-label={t('sermonBlocks.page.usage')}>
          <h2 className="wk-h2">{t('sermonBlocks.page.usage')}</h2>
          {sermonUses.length + bookUses.length === 0
            ? <p className="wk-empty">{t('sermonBlocks.page.unused')}</p>
            : <UsageTable usage={usage} uses={[...sermonUses, ...bookUses]} numbers={numbers} look={store} link={textLink} onPlay={playerState.playPoint} />}
        </section>

        {(bookUses.length > 0 || derived.length > 0 || inBlocks.length > 0) && (
          <section className="sb-section" aria-label={t('sermonBlocks.page.book')}>
            <h2 className="wk-h2">{t('sermonBlocks.page.book')}</h2>
            <ul className="sb-links">
              {bookUses.map((u) => (
                <li key={`${u.text.id}:${u.via}`}>
                  <span className="sb-rel">{t('sermonBlocks.page.chapterIncludes')}</span>{' '}
                  <a className="wk-link" href={textLink(u.text)}>{str(u.text.data, 'title') || t('common.untitled')}</a>
                  {placeOf(u) !== '' && <span className="sb-meta"> — {placeOf(u)}</span>}
                </li>
              ))}
              {derived.map((d) => (
                <li key={d.text.id} data-derivation={d.relation}>
                  <span className="sb-rel">{d.relation === 'basis' ? t('sermonBlocks.page.madeFrom') : t('sermonBlocks.page.basisOf')}</span>{' '}
                  <a className="wk-link" href={textLink(d.text)}>{str(d.text.data, 'title') || t('common.untitled')}</a>
                </li>
              ))}
              {inBlocks.map((u) => (
                <li key={`${u.text.id}:${u.via}`}>
                  <span className="sb-rel">{t('sermonBlocks.page.insideBlock')}</span>{' '}
                  <a className="wk-link" href={blockPath(lib, u.text.id)}>{str(u.text.data, 'title') || t('common.untitled')}</a>
                </li>
              ))}
            </ul>
          </section>
        )}

        {playing !== null && (
          <div className="sb-bar" role="region" aria-label={t('sermonBlocks.player.label')} data-block-player="">
            <p className="sb-bar-head">
              <span className="sb-bar-what">
                {t('sermonBlocks.player.what', {
                  text: playingUse === undefined ? '' : str(playingUse.text.data, 'title') || t('common.untitled'),
                  date: playingRow === undefined ? '' : shortDate(playingRow.date, t.lang)
                })}
                {asked !== null && <> · {t('sermonBlocks.player.stretch', { no: numbers.get(asked.path.slice((playingUse?.via.length ?? 0) + 1)) ?? '', from: timeText(asked.from), to: asked.to === null ? '…' : timeText(asked.to) })}</>}
              </span>
              <button type="button" className="wk-icon-btn" aria-label={t('sermonBlocks.player.close')} onClick={playerState.close}>×</button>
            </p>
            {!playerState.playable && <p className="wk-note">{t('sermonBlocks.player.cannot')}</p>}
            <SermonPlayer data={playing.data} player={playerState.player} openFile={openFile} onTime={playerState.onTime} />
          </div>
        )}
      </div>
    </PlayerBusContext.Provider>
  );
}
