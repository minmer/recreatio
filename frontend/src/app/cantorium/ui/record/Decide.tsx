/**
 * 2026-12-27 — KEEP · DISCARD (documentation/CANTORIUM.md "Keep or discard"): the one place where a new recording is decided, after a take and
 * after the rounds of a place. One recording: a short verdict and three large answers with keys. Several: side by side, the best one
 * first, each heard, kept or discarded by itself, and „keep only the best” with one press. A discarded one says how long it can be
 * taken back. `UndecidedBox`: what still waits from earlier.
 */

import type { ReactNode } from 'react';
import { fmtDate, useT } from '../../../core/i18n';
import { toast } from '../../../ui/dialogs';
import type { LibraryStore } from '../../../library/libraryStore';
import type { DraftVerdict } from '../../analysis/verdict';
import { studioIndex } from '../../store/docs';
import { againstOf } from '../../store/sung';
import { errorWords } from '../errors';
import { rowName } from '../rowNames';
import { Answer, PlayButton, useKeys } from '../regie/Card';
import type { Waits } from '../regie/roomSound';
import { useVerdict } from '../session/analyse';
import { clockLabel } from '../session/sessionScore';
import { OctaveNote } from './SungNotes';
import { discard, keep, takeBack, tell, useUndecided, type Undecided, type UndecidedLane } from './undecided';
import '../regie/regie.css';

export interface DecideRow {
  readonly lane: UndecidedLane;
  readonly label: string;
  /** null: still being listened to. */
  readonly verdict: DraftVerdict | null;
  /** Its points: the best one first. */
  readonly value?: number;
  readonly note?: ReactNode;
  /** Octaves the recording lies from what was chosen. */
  readonly octave?: number;
}

interface DecideProps {
  readonly rows: readonly DecideRow[];
  readonly playing: string | null;
  /** The one that is `playing` is still on its way. */
  readonly waits?: Waits | null;
  readonly onPlay: (id: string) => void;
  readonly onKeep: (ids: readonly string[]) => void;
  readonly onDiscard: (ids: readonly string[]) => void;
  /** „Discard and sing again”; null: not here. */
  readonly onAgain: (() => void) | null;
  readonly canWrite: boolean;
  /** The keys belong to this one (one at a time on a screen). */
  readonly keys: boolean;
}

export function Decide({ rows, playing, waits = null, onPlay, onKeep, onDiscard, onAgain, canWrite, keys }: DecideProps) {
  const t = useT();
  const open = rows.filter((r) => r.lane.state === 'open'), first = open[0], one = rows.length === 1, ids = open.map((r) => r.lane.id);
  const again = onAgain === null ? null : () => { onDiscard(ids); onAgain(); };
  useKeys(keys && first !== undefined ? {
    ' ': () => onPlay(playing ?? first.lane.id), delete: () => onDiscard(ids), backspace: () => onDiscard(ids),
    ...(canWrite ? { enter: () => { onDiscard(ids.slice(1)); onKeep([first.lane.id]); } } : {}), ...(again === null ? {} : { r: again })
  } : {});
  const say = (r: DecideRow): ReactNode => (
    <p className="ct-rg-phase" role="status" aria-live="polite" data-ct="verdict" data-verdict={r.verdict ?? 'wait'}>{t(`cantoriumRecord.decide.verdict.${r.verdict ?? 'wait'}`)}</p>
  );
  return (
    <div className="ct-rg ct-rg-decide" data-ct="decide">
      {one
        ? rows.map((r) => (r.lane.state === 'open'
          ? <div key={r.lane.id} className="ct-rg-decide-one">{say(r)}{r.note}<PlayButton on={playing === r.lane.id} label={t(playing === r.lane.id ? 'cantoriumRecord.decide.pause' : 'cantoriumRecord.decide.play')} onClick={() => onPlay(r.lane.id)} keyName={t('cantoriumRegie.key.space')} waits={playing === r.lane.id ? waits : null} /></div>
          : <Settled key={r.lane.id} row={r} />))
        : (
          <ol className="ct-rg-list" data-ct="rounds">
            {rows.map((r) => (
              <li key={r.lane.id} data-lane={r.lane.id} data-state={r.lane.state}>
                {r.lane.state !== 'open' ? <Settled row={r} /> : (
                  <>
                    <span className="ct-rg-list-main"><b>{r.label}</b> {t(`cantoriumRecord.decide.verdict.${r.verdict ?? 'wait'}`)} {r.note}</span>
                    <PlayButton on={playing === r.lane.id} label={t(playing === r.lane.id ? 'cantoriumRecord.decide.pause' : 'cantoriumRecord.decide.play')} onClick={() => onPlay(r.lane.id)} waits={playing === r.lane.id ? waits : null} />
                    {canWrite && <button type="button" className="ct-rg-side" onClick={() => onKeep([r.lane.id])} data-ct="lane-keep">{t('cantoriumRecord.decide.keep')}</button>}
                    <button type="button" className="ct-rg-side" onClick={() => onDiscard([r.lane.id])} data-ct="lane-discard">{t('cantoriumRecord.decide.discard')}</button>
                  </>
                )}
              </li>
            ))}
          </ol>
        )}
      {first !== undefined && (
        <div className="ct-rg-answers">
          {canWrite && <Answer id="keep-take" strong icon="check" label={t(open.length > 1 ? 'cantoriumRecord.decide.best' : 'cantoriumRecord.decide.keep')} keyName={t('cantoriumRegie.key.enter')} onClick={() => { onDiscard(ids.slice(1)); onKeep([first.lane.id]); }} />}
          <Answer id="discard-take" icon="trash" label={t(open.length > 1 ? 'cantoriumRecord.decide.discardAll' : 'cantoriumRecord.decide.discard')} keyName={t('cantoriumRecord.decide.delete')} onClick={() => onDiscard(ids)} />
          {again !== null && <Answer id="sing-again" icon="mic" label={t(open.length > 1 ? 'cantoriumRecord.decide.allAgain' : 'cantoriumRecord.decide.again')} keyName="R" onClick={again} />}
        </div>
      )}
    </div>
  );
}

/** A lane that is decided: what became of it, and the way back. */
function Settled({ row }: { row: DecideRow }) {
  const t = useT();
  const { lane, label } = row, minutes = lane.until === null ? 0 : Math.max(1, Math.ceil((lane.until - Date.now()) / 60_000));
  return (
    <span className="ct-rg-list-main" data-ct="settled" data-state={lane.state}>
      <b>{label}</b>{' '}
      {lane.state === 'discarded' ? t('cantoriumRecord.decide.discarded', { count: minutes })
        : lane.state === 'saving' ? t('cantoriumRecord.decide.saving', { pct: Math.round(lane.done * 100) })
          : lane.state === 'waiting' ? t('cantoriumRecord.decide.waiting', { why: lane.error === undefined ? '' : errorWords(lane.error, t) }) : t('cantoriumRecord.decide.kept')}
      {lane.state === 'discarded' && <> <button type="button" className="ct-rg-side" onClick={() => { void takeBack(lane.id); }} data-ct="take-back">{t('cantoriumRecord.decide.back')}</button></>}
    </span>
  );
}

/** One recording of the record mode: its lanes with their verdicts, the best first. */
export function DecideTake({ store, group, playing, waits = null, onPlay, onAgain, canWrite, keys, onKept }: {
  store: LibraryStore; group: Undecided; playing: string | null; waits?: Waits | null; onPlay: (g: Undecided, l: UndecidedLane) => void; onAgain: (() => void) | null; canWrite: boolean; keys: boolean; onKept?: (ids: readonly string[]) => void;
}) {
  const t = useT();
  const track = rowName(t, studioIndex(store), group.track);
  const rows = group.lanes.map((l): DecideRow => ({ lane: l, label: group.lanes.length > 1 ? t('cantoriumRecord.after.pass', { n: l.pass + 1 }) : `${track} · ${clockLabel((l.channels[0]?.length ?? 0) / group.take.sr)}`, verdict: null }));
  return (
    <Judged store={store} track={group.track} sung={againstOf(group.about.sung ?? {})} rows={rows}>
      {(judged) => (<>
        {judged.filter((r) => r.lane.state === 'open' && (r.octave ?? 0) !== 0).slice(0, 1).map((r) => (
          <OctaveNote key={r.lane.id} octaves={r.octave!} transpose={group.about.sung?.transpose ?? 0} onTell={(transpose) => { void tell(store, r.lane.id, { transpose }); }} />
        ))}
        <Decide
          rows={judged} playing={playing} waits={waits} canWrite={canWrite} keys={keys} onAgain={onAgain}
          onPlay={(id) => { const l = group.lanes.find((x) => x.id === id); if (l !== undefined) onPlay(group, l); }}
          onKeep={(ids) => { void keep(store, ids).then((made) => { if (made.length > 0) onKept?.(made); else toast(t('cantoriumRecord.decide.later'), { kind: 'ok' }); }); }}
          onDiscard={(ids) => { void discard(ids); }}
        />
      </>)}
    </Judged>
  );
}

/** Every row with its verdict, one hook a row, whatever their number. */
function Judged({ store, track, sung, rows, done = [], children }: { store: LibraryStore; track: string; sung: string; rows: readonly DecideRow[]; done?: readonly DecideRow[]; children: (rows: readonly DecideRow[]) => ReactNode }) {
  const [row, ...rest] = rows;
  if (row === undefined) return <>{children([...done].sort((a, b) => (b.value ?? -1) - (a.value ?? -1)))}</>;
  return <JudgedOne key={row.lane.id} store={store} track={track} sung={sung} row={row} rest={rest} done={done}>{children}</JudgedOne>;
}
function JudgedOne({ store, track, sung, row, rest, done, children }: { store: LibraryStore; track: string; sung: string; row: DecideRow; rest: readonly DecideRow[]; done: readonly DecideRow[]; children: (rows: readonly DecideRow[]) => ReactNode }) {
  const j = useVerdict(store, track, row.lane.id, sung);
  return <Judged store={store} track={track} sung={sung} rows={rest} done={[...done, j === null ? row : { ...row, ...j }]}>{children}</Judged>;
}

/** What still waits for a word, and what can still be taken back (`except`: the recording that is decided elsewhere on the screen). */
export function UndecidedBox({ store, session, track = null, except = [], playing, waits = null, onPlay, canWrite, onKept }: {
  store: LibraryStore; session: string; track?: string | null; except?: readonly string[]; playing: string | null; waits?: Waits | null; onPlay: (g: Undecided, l: UndecidedLane) => void; canWrite: boolean; onKept?: (g: Undecided, ids: readonly string[]) => void;
}) {
  const t = useT();
  const list = useUndecided().filter((g) => g.session === session && (track === null || g.track === track) && !except.includes(g.takeId));
  if (list.length === 0) return null;
  const open = list.reduce((n, g) => n + g.lanes.filter((l) => l.state === 'open').length, 0);
  return (
    <section className="wk-box ct-undecided" data-ct="undecided" aria-label={t('cantoriumRecord.decide.title', { count: open })}>
      <h2 className="wk-h3">{open > 0 ? t('cantoriumRecord.decide.title', { count: open }) : t('cantoriumRecord.decide.titleDone')}</h2>
      {open > 0 && <p className="ct-quiet">{t('cantoriumRecord.decide.note')}</p>}
      {list.map((g) => (
        <div key={g.takeId} className="ct-undecided-one" data-take={g.takeId}>
          <p className="ct-quiet">{rowName(t, studioIndex(store), g.track)} · {fmtDate(new Date(g.take.journal.started), { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }, t.lang)}</p>
          <DecideTake store={store} group={g} playing={playing} waits={waits} onPlay={onPlay} onAgain={null} canWrite={canWrite} keys={false} {...(onKept === undefined ? {} : { onKept: (ids: readonly string[]) => onKept(g, ids) })} />
        </div>
      ))}
    </section>
  );
}
