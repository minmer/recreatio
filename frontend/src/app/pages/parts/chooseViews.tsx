/**
 * DIE ANSICHT DES BAUSTEINS „WYBÓR NAUKI" (`choose.tsx`, `cogita-choose`) — erst geladen, wenn eine Seite ihn zeigt. Liest die
 * Baza so, wie dieser Leser sie lesen darf (`cogita/pageBase.ts`; sonst der Satz „kein Zugang"), lernt als die Person der Seite
 * (`pageLearner.tsx`) und zeichnet die Kacheln; was ein Klick öffnet, steht im ganzen Fenster:
 *
 * <code>
 *   Odkrywaj świat   die Weltkarte als Spiel (`MapStartsFull`): ihr × / Esc / zurück führt zur Seite (`MapFullLeave`)
 *   Opowieści        `FullFrame` mit der Liste der Odcinki → der Spieler (`cogita/choose/ChooseFull.tsx`, nachgeladen)
 *   Karty pracy      `FullFrame` mit der Liste der Arkusze → der Lauf
 *   zurück           „‹" eines Eintrags zur Liste (kam er ohne sie: zur Seite), „‹ Wróć do strony", ×, Esc, zurück des Browsers
 * </code>
 */

import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { useT, type T } from '../../core/i18n';
import { useBackStep } from '../../chat/backStep';
import { answersArea } from '../../cogita/answersTo';
import { closeItem, isWorldData, markOf, openItem, openTile, PEEK, visibleTiles, type Mark, type Open, type Tile, type TileContent } from '../../cogita/choose/chooseModel';
import { episodesOf } from '../../cogita/episode/episodeLib';
import { positionRef } from '../../cogita/episode/episodeModel';
import { EPISODE_POSITION, readWorksheet } from '../../cogita/layers/layers';
import { positionFor, type Learner } from '../../cogita/learn';
import { usePageBase } from '../../cogita/pageBase';
import { LearnerLine, usePageLearner } from '../../cogita/pageLearner';
import type { CogitaLibrary } from '../../cogita/store';
import { CogitaContext, type CogitaCtx } from '../../cogita/ui';
import { WORKSHEET_POSITION } from '../../cogita/worksheet/worksheetModel';
import { MapFullLeave, MapStartsFull } from '../../cogita/worldmap/mapCore';
import { Icon, type IconName } from '../../ui/icons';
import { later } from '../../ui/later';
import { Loading } from '../../ui/Loading';
import { isTall, partSize, type PartContext } from '../part';
import type { ChooseConfig } from './choose';
import '../../cogita/choose/choose.css';

const ViewView = later(() => import('./viewViews').then((m) => m.ViewView));
const ChooseFull = later(() => import('../../cogita/choose/ChooseFull').then((m) => m.ChooseFull));

const ICON: Readonly<Record<Tile, IconName>> = { world: 'map', stories: 'book', worksheets: 'task' };

/** Ein Eintrag einer Kachel, wie er in der Vorschau steht. */
export interface TileItem {
  readonly id: string;
  readonly name: string;
  readonly mark: Mark;
}

/** Was die Baza für die Kacheln hat — und die Einträge mit dem Stand des Lernenden. */
export function contentOf(lib: CogitaLibrary, view: string, learner: Learner | null): TileContent & { readonly items: Readonly<Record<'stories' | 'worksheets', readonly TileItem[]>> } {
  const views = lib.docs('view');
  const own = view === '' ? undefined : views.find((d) => d.id === view);
  /* Die eigene Wahl gilt, auch wenn sie keine Weltkarte ist (dann ein Krajobraz); sonst die erste Weltkarte der Baza (keine Teilwelt einer Klasse). */
  const world = own?.id ?? views.find((d) => isWorldData(d.data))?.id ?? null;
  const positions = learner?.progress.positions;
  const stories = episodesOf(lib).map((e): TileItem => ({
    id: e.id, name: e.name,
    mark: markOf(positionFor(positions, { id: EPISODE_POSITION(e.id), ...(e.ref === undefined ? {} : { ref: positionRef(e.ref) }) }))
  }));
  const worksheets = lib.docs('worksheet').map((d) => readWorksheet(d.id, d.data)).map((w): TileItem => ({
    id: w.id, name: w.name, mark: markOf(positions?.get(WORKSHEET_POSITION(w.id)))
  }));
  return { world, stories: stories.length, worksheets: worksheets.length, items: { stories, worksheets } };
}

const tileTitle = (t: T, tile: Tile, c: ChooseConfig): string => c.own[tile].title || t(`cogitaChoose.tile.${tile}`);
const tileSays = (t: T, tile: Tile, c: ChooseConfig): string => c.own[tile].text || t(`cogitaChoose.tile.${tile}Says`);

/** Solange er steht, nimmt „zurück" des Browsers ihn fort. */
function BackStep({ onBack }: { onBack: () => void }) {
  useBackStep(onBack);
  return null;
}

export function ChooseView({ config, ctx }: { config: ChooseConfig; ctx: PartContext }) {
  const { lib, ctx: cg } = usePageBase(config.library);
  const visitor = usePageLearner(lib, answersArea(config.answers));
  return <ChooseBody config={config} ctx={ctx} lib={lib} cg={cg} learner={visitor.learner} line={lib == null ? null : <LearnerLine learner={visitor} lib={lib} />} />;
}

/** Der Baustein mit gegebener Baza und gegebenem Lernenden — so lässt er sich ohne Dienst zeichnen (`app-learn-choice-check.mjs`). */
export function ChooseBody({ config, ctx, lib, cg, learner, line, initial = null }: {
  config: ChooseConfig; ctx: PartContext; lib: CogitaLibrary | null | undefined; cg: CogitaCtx | null; learner: Learner | null; line: ReactNode;
  /** Was gleich offen ist (nur Prüfungen). */
  initial?: Open | null;
}) {
  const t = useT();
  const [open, setOpen] = useState<Open | null>(initial);
  const [, setTick] = useState(0);
  useEffect(() => (learner === null ? undefined : learner.subscribe(() => setTick((n) => n + 1))), [learner]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- neu mit der Baza und dem Stand des Lernenden
  const content = useMemo(() => (lib == null ? null : contentOf(lib, config.view, learner)), [lib, lib?.revision, config.view, learner, learner?.progress]);
  const title = config.title;

  if (lib === undefined) return <>{title !== '' && <h2 className="wk-card-title">{title}</h2>}<Loading /></>;
  if (lib === null || cg === null || content === null) {
    return <>{title !== '' && <h2 className="wk-card-title">{title}</h2>}<p className="wk-card-muted" data-choose-closed="">{t('moduleDataCogita.v.closed')}</p></>;
  }

  const tiles = visibleTiles(config.tiles, content);
  const strip = ctx.size.height === 'strip' && ctx.whole !== true;
  const peek = strip || ctx.size.width === 'narrow' ? 0 : isTall(ctx) ? PEEK.tall : PEEK.block;
  const close = () => {
    if (typeof document !== 'undefined' && document.fullscreenElement != null) void document.exitFullscreen().catch(() => undefined);
    setOpen(null);
  };
  const click = (tile: Tile) => setOpen(openTile(tile, tile === 'world' ? [] : content.items[tile].map((x) => x.id)));
  const summary = (tile: Tile): string => {
    if (tile === 'world') return t('cogitaChoose.view.worldOpen');
    const items = content.items[tile];
    const done = items.filter((x) => x.mark === 'done').length;
    const count = t(`cogitaChoose.view.${tile}Count`, { count: items.length });
    return done === 0 ? count : t('cogitaChoose.view.withDone', { what: count, done });
  };

  return (
    <CogitaContext.Provider value={cg}>
      <div className={`cg-choose${strip ? ' is-strip' : ''}`} data-choose={tiles.map((x) => x.tile).join(',')} data-choose-size={strip ? 'strip' : isTall(ctx) ? 'tall' : 'block'}>
        {title !== '' && <h2 className="wk-card-title">{title}</h2>}
        {tiles.length === 0 ? <p className="wk-card-muted" data-choose-empty="">{t('cogitaChoose.view.nothing')}</p> : strip ? (
          <div className="cg-choose-chips">
            {tiles.map(({ tile }) => (
              <button key={tile} type="button" className="wk-btn wk-btn-line" onClick={() => click(tile)} data-choose-tile={tile}>
                <Icon name={ICON[tile]} />{tileTitle(t, tile, config)}
              </button>
            ))}
          </div>
        ) : (
          <div className="cg-choose-tiles" data-count={tiles.length}>
            {tiles.map(({ tile }) => {
              const items = tile === 'world' ? [] : content.items[tile];
              const shown = items.slice(0, peek);
              return (
                <section key={tile} className={`cg-choose-tile is-${tile}`} data-choose-tile={tile}>
                  <button type="button" className="cg-choose-tile-open" onClick={() => click(tile)} data-choose-open={tile}>
                    <span className="cg-choose-icon" aria-hidden="true"><Icon name={ICON[tile]} /></span>
                    <strong className="cg-choose-name">{tileTitle(t, tile, config)}</strong>
                    <span className="cg-choose-says">{tileSays(t, tile, config)}</span>
                    <span className="cg-choose-count">{summary(tile)}</span>
                  </button>
                  {shown.length > 0 && tile !== 'world' && (
                    <ul className="cg-choose-peek">
                      {shown.map((x) => (
                        <li key={x.id}>
                          <button type="button" className="cg-choose-item" onClick={() => setOpen(openItem(tile, x.id, false))} data-choose-item={x.id} data-mark={x.mark}>
                            <span className="cg-choose-item-name">{x.name}</span>
                            {x.mark !== 'new' && <span className={`cg-choose-mark is-${x.mark}`}>{x.mark === 'done' ? `✓ ${t('cogitaChoose.mark.done')}` : t('cogitaChoose.mark.started')}</span>}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {items.length > shown.length && shown.length > 0 && (
                    <button type="button" className="wk-link-btn cg-choose-all" onClick={() => setOpen({ tile, item: null, direct: false })} data-choose-all={tile}>
                      {t('cogitaChoose.view.all', { count: items.length })}
                    </button>
                  )}
                </section>
              );
            })}
          </div>
        )}
        {!strip && isTall(ctx) && line}
      </div>
      {open !== null && open.tile === 'world' && content.world !== null && (
        /* Die Welt in ihrem eigenen Spiel im ganzen Fenster; verlassen — zurück zur Seite. */
        <MapStartsFull.Provider value>
          <MapFullLeave.Provider value={close}>
            <BackStep onBack={close} />
            <div className="cg-choose-world" data-choose-world={content.world}>
              <ViewView config={{ title: '', library: config.library, view: content.world, mode: 'krajobraz', answers: config.answers, rewards: '', switching: false }}
                ctx={{ moduleId: `${ctx.moduleId}-world`, size: partSize({ colSpan: 6, rowSpan: 5 }), whole: true }} />
            </div>
          </MapFullLeave.Provider>
        </MapStartsFull.Provider>
      )}
      {open !== null && open.tile !== 'world' && (
        <ChooseFull lib={lib} learner={learner} open={open} title={tileTitle(t, open.tile, config)}
          onOpen={(item, revision) => setOpen({ ...openItem(open.tile as Exclude<Tile, 'world'>, item, true), ...(revision === true ? { revision } : {}) })}
          onBackItem={() => setOpen(closeItem(open))} onClose={close} />
      )}
    </CogitaContext.Provider>
  );
}
