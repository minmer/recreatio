/**
 * REFERENCES — BEFORE SOMETHING GOES: what builds on it, shown while it is still being looked for. Nothing waits for the search: whoever is
 * sure may go on at once, and what could not be checked (no network, no key) is named. One question for every place that deletes
 * (`askBeforeGone`), one list for those that have their own window (`BuildsOnThis`).
 */

import { useEffect, useState } from 'react';

import { t, useT } from '../core/i18n';
import { ask } from '../ui/dialogs';
import { dependantsOf } from './browser';
import { targetsOf, type Dependant, type Dependants, type Targets } from './dependants';

const SHOWN = 12;
const START: Dependants = { found: [], looking: [], unchecked: [], blind: false, done: false };

/** One place in words: what it is, where in it, in which collection. */
function Row({ one, onGo }: { one: Dependant; onGo?: () => void }) {
  const t = useT();
  const way = t(`refs.way.${one.way}`);
  return (
    <li data-builds-on={one.way}>
      <a href={one.href} onClick={onGo}>{one.title.trim() === '' ? t('refs.anEntry') : one.title}</a>
      <small> {[t(`refs.part.${one.part}`), one.title === one.collection ? '' : one.collection, way, one.place].filter((s) => s !== '').join(' · ')}</small>
    </li>
  );
}

/** `onGo`: before one follows a link out of here (a window closes). */
export function BuildsOnThis({ targets, onGo }: { targets: readonly string[] | Targets; onGo?: () => void }) {
  const [now, setNow] = useState<Dependants>(START);
  const what = JSON.stringify(targetsOf(targets));
  useEffect(() => {
    const stop = new AbortController();
    setNow(START);
    void dependantsOf(JSON.parse(what) as Targets, { signal: stop.signal, onUpdate: setNow });
    return () => { stop.abort(); };
  }, [what]);
  return <Found now={now} onGo={onGo} />;
}

/** What is known by now; at the end also where nobody looked. */
export function Found({ now, onGo }: { now: Dependants; onGo?: () => void }) {
  const t = useT();
  const [all, setAll] = useState(false);
  const rows = all ? now.found : now.found.slice(0, SHOWN);
  const why = (['offline', 'locked', 'failed'] as const).map((w) => ({ w, names: now.unchecked.filter((u) => u.why === w).map((u) => u.name || t('refs.unnamed')) })).filter((x) => x.names.length > 0);
  return (
    <div data-builds-on-this={now.done ? 'done' : 'looking'}>
      {now.found.length > 0 && (
        <>
          <p><strong>{t('refs.found', { count: now.found.length })}</strong></p>
          <ul className="wk-list">{rows.map((one, i) => <Row key={`${one.library}|${one.id}|${one.way}|${i}`} one={one} onGo={onGo} />)}</ul>
          {rows.length < now.found.length && <button type="button" className="wk-link-btn" onClick={() => setAll(true)}>{t('refs.showAll', { count: now.found.length })}</button>}
        </>
      )}
      <p className={now.done && !now.blind && now.found.length > 0 ? undefined : 'wk-note'} role="status">
        {!now.done ? (now.looking.length === 0 ? t('refs.looking') : t('refs.lookingIn', { count: now.looking.length }))
          : now.blind ? t('refs.blind')
            : now.found.length === 0 ? (now.unchecked.length === 0 ? t('refs.nothing') : t('refs.nothingSoFar')) : ''}
      </p>
      {now.done && <p className="wk-note" data-not-searched="">{t('refs.notSearched')}</p>}
      {why.map(({ w, names }) => <p key={w} className="wk-note" data-unchecked={w}>{t(`refs.unchecked.${w}`, { names: names.join(', ') })}</p>)}
    </div>
  );
}

/** A window that `ask` opened closes as on Esc: whoever follows a link has answered with no. */
const closeWindow = (): void => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); };

/** THE QUESTION BEFORE DELETING: up to its first "?" the title, then what goes with it, then who builds on it. `true`: do it anyway. */
export function askBeforeGone(question: string, targets: readonly string[] | Targets): Promise<boolean> {
  const cut = question.indexOf('?') + 1 || question.length;
  const more = question.slice(cut).trim();
  return ask({
    title: question.slice(0, cut).trim(), confirm: t('common.delete'), danger: true,
    body: <>{more !== '' && <p className="ui-ask-body">{more}</p>}<BuildsOnThis targets={targets} onGo={closeWindow} /></>
  });
}

/** "Explained at length in Orbis: tower …": the towers that name this entry, looked for when it is opened, never stored. */
export function ExplainedInOrbis({ id }: { id: string }) {
  const t = useT();
  const [asked, setAsked] = useState(false);
  const [now, setNow] = useState<Dependants>(START);
  useEffect(() => { setAsked(false); setNow(START); }, [id]);
  useEffect(() => {
    if (!asked) return undefined;
    const stop = new AbortController();
    void dependantsOf([id], { signal: stop.signal, onUpdate: setNow, parts: ['orbis'] });
    return () => { stop.abort(); };
  }, [asked, id]);
  const towers = [...new Map(now.found.map((f) => [f.id, f])).values()];
  return (
    <details className="cg-card" data-explained-in={id} onToggle={(e) => { if (e.currentTarget.open) setAsked(true); }}>
      <summary>{t('refs.explained.title')}</summary>
      {towers.length > 0 && <ul className="wk-list">{towers.map((one) => <Row key={one.id} one={one} />)}</ul>}
      {asked && <p className="wk-note" role="status">{!now.done ? t('refs.looking') : now.blind || now.unchecked.length > 0 ? t('refs.explained.partly') : towers.length === 0 ? t('refs.explained.none') : ''}</p>}
    </details>
  );
}
