/**
 * 2026-12-07 (Eigentümer: „die Kuriositäten wie ‚am schnellsten', ‚längste Serie' …; mit Pfeilen durchklicken oder wischen") — DIE
 * EHRUNGEN AM ENDE: die Auszeichnungen, dann die Kuriositäten (`contestCuriosities.ts`, nach Gruppen: Person, Paar, Spiel) — Karte
 * für Karte, mit ◀ ▶, Wischen, Pfeiltasten und Punkten darunter. Keine Kuriositäten, wenn nichts geschah.
 */

import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import type { Card } from '../cardBasics';
import { checkCard } from '../cards';
import { AwardCard } from './ContestBoard';
import { curiosities, type CuriosityGroup } from './contestCuriosities';
import type { ContestState } from './contestModel';
import { awards, type Standing } from './contestStandings';
import { rawRows, sessionStats } from './contestStats';

const check = (card: Card, given: unknown): number => checkCard(card, given).correctness;
const GROUPS: readonly CuriosityGroup[] = ['person', 'pair', 'game'];
const groupIcon = (g: CuriosityGroup): ReactNode => <Icon name={g === 'person' ? 'user' : g === 'pair' ? 'users' : 'flow'} />;

export function Honours({ rows, state, cardOf, me = null }: { rows: readonly Standing[]; state: ContestState; cardOf: (key: string | null, index: number) => Card | undefined; me?: string | null }) {
  const t = useT();
  const list = useMemo(() => {
    const raw = rawRows(state, check, cardOf);
    return curiosities(sessionStats(state, raw), raw);
  }, [state, cardOf]);
  const someone = t('contest.someone');
  const nameOf = (id: string) => state.entrants.get(id)?.name || rows.find((r) => r.participant === id)?.name || someone;

  /* Die Karten in Folge: erst die Auszeichnungen, dann die Kuriositäten nach Gruppen. */
  const slides: { key: string; head: string; node: ReactNode }[] = [
    ...awards(rows).map((a) => ({ key: `a:${a.id}`, head: t('contest.curio.awards'), node: <AwardCard a={a} me={me} /> })),
    ...GROUPS.flatMap((g) => list.filter((c) => c.group === g).map((c) => ({
      key: `c:${c.id}`, head: t(`contest.curio.group.${g}`),
      node: (
        <div className={`ct-award ct-panel${me !== null && c.people.includes(me) ? ' is-me' : ''}`} data-contest-curio={c.id}>
          <span className="ct-award-icon">{groupIcon(g)}</span>
          <span className="ct-award-title">{t(`contest.curio.short.${c.id}`)}</span>
          <span className="ct-award-what">{t(`contest.curio.what.${c.id}`, c.vars)}</span>
          {c.people.length > 0 && <ul className="ct-award-people">{c.people.map((p) => <li key={p} className={p === me ? 'is-me' : undefined}>{nameOf(p)}</li>)}</ul>}
        </div>
      )
    })))
  ];
  const [at, setAt] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const start = useRef<{ x: number; y: number } | null>(null);
  if (slides.length === 0) return null;
  const now = Math.min(at, slides.length - 1);
  const go = (d: 1 | -1) => { setDir(d); setAt((i) => (Math.min(i, slides.length - 1) + d + slides.length) % slides.length); };
  const down = (e: PointerEvent<HTMLDivElement>) => { start.current = { x: e.clientX, y: e.clientY }; };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    const s0 = start.current;
    start.current = null;
    if (s0 === null) return;
    const dx = e.clientX - s0.x;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(e.clientY - s0.y)) go(dx < 0 ? 1 : -1);
  };
  const key = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(1); }
    if (e.key === 'ArrowLeft') { e.preventDefault(); go(-1); }
  };
  const slide = slides[now]!;
  return (
    <div className="ct-honours" data-contest-honours={slides.length} role="region" aria-roledescription="carousel" aria-label={t('contest.curio.title')} tabIndex={0} onKeyDown={key}>
      <p className="ct-curios-head">{slide.head} · {now + 1} / {slides.length}</p>
      <div className="ct-honours-stage">
        <button type="button" className="ct-honours-arrow" onClick={() => go(-1)} aria-label={t('contest.curio.prev')} disabled={slides.length < 2}><Icon name="prev" /></button>
        <div className={`ct-honours-card is-${dir > 0 ? 'next' : 'prev'}`} key={slide.key} onPointerDown={down} onPointerUp={up} onPointerCancel={() => { start.current = null; }} aria-live="polite">
          {slide.node}
        </div>
        <button type="button" className="ct-honours-arrow" onClick={() => go(1)} aria-label={t('contest.curio.next')} disabled={slides.length < 2}><Icon name="next" /></button>
      </div>
      {slides.length > 1 && (
        <div className="ct-honours-dots" role="tablist">
          {slides.map((s, i) => <button key={s.key} type="button" role="tab" aria-selected={i === now} aria-label={`${i + 1}`} className={i === now ? 'is-on' : undefined} onClick={() => { setDir(i > now ? 1 : -1); setAt(i); }} />)}
        </div>
      )}
    </div>
  );
}
