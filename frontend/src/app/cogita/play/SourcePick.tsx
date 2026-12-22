/**
 * 2026-12-21 — WORAUS EINE SITZUNG FRAGT (im Editor des Bausteins `cogita-play` und des Weges „Sitzung" im „Wybór nauki"): die ganze
 * Baza, eine Powtórka — oder gewählte Türme und einzelne Fragen, nach Regionen geordnet, mit Suche. Ein Turm lässt sich aufklappen:
 * dann wählt man einzelne seiner Fragen. Gespeichert mit bleibendem Namen (`@name`), wenn es einen gibt.
 */

import { useEffect, useMemo, useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { PickLibraryEntry } from '../../library/LibraryPick';
import { Loading } from '../../ui/Loading';
import type { PlayConfig } from '../../pages/parts/play';
import type { Card } from '../cardBasics';
import { contestable } from '../contest/contestModel';
import { Choice } from '../contest/RulesForm';
import { labelOf } from '../schema';
import type { CogitaLibrary } from '../store';
import { useAsync } from '../ui';
import { sizeOf } from './playModel';
import { pickedPool, questionRef, towersOf, type PlayTower } from './playTowers';

type Source = 'all' | 'revision' | 'picked';
type Set3 = Readonly<Record<'towers' | 'questions' | 'revision', string>>;

/** So viele Zeilen zeigt eine Suche höchstens — das Übrige findet ein genaueres Wort. */
const MOST = 200;

const sourceOf = (c: Pick<PlayConfig, 'towers' | 'questions' | 'revision'>): Source =>
  c.towers.length + c.questions.length > 0 ? 'picked' : c.revision !== '' ? 'revision' : 'all';

export function SourcePick({ config, busy, onSet }: { config: PlayConfig; busy: boolean; onSet: (patch: Record<string, string>) => void }) {
  const t = useT();
  const P = 'pagePlay.source';
  const stored = sourceOf(config);
  /* „Gewählte Türme", solange noch nichts gewählt ist — das steht in keinem Schlüssel. */
  const [wanted, setWanted] = useState<Source | null>(null);
  const source = stored === 'all' && wanted !== null ? wanted : stored;
  const kept = useRef<Partial<Record<Source, Set3>>>({});
  const change = (next: Source) => {
    if (next === source) return;
    kept.current[source] = { towers: config.towers.join(','), questions: config.questions.join(','), revision: config.revision };
    setWanted(next);
    /* Was dort zuletzt gewählt war, kommt zurück. */
    onSet({ towers: '', questions: '', revision: '', ...(next === 'all' ? {} : kept.current[next] ?? {}) });
  };
  return (
    <div className="cg-quiz-source" data-play-source={source}>
      <Choice label={t(`${P}.label`)} value={source} onChange={change} data="play-source"
        options={(['all', 'revision', 'picked'] as const).map((value) => ({ value, label: t(`${P}.${value}`) }))} />
      {source === 'revision' && (
        <div className="wk-field"><span>{t(`${P}.whichRevision`)}</span>
          <PickLibraryEntry library={config.library} kinds={['revision']} value={config.revision} busy={busy} optional none={t(`${P}.chooseRevision`)} onPick={(id) => { setWanted('revision'); onSet({ revision: id }); }} />
        </div>
      )}
      {source === 'picked' && (config.library === '' ? <p className="wk-card-muted">{t(`${P}.pickBase`)}</p>
        : <Towers key={config.library} config={config} busy={busy} onSet={(patch) => { setWanted('picked'); onSet({ ...patch, revision: '' }); }} />)}
    </div>
  );
}

function Towers({ config, busy, onSet }: { config: PlayConfig; busy: boolean; onSet: (patch: Record<string, string>) => void }) {
  const t = useT();
  const [lib, setLib] = useState<CogitaLibrary | null | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    void import('../pageBase').then(({ openPageBase }) => openPageBase(config.library)).then((l) => { if (alive) setLib(l); }, () => { if (alive) setLib(null); });
    return () => { alive = false; };
  }, [config.library]);
  const cards = useAsync(lib == null ? null : () => lib.cards(), [lib]);
  if (lib === null) return <p className="wk-card-muted">{t('library.pick.knowledge.closed')}</p>;
  if (lib === undefined || cards == null) return <Loading lines={3} />;
  return <TowerPick lib={lib} cards={cards.cards} config={config} busy={busy} onSet={onSet} />;
}

interface Asked { readonly ref: string; readonly label: string; readonly count: number }

/** Die Fragen eines Turmes, wie man sie einzeln wählt: je Eintrag eine Zeile (eine Vorlage macht aus einem Eintrag mehrere Karten). */
function askedOf(lib: CogitaLibrary, cards: readonly Card[]): Asked[] {
  const out = new Map<string, Asked>();
  for (const c of cards) {
    const ref = questionRef(lib, c);
    const had = out.get(ref);
    const e = lib.entity(c.question) ?? (c.entity === undefined ? undefined : lib.entity(c.entity));
    out.set(ref, had === undefined ? { ref, label: e === undefined ? ref : labelOf(e, lib.look), count: 1 } : { ...had, count: had.count + 1 });
  }
  return [...out.values()];
}

/** Die Wahl selbst, mit offener Baza (so lässt sie sich ohne Dienst zeichnen). */
export function TowerPick({ lib, cards, config, busy, onSet }: { lib: CogitaLibrary; cards: readonly Card[]; config: Pick<PlayConfig, 'towers' | 'questions'>; busy: boolean; onSet: (patch: { towers?: string; questions?: string }) => void }) {
  const t = useT();
  const P = 'pagePlay.source';
  const [find, setFind] = useState('');
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const towers = useMemo(() => towersOf(lib, cards), [lib, cards]);
  /* Einmal je Baza: eine Suche mit jedem Buchstaben rechnet die Etiketten nicht neu. */
  const askedBy = useMemo(() => new Map(towers.map((x) => [x.id, askedOf(lib, x.cards)] as const)), [lib, towers]);
  const asksOf = (x: PlayTower): readonly Asked[] => askedBy.get(x.id) ?? [];
  const loose = useMemo(() => {
    const inTower = new Set(towers.flatMap((x) => x.cards.map((c) => c.key)));
    return askedOf(lib, cards.filter((c) => contestable(c) && !inTower.has(c.key)));
  }, [lib, cards, towers]);

  const idOf = (ref: string): string => (ref.startsWith('@') ? lib.byImportRef(ref.slice(1), 'entity')?.id ?? ref : ref);
  const chosenTowers = new Map(config.towers.map((r) => [idOf(r), r] as const));
  const chosenAsks = new Map(config.questions.map((r) => [idOf(r), r] as const));
  const pool = useMemo(() => pickedPool(lib, cards, config), [lib, cards, config.towers.join(), config.questions.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const covered = new Set(pool.part.values());

  const setTowers = (refs: readonly string[]) => onSet({ towers: refs.join(',') });
  const setAsks = (refs: readonly string[]) => onSet({ questions: refs.join(',') });
  const toggleTower = (x: PlayTower, on: boolean) => {
    if (!on) { setTowers(config.towers.filter((r) => idOf(r) !== x.id)); return; }
    /* Seine einzeln gewählten Fragen gehören jetzt zum Turm. */
    const his = new Set(asksOf(x).map((a) => idOf(a.ref)));
    onSet({ towers: [...config.towers, x.ref].join(','), questions: config.questions.filter((r) => !his.has(idOf(r))).join(',') });
  };
  const toggleAsk = (ref: string, on: boolean) => setAsks(on ? [...config.questions, ref] : config.questions.filter((r) => idOf(r) !== idOf(ref)));
  const flip = (key: string) => setOpen((was) => { const next = new Set(was); if (!next.delete(key)) next.add(key); return next; });

  const word = find.trim().toLocaleLowerCase(t.locale);
  const hit = (s: string) => word === '' || s.toLocaleLowerCase(t.locale).includes(word);
  const shown = towers.filter((x) => hit(x.name) || hit(x.region) || (word !== '' && asksOf(x).some((a) => hit(a.label))));
  const shownLoose = loose.filter((a) => hit(a.label));
  const regions = [...new Set(shown.map((x) => x.region))];
  const all = shown.filter((x) => !covered.has(x.id));
  /* Gewählt, aber kein Turm der Liste: eine Region — oder etwas, das es nicht mehr gibt. */
  const known = useMemo(() => new Set(towers.map((x) => x.id)), [towers]);
  const asks = useMemo(() => new Set([...[...askedBy.values()].flat(), ...loose].map((a) => idOf(a.ref))), [askedBy, loose]); // eslint-disable-line react-hooks/exhaustive-deps
  const others = [
    ...config.towers.filter((r) => !known.has(idOf(r))).map((r) => ({ r, drop: () => setTowers(config.towers.filter((x) => x !== r)) })),
    ...config.questions.filter((r) => !asks.has(idOf(r))).map((r) => ({ r, drop: () => setAsks(config.questions.filter((x) => x !== r)) }))
  ].map(({ r, drop }) => { const e = lib.entity(idOf(r)); return { r, drop, name: e === undefined ? null : labelOf(e, lib.look) }; });

  const askRow = (a: Asked, tower: boolean) => (
    <label key={a.ref} className="pe-check cg-src-ask">
      <input type="checkbox" checked={tower || chosenAsks.has(idOf(a.ref))} disabled={busy || tower} onChange={(e) => toggleAsk(a.ref, e.target.checked)} data-play-ask={a.ref} />
      <span>{a.label}{a.count > 1 ? ` (${a.count})` : ''}</span>
    </label>
  );
  const towerRow = (x: PlayTower) => {
    const mine = chosenTowers.has(x.id);
    const byRegion = !mine && covered.has(x.id);
    const isOpen = open.has(x.id);
    return (
      <li key={x.id} data-play-tower={x.ref} data-play-tower-on={mine || byRegion || undefined}>
        <div className="cg-src-tower">
          <label className="pe-check">
            <input type="checkbox" checked={mine || byRegion} disabled={busy || byRegion} onChange={(e) => toggleTower(x, e.target.checked)} />
            <span>{x.name}</span>
          </label>
          <button type="button" className="wk-link-btn" aria-expanded={isOpen} onClick={() => flip(x.id)} data-play-tower-open={x.ref}>{t(`${P}.questions`, { count: x.cards.length })} {isOpen ? '▴' : '▾'}</button>
        </div>
        {isOpen && <div className="cg-src-asks">{asksOf(x).map((a) => askRow(a, mine || byRegion))}</div>}
      </li>
    );
  };
  let left = MOST;
  const cut = <T,>(rows: readonly T[]): readonly T[] => { const now = rows.slice(0, left); left -= now.length; return now; };

  return (
    <div className="cg-src" data-play-towers={config.towers.length} data-play-asks={config.questions.length}>
      <p className="cg-src-sum" role="status" data-play-from={sizeOf(pool)}>
        {config.towers.length + config.questions.length === 0 ? t(`${P}.nothing`)
          : `${[config.towers.length > 0 ? t(`${P}.towers`, { count: covered.size }) : '', config.questions.length > 0 ? t(`${P}.singles`, { count: config.questions.length }) : ''].filter((x) => x !== '').join(' + ')} — ${t(`${P}.from`, { count: sizeOf(pool) })}`}
      </p>
      {others.length > 0 && (
        <ul className="cg-src-others">
          {others.map((o) => (
            <li key={o.r}><span className={o.name === null ? 'wk-error' : undefined}>{o.name ?? t(`${P}.gone`, { ref: o.r })}</span>
              <button type="button" className="wk-link-btn" disabled={busy} aria-label={t('common.remove')} onClick={o.drop}>×</button></li>
          ))}
        </ul>
      )}
      <div className="cg-src-tools">
        <input type="search" value={find} placeholder={t(`${P}.search`)} aria-label={t(`${P}.search`)} onChange={(e) => setFind(e.target.value)} data-play-find="" />
        <button type="button" className="wk-link-btn" disabled={busy || all.length === 0} onClick={() => setTowers([...config.towers, ...all.map((x) => x.ref)])} data-play-all="">{t(word === '' ? `${P}.takeAll` : `${P}.takeShown`)}</button>
        <button type="button" className="wk-link-btn" disabled={busy || config.towers.length + config.questions.length === 0} onClick={() => onSet({ towers: '', questions: '' })} data-play-none="">{t(`${P}.takeNone`)}</button>
      </div>
      <div className="cg-src-list">
        {regions.map((r) => {
          const rows = shown.filter((x) => x.region === r);
          /* Eine einzige Gruppe braucht keine Überschrift; mit einer Suche stehen alle Treffer offen da. */
          if (regions.length === 1 && r === '') return <ul key="">{cut(rows).map(towerRow)}</ul>;
          const key = `region:${r}`;
          const isOpen = word !== '' || regions.length === 1 || open.has(key);
          const on = rows.filter((x) => covered.has(x.id)).length;
          return (
            <section key={key} data-play-region={r}>
              <button type="button" className="cg-src-region" aria-expanded={isOpen} disabled={word !== ''} onClick={() => flip(key)}>
                <span>{r === '' ? t(`${P}.noRegion`) : r}</span> <span className="cg-muted">{t(`${P}.regionCount`, { on, count: rows.length })} {isOpen ? '▴' : '▾'}</span>
              </button>
              {isOpen && <ul>{cut(rows).map(towerRow)}</ul>}
            </section>
          );
        })}
        {shownLoose.length > 0 && (
          <section data-play-loose={shownLoose.length}>
            <button type="button" className="cg-src-region" aria-expanded={word !== '' || open.has('loose')} disabled={word !== ''} onClick={() => flip('loose')}>
              <span>{t(`${P}.loose`)}</span> <span className="cg-muted">{t(`${P}.questions`, { count: shownLoose.length })} {word !== '' || open.has('loose') ? '▴' : '▾'}</span>
            </button>
            {(word !== '' || open.has('loose')) && <div className="cg-src-asks">{cut(shownLoose).map((a) => askRow(a, false))}</div>}
          </section>
        )}
        {shown.length + shownLoose.length === 0 && <p className="wk-card-muted">{t(word === '' ? `${P}.empty` : `${P}.noHit`)}</p>}
      </div>
      {left <= 0 && <p className="wk-card-muted">{t(`${P}.more`)}</p>}
    </div>
  );
}
