/**
 * 2026-12-13 — MITLESEN (documentation/cogita-stories/SPEC.md §3, Paket P2): der Text einer Folie in den Stücken ihrer Spannen
 * (`listenModel.ts` `karaokePieces`). Was gerade gesprochen wird, leuchtet; beim Hören folgt die Ansicht ihm; ein Tippen auf einen Satz
 * spielt ab dort (auch beim Lesen). Die Sekunde kommt aus einer kleinen Uhr (`StageClock`), nicht aus dem Zustand des Spielers — der
 * ganze Ablauf-Spieler zeichnet nicht mehrmals je Sekunde neu.
 * 2026-12-26 — ein Ort im Text (`[[Kock|map:…]]`) ist ein eigenes Tippen: er öffnet die Karte und spielt nicht den Satz.
 */

import { useContext, useEffect, useRef, useSyncExternalStore, type KeyboardEvent } from 'react';

import { useT } from '../../core/i18n';
import { PlaceRef } from '../../library/markupView';
import { CogitaContext } from '../ui';
import { liveSpan, piecesRuns, type EmphasisRun, type KaraokePiece } from './listenModel';
import type { SyncSpan } from './sync';

/** Was die Uhr weiss: die Sekunde im Ausschnitt und für welchen Schritt (`live`: sein Schlüssel; `null`: nichts geladen). */
export interface StageTime {
  readonly second: number;
  readonly live: string | null;
}

export interface StageClock {
  readonly get: () => StageTime;
  readonly set: (t: StageTime) => void;
  readonly subscribe: (on: () => void) => () => void;
}

export function createStageClock(): StageClock {
  let now: StageTime = { second: 0, live: null };
  const subs = new Set<() => void>();
  return {
    get: () => now,
    set: (t) => { if (t.second === now.second && t.live === now.live) return; now = t; for (const f of [...subs]) f(); },
    subscribe: (on) => { subs.add(on); return () => { subs.delete(on); }; }
  };
}

/** Die Sekunde der Uhr in einem Bauteil. */
export const useStageTime = (clock: StageClock): StageTime => useSyncExternalStore(clock.subscribe, clock.get, clock.get);

/** Ein Stück mit seiner Auszeichnung (fett, kursiv) — 2026-12-23: das Mitlesen behält sie; 2026-12-26: und die Orte. */
const Runs = ({ runs }: { readonly runs: readonly EmphasisRun[] }) => {
  const look = useContext(CogitaContext)?.lib.markupLook;
  return (
    <>
      {runs.map((r, k) => {
        const said = r.place === undefined ? r.text
          : <PlaceRef to={r.place.target} label={[{ t: 'text', v: r.text }]} words={r.place.words} {...(look === undefined ? {} : { look })} />;
        const inner = r.italic ? <em>{said}</em> : said;
        return <span key={k}>{r.bold ? <strong>{inner}</strong> : inner}</span>;
      })}
    </>
  );
};

export function Karaoke({ pieces, sync, clock, liveKey, follow, onTap }: {
  readonly pieces: readonly KaraokePiece[];
  /** Die Spannen relativ zum Ausschnitt. */
  readonly sync: readonly SyncSpan[];
  readonly clock: StageClock;
  /** Der Schlüssel dieses Schrittes — leuchten nur, wenn die Uhr ihn nennt. */
  readonly liveKey: string;
  /** Die Ansicht folgt dem Gesprochenen (Hören). */
  readonly follow: boolean;
  readonly onTap: (span: number) => void;
}) {
  const t = useT();
  const now = useStageTime(clock);
  const live = now.live === liveKey ? liveSpan(sync, now.second) : -1;
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!follow || live < 0 || box.current === null) return;
    const el = box.current.querySelector(`[data-karaoke-span="${live}"]`);
    if (!(el instanceof HTMLElement) || typeof el.scrollIntoView !== 'function') return;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
    el.scrollIntoView({ block: 'nearest', behavior: reduce ? 'auto' : 'smooth' });
  }, [live, follow]);
  const key = (span: number) => (e: KeyboardEvent) => {
    /* Die Taste auf einem Ort im Satz gehört ihm. */
    if (e.target !== e.currentTarget || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    onTap(span);
  };
  const hint = t('cogitaStory.karaoke.playFrom');
  const runs = piecesRuns(pieces);
  return (
    <div ref={box} className="cg-karaoke" data-karaoke={sync.length} data-karaoke-live={live}>
      {pieces.map((p, i) => (p.span < 0
        ? <span key={i}><Runs runs={runs[i]!} /></span>
        : (
          <span key={i} role={runs[i]!.some((r) => r.place !== undefined) ? 'group' : 'button'} tabIndex={0} title={hint} className={`cg-karaoke-span${p.span === live ? ' is-live' : ''}`}
            {...(p.span === live ? { 'aria-current': 'true' as const } : {})} data-karaoke-span={p.span} onClick={() => onTap(p.span)} onKeyDown={key(p.span)}>
            <Runs runs={runs[i]!} />
          </span>
        )))}
    </div>
  );
}
