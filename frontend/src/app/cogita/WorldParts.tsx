/**
 * 2026-12-10 — EINE WELT IN TEILEN: DIE WAHL VOR DEM LADEN (COGITA.md §19, `worldScope.ts`).
 *
 * Öffnet jemand die Nauka einer grossen Welt mit mehreren Teilen, holt der Browser zuerst nur ihr versiegeltes Verzeichnis und die
 * Widoki — und fragt, welche Teile geladen werden (gemerkt je Gerät und Baza; im Menü der Karte neu wählbar). Ein Schüler einer
 * Klasse mit Teilwelt wird nicht gefragt: er lädt, was die Klasse hat. Ist nur ein Teil geladen, sagt ein Streifen es, mit „Teile
 * wählen" und „Ganze Welt laden" (Schreiben, Löschen und Importe brauchen das Ganze).
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { useT, type T } from '../core/i18n';
import type { LibraryStore, StoreScope } from '../library/libraryStore';
import { Loading } from '../ui/Loading';
import { classOfBase } from './classes/classes';
import type { CogitaPart } from './parts';
import { INDEX_KIND, partTowers, readWorldIndex, scopeFor, wantsPicker, type WorldIndex } from './worldIndex';
import { askParts, classScope, keepParts, keptParts, partNeeds, partsScope, PARTS_PICK, peekIndex, scopeHere, validKept, type ScopeInfo } from './worldScope';

/** Wie ein Teil heisst ("" — ohne Teil). */
export const partName = (key: string, t: T): string => (key === '' ? t('cogitaParts.noPart') : key);

type Gate = { readonly kind: 'check' } | { readonly kind: 'go' } | { readonly kind: 'pick'; readonly index: WorldIndex; readonly back: boolean };
const GO: Gate = { kind: 'go' };

/** Das Verzeichnis aus einem schon geladenen Speicher (ganz geladen, oder ein Teil — das Verzeichnis kommt immer mit). */
function indexInStore(store: LibraryStore): WorldIndex | null {
  const doc = store.all().find((e) => e.kind === INDEX_KIND);
  return doc === undefined ? null : readWorldIndex(doc.data);
}

/** Die Teilwelt meiner Klasse, wie der Dienst sie jetzt sagt — nachgesehen, während die Abschrift schon offen ist. */
async function classScopeNow(store: LibraryStore, libraryId: string): Promise<StoreScope | null> {
  const area = await classOfBase(libraryId);
  if (area === null) return null;
  await store.sync();
  const index = indexInStore(store);
  return index === null ? null : classScope(index, store.all().filter((e) => e.kind === 'view'), area);
}

/**
 * DAS TOR VOR DER NAUKA EINER BAZA: `hold` — der Speicher gleicht noch nicht ab (`useLibraryStore(…, hold)`); `screen` — was statt der
 * Baza steht (prüfen, wählen). In der Wiedza (`part` knowledge) wird nie gefragt: dort lädt man das Ganze.
 */
export function useWorldGate(store: LibraryStore | null, libraryId: string, writes: boolean, part: CogitaPart): { readonly hold: boolean; readonly screen: ReactNode } {
  const [gate, setGate] = useState<Gate>(() => (store === null || store.loaded || store.partial || part !== 'learn' ? GO : { kind: 'check' }));
  const indexRef = useRef<WorldIndex | null>(null);
  useEffect(() => {
    if (store === null || gate.kind !== 'check') return undefined;
    let alive = true;
    void (async () => {
      /*
        2026-12-20 — ZUERST, WAS DIESES GERÄT WEISS (das Verzeichnis und die Klasse vom letzten Mal; liegt die ganze Welt hier, braucht es
        keine Wahl): dann öffnet die Abschrift, ohne auf das Netz zu warten — und ohne Netz überhaupt.
      */
      const early = await scopeHere(store, libraryId, writes).catch(() => null);
      if (!alive) return;
      if (early !== null) {
        indexRef.current = early.index;
        if (early.scope !== null) store.setScope(early.scope);
        setGate(GO);
        /* Ein Schüler, dessen Klasse inzwischen eine andere Teilwelt hat: dann die. */
        if (!writes) void classScopeNow(store, libraryId).then((scope) => { if (scope !== null && scope.key !== store.scopeKey) { store.setScope(scope); void store.sync().catch(() => undefined); } }, () => undefined);
        return;
      }
      try {
        const peek = await peekIndex(store);
        if (!alive) return;
        if (peek.full || peek.index === null) { setGate(GO); return; }
        const index = peek.index;
        indexRef.current = index;
        /* Ein Schüler einer Klasse mit Teilwelt: was die Klasse hat (und was sie voraussetzt, grau) — ohne Frage. */
        if (!writes) {
          const area = await classOfBase(libraryId).catch(() => null);
          if (!alive) return;
          const scope = area === null ? null : classScope(index, peek.views, area);
          if (scope !== null) { store.setScope(scope); setGate(GO); return; }
        }
        if (!wantsPicker(index)) { setGate(GO); return; }
        const kept = validKept(index, keptParts(libraryId));
        if (kept === 'all') { setGate(GO); return; }
        if (kept !== null) { store.setScope(partsScope(index, kept)); setGate(GO); return; }
        setGate({ kind: 'pick', index, back: false });
      } catch {
        if (alive) setGate(GO);
      }
    })();
    return () => { alive = false; };
  }, [store, gate.kind, libraryId, writes]);
  /* „Teile wählen" aus dem Menü der Karte oder dem Streifen: noch einmal fragen. */
  useEffect(() => {
    if (store === null) return undefined;
    const on = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== libraryId.toLowerCase()) return;
      const index = indexRef.current ?? indexInStore(store);
      if (index !== null) setGate({ kind: 'pick', index, back: store.loaded });
    };
    window.addEventListener(PARTS_PICK, on);
    return () => window.removeEventListener(PARTS_PICK, on);
  }, [store, libraryId]);
  const t = useT();
  if (store === null || gate.kind === 'go') return { hold: false, screen: null };
  if (gate.kind === 'check') return { hold: true, screen: <Loading label={t('cogitaParts.checking')} /> };
  const choose = (parts: readonly string[] | 'all') => {
    keepParts(libraryId, parts);
    store.setScope(parts === 'all' ? null : partsScope(gate.index, parts));
    setGate(GO);
  };
  const now = (store.scopeInfo as ScopeInfo | null)?.parts ?? null;
  return {
    hold: true,
    screen: <PartPicker index={gate.index} now={store.loaded ? now ?? 'all' : null} onChoose={choose} onCancel={gate.back ? () => setGate(GO) : null} />
  };
}

/** DIE WAHL: Teile mit ihren Türmen und dem, was sie voraussetzen; wie viel geladen würde; das Ganze. */
export function PartPicker({ index, now, onChoose, onCancel }: {
  index: WorldIndex;
  /** Was jetzt geladen ist (Teile oder 'all'); `null`: noch nichts. */
  now: readonly string[] | 'all' | null;
  onChoose: (parts: readonly string[] | 'all') => void;
  onCancel: (() => void) | null;
}) {
  const t = useT();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(() => new Set(now === null || now === 'all' ? [] : now));
  const needs = useMemo(() => new Map(index.parts.map((p) => [p.key, partNeeds(index, p.key)] as const)), [index]);
  const load = useMemo(() => (chosen.size === 0 ? 0 : scopeFor(index, partTowers(index, [...chosen])).ids.size), [index, chosen]);
  const flip = (key: string) => setChosen((was) => { const next = new Set(was); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  return (
    <div className="cg wk-narrow cg-parts-pick" data-world-parts-pick="">
      <h2 className="wk-h2">{t('cogitaParts.pick.title')}</h2>
      <p className="wk-lede">{t('cogitaParts.pick.lede', { towers: index.towers.size, parts: index.parts.length })}</p>
      <ul className="cg-parts-list" aria-label={t('cogitaParts.pick.list')}>
        {index.parts.map((p) => {
          const need = [...(needs.get(p.key) ?? new Map<string, number>())].filter(([k]) => !chosen.has(k));
          return (
            <li key={p.key} data-world-part={p.key}>
              <label className="cg-parts-row">
                <input type="checkbox" checked={chosen.has(p.key)} onChange={() => flip(p.key)} />
                <span className="cg-parts-name">{partName(p.key, t)}</span>
                <span className="cg-parts-count">{t('cogitaParts.pick.towers', { count: p.towers })}</span>
              </label>
              {need.length > 0 && (
                <p className="cg-parts-needs" data-world-part-needs={need.map(([k]) => k).join('|')}>
                  {t('cogitaParts.pick.needs', { list: need.map(([k, n]) => t('cogitaParts.pick.needsOne', { part: partName(k, t), count: n })).join(', ') })}
                </p>
              )}
            </li>
          );
        })}
      </ul>
      <p className="wk-note" data-world-parts-load={load}>
        {chosen.size === 0 ? t('cogitaParts.pick.none') : t('cogitaParts.pick.load', { count: load, total: index.count })}
      </p>
      <div className="wk-actions">
        <button type="button" className="wk-btn" disabled={chosen.size === 0} onClick={() => onChoose([...chosen])} data-world-parts-load-chosen="">{t('cogitaParts.pick.loadChosen')}</button>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => onChoose('all')} data-world-parts-all="">{t('cogitaParts.pick.all')}</button>
        {onCancel !== null && <button type="button" className="wk-btn wk-btn-line" onClick={onCancel}>{t('common.cancel')}</button>}
      </div>
      <p className="wk-note">{t('cogitaParts.pick.remembered')}</p>
    </div>
  );
}

/** DER STREIFEN, solange nur ein Teil geladen ist: was geladen ist, warum nichts geändert werden kann, und die Wege hinaus. */
export function PartialBanner({ store }: { store: LibraryStore }) {
  const t = useT();
  const info = store.scopeInfo as ScopeInfo | null;
  const [busy, setBusy] = useState(false);
  if (info === null) return null;
  const whole = () => {
    setBusy(true);
    keepParts(store.libraryId, 'all');
    store.setScope(null);
    void store.sync().catch(() => undefined).finally(() => setBusy(false));
  };
  const what = info.via === 'class'
    ? t('cogitaParts.banner.class', { count: info.inside.size })
    : t('cogitaParts.banner.parts', { list: info.parts.map((p) => partName(p, t)).join(', '), count: info.inside.size });
  return (
    <div className="wk-note cg-parts-banner" role="status" data-world-partial={info.via}>
      <p>{what} {t('cogitaParts.banner.readOnly')}</p>
      <div className="wk-actions">
        {info.via === 'parts' && <button type="button" className="wk-btn wk-btn-line is-small" onClick={() => askParts(store.libraryId)} data-world-parts-again="">{t('cogitaParts.banner.choose')}</button>}
        <button type="button" className="wk-btn wk-btn-line is-small" disabled={busy} onClick={whole} data-world-parts-whole="">{t('cogitaParts.banner.whole')}</button>
      </div>
    </div>
  );
}
