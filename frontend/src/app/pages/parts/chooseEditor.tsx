/**
 * 2026-12-13 — DER EDITOR DES BAUSTEINS „WYBÓR NAUKI" (`choose.tsx`, `cogita-choose`): die Wege in ihrer Reihenfolge — je Weg die Art,
 * welcher Eintrag der Baza (Weltkarte, Odcinek, Arkusz — gespeichert mit bleibendem Namen, `@name`, wenn er einen hat), eigene Rolle,
 * Titel und Satz; ↑ ↓ × und „+ Mapa / + Opowieść / + Karta pracy / + Sesja". Eine Sitzung (2026-12-21) trägt ihre Einstellungen selbst: aufgeklappt
 * steht der ganze Editor des Bausteins „Vorbereitete Sitzung" da (Türme und Fragen, Regeln, allein oder Gruppe). Ein Weg, den es in der Baza nicht mehr gibt, steht gemeldet da.
 * Stand der Baustein noch auf den Kacheln der ersten Fassung, zeigt der Editor sie als Wege; die erste Änderung schreibt `items` und
 * leert die alten Schlüssel. Cogita wird erst hier geladen (`openPageBase`), wie bei `PickBaseEntry`.
 */

import { useEffect, useState } from 'react';

import { useT } from '../../core/i18n';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { catalogOf, findItem, OLD_KEYS, refFor, resolveWays, sessionRef, waysStored, WAY_ICON as KIND_ICON, WAY_KINDS, type Catalog, type WayKind, type WaySetting } from '../../cogita/choose/chooseModel';
import type { EditorProps } from '../part';
import { later } from '../../ui/later';
import { chooseRead } from './choose';
import { playRead } from './play';

const PlayEditor = later(() => import('./playEditor').then((m) => m.PlayEditor));

export function ChooseEditor({ raw, onSet, busy }: EditorProps) {
  const t = useT();
  const config = chooseRead(raw);
  const [catalog, setCatalog] = useState<Catalog | 'closed' | null>(null);
  useEffect(() => {
    if (config.library === '') { setCatalog(null); return undefined; }
    let alive = true;
    setCatalog(null);
    void import('../../cogita/pageBase')
      .then(({ openPageBase }) => openPageBase(config.library))
      .then((lib) => { if (alive) setCatalog(lib === null ? 'closed' : catalogOf(lib)); }, () => { if (alive) setCatalog('closed'); });
    return () => { alive = false; };
  }, [config.library]);

  const ways = config.ways;
  /* Die erste Änderung schreibt die Liste und leert die Schlüssel der ersten Fassung. */
  const save = (next: readonly WaySetting[]) => onSet({ items: next.length === 0 ? '[]' : waysStored(next), ...Object.fromEntries(OLD_KEYS.filter((k) => (raw[k] ?? '') !== '').map((k) => [k, ''])) });
  const change = (i: number, patch: Partial<WaySetting>) => save(ways.map((w, j) => (j === i ? { ...w, ...patch } : w)));
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= ways.length) return;
    const next = [...ways];
    [next[i], next[j]] = [next[j]!, next[i]!];
    save(next);
  };
  const add = (kind: WayKind) => {
    if (kind === 'session') { save([...ways, { kind, ref: sessionRef(ways), title: '', text: '', role: '' }]); return; }
    const list = catalog !== null && catalog !== 'closed' ? catalog[kind].filter((x) => x.forClass !== true) : [];
    const used = new Set(ways.filter((w) => w.kind === kind).map((w) => w.ref));
    const free = list.find((x) => !used.has(refFor(x)) && !used.has(x.id));
    save([...ways, { kind, ref: free === undefined ? (kind === 'world' ? '' : '*') : refFor(free), title: '', text: '', role: '' }]);
  };

  if (config.library === '') return <p className="wk-card-muted">{t('cogitaChoose.edit.pickBase')}</p>;
  if (catalog === null) return <Loading lines={2} />;
  if (catalog === 'closed') return <p className="wk-card-muted">{t('library.pick.knowledge.closed')}</p>;
  const missing = new Map(resolveWays(ways, catalog).missing.map((m) => [m.at, m.reason] as const));

  return (
    <section className="cg-ways-edit" data-choose-edit={ways.length}>
      <h5 className="cg-ways-edit-h">{t('cogitaChoose.edit.title')}</h5>
      {config.fromOld && ways.length > 0 && <p className="wk-card-muted" data-choose-edit-old="">{t('cogitaChoose.edit.fromOld')}</p>}
      {ways.length === 0 && <p className="wk-card-muted" data-choose-edit-empty="">{t('cogitaChoose.edit.empty')}</p>}
      <ol className="cg-ways-edit-list">
        {ways.map((w, i) => {
          const list = w.kind === 'session' ? [] : catalog[w.kind].filter((x) => x.forClass !== true || x.id === w.ref);
          const found = w.kind === 'session' || w.ref === '' || w.ref === '*' ? undefined : findItem(catalog, w.kind, w.ref);
          const value = w.ref === '' || w.ref === '*' ? w.ref : found === undefined ? w.ref : refFor(found);
          const gone = missing.get(i);
          return (
            <li key={`${i}:${w.kind}`} className={`cg-ways-edit-row is-${w.kind}`} data-choose-edit-row={i} data-choose-edit-missing={gone}>
              <div className="cg-ways-edit-head">
                <span className="cg-ways-edit-kind"><Icon name={KIND_ICON[w.kind]} />{t('cogitaChoose.way.n', { n: i + 1 })} · {t(`cogitaChoose.kind.${w.kind}`)}</span>
                <span className="cg-ways-edit-tools">
                  <button type="button" className="wk-btn wk-btn-line is-small" disabled={busy || i === 0} aria-label={t('cogitaChoose.edit.up')} onClick={() => move(i, -1)} data-choose-edit-up={i}>↑</button>
                  <button type="button" className="wk-btn wk-btn-line is-small" disabled={busy || i === ways.length - 1} aria-label={t('cogitaChoose.edit.down')} onClick={() => move(i, 1)} data-choose-edit-down={i}>↓</button>
                  <button type="button" className="wk-btn wk-btn-line is-small" disabled={busy} aria-label={t('cogitaChoose.edit.remove')} onClick={() => save(ways.filter((_, j) => j !== i))} data-choose-edit-remove={i}>×</button>
                </span>
              </div>
              {w.kind === 'session' ? <SessionSettingsEditor way={w} library={config.library} busy={busy} onChange={(settings) => change(i, { settings })} /> : (
              <label className="wk-field">
                <span>{t(`cogitaChoose.edit.which.${w.kind}`)}</span>
                <select value={value} disabled={busy} onChange={(e) => change(i, { ref: e.target.value })}>
                  {w.kind === 'world' ? <option value="">{t('cogitaChoose.edit.baseWorld')}</option> : <option value="*">{t(`cogitaChoose.edit.all.${w.kind}`)}</option>}
                  {list.map((x) => <option key={x.id} value={refFor(x)}>{x.name}{x.kind === 'world' && x.isWorld !== true ? ` (${t('cogitaChoose.edit.landscape')})` : ''}</option>)}
                  {gone === 'gone' && <option value={w.ref}>{t('cogitaChoose.edit.goneOption', { ref: w.ref })}</option>}
                </select>
              </label>
              )}
              {gone !== undefined && <p className="wk-error" data-choose-edit-flag={i}>{t(gone === 'gone' ? 'cogitaChoose.edit.gone' : `cogitaChoose.edit.none.${w.kind}`)}</p>}
              <div className="cg-ways-edit-words">
                <label className="wk-field"><span>{t('cogitaChoose.edit.role')}</span>
                  <input value={w.role} disabled={busy} placeholder={t('cogitaChoose.way.n', { n: i + 1 })} onChange={(e) => change(i, { role: e.target.value })} /></label>
                <label className="wk-field"><span>{t('cogitaChoose.edit.ownTitle')}</span>
                  <input value={w.title} disabled={busy} placeholder={found?.name ?? t(`cogitaChoose.kind.${w.kind}`)} onChange={(e) => change(i, { title: e.target.value })} /></label>
                <label className="wk-field"><span>{t('cogitaChoose.edit.ownText')}</span>
                  <input value={w.text} disabled={busy} placeholder={t(`cogitaChoose.says.${w.kind}`)} onChange={(e) => change(i, { text: e.target.value })} /></label>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="wk-actions">
        {WAY_KINDS.map((kind) => (
          <button key={kind} type="button" className="wk-btn wk-btn-line" title={kind === 'session' ? t('cogitaChoose.says.session') : undefined} disabled={busy} onClick={() => add(kind)} data-choose-edit-add={kind}>
            <Icon name={KIND_ICON[kind]} />{t(`cogitaChoose.edit.add.${kind}`)}
          </button>
        ))}
      </div>
    </section>
  );
}

/** Die Einstellungen einer Sitzung: zugeklappt ein Satz (wie viele Fragen, wer spielen darf), aufgeklappt der Editor des Bausteins. */
function SessionSettingsEditor({ way, library, busy, onChange }: { way: WaySetting; library: string; busy: boolean; onChange: (settings: Readonly<Record<string, string>>) => void }) {
  const t = useT();
  const [open, setOpen] = useState(way.settings === undefined);
  const raw = { ...way.settings, library };
  const c = playRead(raw);
  return (
    <div className="cg-ways-edit-session" data-choose-edit-session={way.ref}>
      <button type="button" className="wk-link-btn" aria-expanded={open} onClick={() => setOpen(!open)} data-choose-edit-session-open="">
        {t('pagePlay.view.questions', { count: c.count })} · {t(`pagePlay.edit.${c.modes}`)} {open ? '▴' : '▾'}
      </button>
      {open && <PlayEditor raw={raw} busy={busy} onSet={(patch) => onChange(Object.fromEntries(Object.entries({ ...way.settings, ...patch }).filter(([, v]) => v !== '')))} />}
    </div>
  );
}
