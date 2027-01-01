/**
 * FORMS — A PIECE OF THE BREVIARY THAT IS MISSING IN OUR LIBRARY, READ FROM THE WEBSITE NAMED THERE. Beside its link stands "Show text" where this reader and this device
 * may have it. Asked after a tap, or where somebody switched "always" on for this device; the website is never asked ahead.
 *
 * The words belong to others and look like it: their own box, plain, with their source. They are only on this page and only as long as it is open: the form
 * does not know them, so nothing made from the form (paper, screen, "together", an arrangement, a file, the comparison) can have them.
 */
import '../fetch/fetch.css';
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { useT } from '../../core/i18n';
import { Loading } from '../../ui/Loading';
import { setShowsAlways, useShowsAlways } from '../fetch/device';
import { fetchOffice, officeFor, type OfficeAsk, type OfficeThere } from '../fetch/office';
import { shut } from '../fetch/shelf';
import { deviceHere, loadSources, wireOf, type Sources } from '../fetch/sources';
import type { Template } from '../fetch/template';
import { todayIn } from '../liturgy/calendar';
import { DEFAULT_CONTEXT } from '../liturgy/schema';
import type { MissingPiece } from './fetchSlot';
import { piecesFor } from './fetched';
import { runOf } from './hourRuns';

/** Why there is only the link. `off`: that is what the source is for; no word is needed. */
type Why = 'off' | 'closed' | 'app' | 'unknown';
interface One { readonly template: Template; readonly there: OfficeThere; readonly ask: OfficeAsk; readonly why: Why | null }

const tongue = (l: string): string => l.split('-')[0]!.toLowerCase();

export default function OfficeFetch({ piece }: { piece: MissingPiece }) {
  const t = useT(), always = useShowsAlways(), [round, setRound] = useState(0), [sources, setSources] = useState<Sources | 'coming' | 'lost'>('coming');
  useEffect(() => {
    let alive = true;
    loadSources().then((s) => { if (alive) setSources(s); }, () => { if (alive) setSources('lost'); });
    return () => { alive = false; };
  }, [round]);
  if (sources === 'coming') return null;
  if (sources === 'lost') return piece.first ? <p className="wk-note">{t('fetch.lost')} <button type="button" className="wk-link-btn" onClick={() => { setSources('coming'); setRound((n) => n + 1); }}>{t('fetch.again')}</button></p> : null;
  const rows = sources.templates.flatMap((template): One[] => {
    if (template.of !== 'office' || tongue(template.lang) !== tongue(piece.language)) return [];
    const ask: OfficeAsk = { me: sources.me, date: piece.date, hour: piece.hour, today: todayIn(DEFAULT_CONTEXT.time_zone) }, there = officeFor(template, ask);
    if (there === null) return [];
    const no = shut(template, { me: sources.me, device: deviceHere, use: 'read' });
    return [{ template, there, ask, why: no === 'off' || there.text === 'no' ? 'off' : there.text === 'closed' ? 'closed' : no === 'app' ? 'app' : piece.psalms === null || piece.psalms.length === 0 ? 'unknown' : null }];
  });
  return (
    <>
      {rows.map((r) => <Website key={r.template.key} one={r} piece={piece} always={always} />)}
      {piece.first && rows.some((r) => r.why === null) && (
        <label className="fch-always"><input type="checkbox" checked={always} onChange={(e) => setShowsAlways(e.target.checked)} data-fetch-always="" /><span>{t('fetch.always')} <span className="fch-quiet">{t('arrangements.fetched.alwaysSays')}</span></span></label>
      )}
    </>
  );
}

function Website({ one: { template, there, ask, why }, piece, always }: { one: One; piece: MissingPiece; always: boolean }) {
  const t = useT(), box = useRef<HTMLElement>(null), run = runOf(piece.hold, template.key), state = useSyncExternalStore(run.subscribe, run.now);
  /* `closed`: somebody put it away; "always" does not bring it back by itself */
  const [open, setOpen] = useState(false), [closed, setClosed] = useState(false), me = useRef({}).current;
  const show = useCallback((again = false): void => {
    setOpen(true);
    run.show(me, async (signal) => {
      const only = { ok: false as const, link: there.link, why: 'net' as const };
      try { return await fetchOffice(template, ask, { psalms: piece.psalms ?? [] }, await wireOf(template), signal) ?? only; } catch { return only; }
    }, again);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run]);
  const hide = useCallback((): void => { setOpen(false); run.close(me); }, [run, me]);
  /* Gone with the hour and with the page, also from what a browser keeps of it to go back to. */
  useEffect(() => {
    window.addEventListener('pagehide', hide);
    return () => { window.removeEventListener('pagehide', hide); hide(); };
  }, [hide]);
  /* "Always" counts only for what somebody can see. */
  useEffect(() => {
    const e = box.current;
    if (!always || why !== null || open || closed || e === null) return undefined;
    if (typeof IntersectionObserver === 'undefined') { show(); return undefined; }
    const eye = new IntersectionObserver((seen) => { if (seen.some((s) => s.isIntersecting)) { eye.disconnect(); show(); } });
    eye.observe(e);
    return () => eye.disconnect();
  }, [always, why, open, closed, show]);

  const got = open && typeof state !== 'string' ? state : null, coming = open && state === 'coming';
  const pieces = got?.ok === true ? piecesFor(piece.place, piece.places, got.parts) : [], shown = pieces.length > 0;
  const says = why === 'app' ? 'fetch.only.app' : why === 'closed' || why === 'unknown' ? `arrangements.fetched.${why}` : null;
  const failed = got === null || shown ? null : got.ok ? 'part' : got.why;
  return (
    <article ref={box} className="fch-one" data-office={template.key} data-office-state={coming ? 'coming' : shown ? 'shown' : failed ?? 'closed'} aria-busy={coming}>
      <p className="fch-quiet">{template.edition} · {template.name}</p>
      {says !== null && <p className="fch-quiet" data-office-why={why}>{t(says)}</p>}
      {coming && <Loading lines={3} label={t('fetch.coming', { name: template.name })} />}
      {failed !== null && <p role="status">{t(failed === 'psalms' || failed === 'part' || failed === 'closed' ? `arrangements.fetched.${failed}` : failed === 'net' ? 'fetch.failed.net' : 'arrangements.fetched.page')}</p>}
      {shown && <>
        <div className="fch-text" lang={template.lang} dir="ltr" data-print="no" data-office-text="">
          {pieces.map((p, i) => <div key={i}>{p.psalm !== undefined && <p className="fch-quiet">{p.psalm}</p>}{p.lines.map((x, k) => <p key={k}>{x}</p>)}</div>)}
        </div>
        <p className="fch-noprinted">{t('fetch.notPrinted')}</p>
        <p className="fch-quiet">{t('fetch.from', { name: template.name })} {t('arrangements.fetched.look')} {template.rights.says}</p>
      </>}
      <p className="fch-acts">
        {why === null && !coming && !shown && failed !== 'part' && failed !== 'psalms' && <button type="button" className="wk-btn" onClick={() => { setClosed(false); show(failed !== null); }} data-fetch-show="">{t(failed === null ? 'fetch.show' : 'fetch.again')}</button>}
        {(shown || coming) && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { setClosed(true); hide(); }} data-fetch-hide="">{t('fetch.hide')}</button>}
        <a className="wk-link" href={there.link} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer" data-fetch-link="">{t('fetch.link', { name: template.name })}</a>
      </p>
    </article>
  );
}
