/**
 * DIE ANSICHT DES BAUSTEINS „VORBEREITETE SITZUNG" (`play.tsx`): was der Besucher ändern darf, dann die Entscheidung — allein oder mit
 * einer Gruppe. Gespielt wird im ganzen Fenster (`FullFrame`), der Baustein selbst darf klein sein.
 *
 * Die Gruppe ist eine vorübergehende Sitzung (`cogita/contest/temporary.ts`): zwei Stunden, ohne Konto, je Baustein und Browser eine;
 * eine neue löscht die vorige. Nach dem Neuladen steht sie noch da.
 */

import { useEffect, useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { newId } from '../../core/ids';
import { AlonePlay } from '../../cogita/play/AlonePlay';
import { GroupPlay, spanOf } from '../../cogita/play/GroupPlay';
import { allowed, deckOf, pickOf, poolOf, rulesForPick, sizeOf, type PlayPick } from '../../cogita/play/playModel';
import { serverNow, useServerClock, useTick } from '../../cogita/contest/clock';
import { readTheme } from '../../cogita/contest/contestModel';
import { createTemporary, endTemporary, keepGame, keptGame, secondsLeftOf, type TemporaryGame } from '../../cogita/contest/temporary';
import { NumberField, Choice } from '../../cogita/contest/RulesForm';
import type { Learner } from '../../cogita/learn';
import { loadSession } from '../../cogita/live';
import { usePageBase } from '../../cogita/pageBase';
import type { CogitaLibrary } from '../../cogita/store';
import { CogitaContext, useAsync } from '../../cogita/ui';
import { askText } from '../../ui/dialogs';
import { FullFrame } from '../../ui/FullFrame';
import { Loading } from '../../ui/Loading';
import type { PartContext } from '../part';
import type { PlayConfig } from './play';
import '../../cogita/cogita.css';
import '../../cogita/play.css';

export function PlayView({ config, ctx }: { config: PlayConfig; ctx: PartContext }) {
  const t = useT();
  const { lib, ctx: cg } = usePageBase(config.library, undefined, config.revision || config.towers[0] || config.questions[0]);
  const head = config.title === '' ? null : <h2 className="wk-card-title">{config.title}</h2>;
  if (lib == null || cg === null) return <>{head}{lib === undefined ? <Loading /> : <p className="wk-card-muted">{t('moduleDataCogita.v.closed')}</p>}</>;
  return <CogitaContext.Provider value={cg}>{head}<Play lib={lib} config={config} moduleId={ctx.moduleId} /></CogitaContext.Provider>;
}

/** Was der Dienst nicht wollte, in den Worten der Seite. */
const refused = (e: unknown, t: ReturnType<typeof useT>): string => {
  const status = (e as { status?: unknown } | null)?.status;
  if (status === 404) return t('pagePlay.view.notOffered');
  if (status === 429) return t('pagePlay.view.tooMany');
  if (status === 503) return t('pagePlay.view.notYet');
  return e instanceof Error && e.message !== '' ? e.message : t('pagePlay.view.failed');
};

/** Der Baustein über einer offenen Baza (auch für den Prüflauf im Browser, `scripts/play-drive.mjs`). */
export function Play({ lib, config, moduleId, slot = '', learner = null }: {
  lib: CogitaLibrary;
  config: PlayConfig;
  /** Der Baustein der Seite — ihn nennt der Dienst, wenn eine Gruppe entsteht. */
  moduleId: string;
  /** Mehrere Sitzungen in einem Baustein („Wybór nauki"): welche — jede behält ihr eigenes offenes Spiel. */
  slot?: string;
  /** Wer allein spielt, sammelt seine Antworten hier (nur als Weg im „Wybór nauki"; der Baustein allein speichert nichts). */
  learner?: Learner | null;
}) {
  const kept = slot === '' ? moduleId : `${moduleId}:${slot}`;
  const t = useT();
  const V = 'pagePlay.view';
  const [open, setOpen] = useState<'alone' | 'group' | null>(null);
  const [game, setGame] = useState<TemporaryGame | null>(() => (config.modes === 'alone' ? null : keptGame(kept, Date.now())));
  const [making, setMaking] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [wanted, setWanted] = useState<PlayPick | null>(null);
  const pool = useAsync(() => poolOf(lib, config, ''), [lib, lib.revision, config.revision, config.towers.join(), config.questions.join()]);
  const size = useMemo(() => (pool == null ? 0 : sizeOf(pool)), [pool]);
  const pick = allowed(config, size, wanted ?? pickOf(config, size));
  /* Die Fragen des offenen Spiels: mit seinem Samen — nach dem Neuladen dieselben. */
  const gameSeed = game?.seed ?? null;
  const gamePool = useAsync(gameSeed === null || open !== 'group' ? null : () => poolOf(lib, config, gameSeed), [lib, gameSeed, open === 'group']);

  /* Steht die gemerkte noch? (gelöscht, abgelaufen, von einem anderen Tab ersetzt) */
  useEffect(() => {
    if (game === null) return;
    void loadSession(game.row.sessionId, { host: game.host }).catch((e: unknown) => { if ((e as { status?: unknown } | null)?.status === 404) { keepGame(kept, null); setGame(null); } });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const invite = async () => {
    if (making) return;
    setMaking(true);
    setNote(null);
    try {
      const seed = newId();
      const cards = deckOf(await poolOf(lib, config, seed), pick);
      const made = await createTemporary({
        moduleId, libraryId: lib.libraryId, title: config.title || t(`${V}.defaultTitle`), mode: pick.mode, rules: rulesForPick(config, pick), theme: readTheme(config.theme),
        cards: cards.map((c) => c.key), raceSeconds: config.minutes * 60, seed, previous: game
      });
      keepGame(kept, made);
      setGame(made);
      setOpen('group');
    } catch (e) {
      setNote(refused(e, t));
    } finally {
      setMaking(false);
    }
  };
  const end = async () => {
    if (game !== null) await endTemporary(game).catch((e: unknown) => { if ((e as { status?: unknown } | null)?.status !== 404) throw e; });
    keepGame(kept, null);
    setGame(null);
    setOpen(null);
  };

  if (pool === undefined) return <Loading />;
  if (size === 0) return <p className="wk-card-muted">{t(`${V}.none`)}</p>;
  const title = config.title || t(`${V}.defaultTitle`);
  const mayAlone = config.modes !== 'group';
  const mayGroup = config.modes !== 'alone';

  return (
    <div className="cg cg-quiz" data-play-choose="">
      <p className="wk-card-muted" data-play-summary="">
        {t(`${V}.questions`, { count: pick.count })} · {pick.mode === 'race' ? t(`${V}.raceFor`, { count: config.minutes }) : pick.seconds > 0 ? t(`${V}.each`, { count: pick.seconds }) : t(`${V}.noClock`)}
      </p>
      {config.change.length > 0 && <PickForm config={config} size={size} pick={pick} onChange={setWanted} />}
      {game !== null && mayGroup && <Running game={game} busy={making} onOpen={() => setOpen('group')} onEnd={end} />}
      <div className="wk-actions">
        {mayAlone && <button type="button" className="wk-btn" onClick={() => setOpen('alone')} data-play-alone="">{t(`${V}.alone`)}</button>}
        {mayGroup && (
          <button type="button" className={mayAlone ? 'wk-btn wk-btn-line' : 'wk-btn'} disabled={making} data-play-group=""
            onClick={async () => { if (game === null || await askText(t('pagePlay.group.newAsk'))) void invite(); }}>
            {making ? t(`${V}.creating`) : game === null ? t(`${V}.group`) : t('pagePlay.group.new')}
          </button>
        )}
      </div>
      {mayGroup && game === null && <p className="wk-card-muted">{t(`${V}.groupSays`)}</p>}
      {note !== null && <p className="wk-error" role="alert" data-play-note="">{note}</p>}
      {open === 'alone' && (
        <FullFrame title={title} startOpen onExit={() => setOpen(null)} what="play">
          <AlonePlay lib={lib} config={config} pick={pick} learner={learner} via={`play:${kept}`} onExit={() => setOpen(null)} />
        </FullFrame>
      )}
      {open === 'group' && game !== null && (
        <FullFrame title={title} startOpen onExit={() => setOpen(null)} what="play-group">
          <GroupPlay key={game.row.sessionId} game={game} pool={gamePool?.cards ?? null} making={making} onNew={() => void invite()} onEnd={end} />
          {note !== null && <p className="wk-error" role="alert">{note}</p>}
        </FullFrame>
      )}
    </div>
  );
}

/** Das offene Spiel dieses Browsers — zurück hinein, solange es lebt. */
function Running({ game, busy, onOpen, onEnd }: { game: TemporaryGame; busy: boolean; onOpen: () => void; onEnd: () => Promise<void> }) {
  const t = useT();
  useServerClock();
  useTick(5000);
  const left = secondsLeftOf(game, serverNow());
  return (
    <div className="wk-note cg-row" data-play-running={left}>
      <span>{left > 0 ? t('pagePlay.group.running', { time: spanOf(left) }) : t('pagePlay.group.overTitle')}</span>
      {left > 0 && <button type="button" className="wk-btn is-small" disabled={busy} onClick={onOpen} data-play-return="">{t('pagePlay.group.return')}</button>}
      <button type="button" className="wk-link-btn" disabled={busy} onClick={async () => { if (left === 0 || await askText(t('pagePlay.group.endAsk'))) void onEnd().catch(() => undefined); }}>{t('pagePlay.group.end')}</button>
    </div>
  );
}

/** Was der Besitzer freigibt. */
function PickForm({ config, size, pick, onChange }: { config: PlayConfig; size: number; pick: PlayPick; onChange: (p: PlayPick) => void }) {
  const t = useT();
  const may = new Set(config.change);
  const P = 'pagePlay.pick';
  return (
    <div className="cg-ct-grid" data-play-pick="">
      {may.has('count') && <NumberField label={t(`${P}.count`)} value={pick.count} min={1} max={size} onChange={(n) => onChange({ ...pick, count: n })} data="pick-count" />}
      {may.has('mode') && <Choice label={t(`${P}.mode`)} value={pick.mode} onChange={(v) => onChange({ ...pick, mode: v })} data="pick-mode" options={[{ value: 'live', label: t('pagePlay.edit.live') }, { value: 'race', label: t('pagePlay.edit.race') }]} />}
      {may.has('seconds') && pick.mode === 'live' && <NumberField label={t(`${P}.seconds`)} value={pick.seconds} min={0} max={600} onChange={(n) => onChange({ ...pick, seconds: n })} data="pick-seconds" />}
      {may.has('order') && <Choice label={t(`${P}.order`)} value={pick.order} onChange={(v) => onChange({ ...pick, order: v })} data="pick-order" options={[{ value: 'shuffled', label: t('pagePlay.edit.shuffled') }, { value: 'fixed', label: t('pagePlay.edit.fixed') }]} />}
    </div>
  );
}
