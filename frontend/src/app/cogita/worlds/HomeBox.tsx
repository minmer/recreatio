/**
 * 2026-12-26 — WHERE ONE WRITES, AND WHERE A THING HAS ITS HOME (documentation/COGITA-WORLDS.md, 4a; the pure part is `home.ts`):
 * <code>
 *   HomeLine    at the top of a knowledge base that is an addition, or has additions this reader can open: the same quiet line as in the
 *               Library and the Scriptorium (`library/CircleUi.tsx`). For anybody else nothing stands there, not even an empty line
 *   HomeBox     Set up → the base says that it is an addition to another base, or stops being one; the dialog says what that means, above
 *               all for somebody who reads the addition but not its home
 * </code>
 */

import { useEffect, useState } from 'react';

import { rich, useT } from '../../core/i18n';
import { viewPath } from '../../routes';
import { toast } from '../../ui/dialogs';
import { Icon } from '../../ui/icons';
import { Loading } from '../../ui/Loading';
import { Modal } from '../../ui/Modal';
import { useTeachChoice } from '../lesson/teachChoice';
import { useBusy, useCtx } from '../ui';
import { homeChoice, leansOnHome, saveHome } from './home';
import { JOINED_ON } from './joined';
import { allNears, nearOf, type Near } from './near';
import { useAdditions, useHome } from './useHome';
import type { JoinedHere } from './useJoined';

type Side = 'knowledge' | 'learn';

/** The names of the additions, each a way there. */
function Ways({ list, side }: { readonly list: readonly Pick<Near, 'libraryId' | 'name'>[]; readonly side: Side }) {
  return <>{list.map((n, i) => <span key={n.libraryId}>{i > 0 && ', '}<a className="cg-home-way" href={viewPath(side, n.libraryId)} data-home-way={n.libraryId}>{n.name}</a></span>)}</>;
}

/** `joined` (4a): on the side of learning an addition shows both as one world, for whoever reads both — said here, with the way to either alone. */
export function HomeLine({ side, joined }: { readonly side: Side; readonly joined?: JoinedHere }) {
  const t = useT();
  const { lib, name, me, writes, base } = useCtx();
  const home = useHome(lib, me);
  const found = useAdditions(lib, me);
  /* Who leads a lesson shows this page to others: no word of an addition, which they may not know. */
  const leading = useTeachChoice(lib.libraryId) === 'lead' && side === 'learn';
  const additions = leading ? [] : found;
  if (home === null && additions.length === 0) return null;
  const readers = base?.areaPublic === true ? t('circles.readers.everyone') : t('circles.readers.members');
  /* Not looked at yet: nothing is claimed about the home. */
  if (home !== null && home.near === undefined && additions.length === 0) return null;
  if (joined?.may === true && home?.near != null) {
    return (
      <div className="wk-note cg-home cg-home-both" data-home-line={joined.alone ? 'alone' : 'together'}>
        <span>{t(joined.alone ? 'cogitaAdditions.line.addsTo' : 'cogitaAdditions.line.together')} <Ways list={[home.near]} side={side} /></span>
        <button type="button" className="wk-btn wk-btn-line" onClick={() => joined.setAlone(!joined.alone)} data-home-both={joined.alone ? 'on' : 'off'}>
          {t(joined.alone ? 'cogitaAdditions.line.seeBoth' : 'cogitaAdditions.line.seeAlone')}
        </button>
      </div>
    );
  }
  return (
    <p className="wk-note cg-home" data-home-line={home === null ? 'home' : home.near == null ? 'away' : 'addition'}>
      {writes && side === 'knowledge' && <>{t('circles.line.writeIn', { name, readers })} · </>}
      {home !== null && (home.near == null ? t('cogitaAdditions.line.away') : <>{t('cogitaAdditions.line.addsTo')} <Ways list={[home.near]} side={side} /></>)}
      {additions.length > 0 && <>{home !== null && ' · '}{side === 'learn' && JOINED_ON ? t('cogitaAdditions.line.seeWith') : t('cogitaAdditions.line.additions', { count: additions.length })} <Ways list={additions} side={side} /></>}
    </p>
  );
}

/** "Home of this world" in Set up. */
export function HomeBox() {
  const t = useT();
  const { lib, name, me, writes } = useCtx();
  const home = useHome(lib, me);
  const additions = useAdditions(lib, me);
  const [open, setOpen] = useState<'make' | 'undo' | null>(null);
  if (me === null || !writes) return null;
  return (
    <section className="cg-card" data-home-box={home === null ? '' : home.id}>
      <h3>{t('cogitaAdditions.box.title')}</h3>
      {home === null ? (
        <>
          <p>{t('cogitaAdditions.box.none')}</p>
          {additions.length > 0
            ? <p className="cg-home" data-home-has={additions.length}>{t('cogitaAdditions.line.additions', { count: additions.length })} <Ways list={additions} side="knowledge" />. {t('cogitaAdditions.box.isHome')}</p>
            : <div className="cg-row"><button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen('make')} data-home-make="">{t('cogitaAdditions.box.make')}</button></div>}
        </>
      ) : (
        <>
          <p className="cg-home">
            {home.near === undefined ? t('cogitaAdditions.box.looking') : home.near === null ? t('cogitaAdditions.line.away')
              : <>{t('cogitaAdditions.line.addsTo')} <Ways list={[home.near]} side="knowledge" />.</>}{' '}
            {t('cogitaAdditions.box.adds')}
          </p>
          <div className="cg-row"><button type="button" className="wk-btn wk-btn-line" onClick={() => setOpen('undo')} data-home-undo="">{t('cogitaAdditions.box.undo')}</button></div>
        </>
      )}
      {open === 'make' && <MakeAddition onClose={() => setOpen(null)} name={name} />}
      {open === 'undo' && <UndoAddition onClose={() => setOpen(null)} name={name} home={home?.near?.name ?? ''} />}
    </section>
  );
}

const B = { b: (s: string) => <strong>{s}</strong> };

function MakeAddition({ onClose, name }: { readonly onClose: () => void; readonly name: string }) {
  const t = useT();
  const { lib, me } = useCtx();
  const { busy, failed, run } = useBusy();
  const [nears, setNears] = useState<readonly Near[] | null>(null);
  const [pick, setPick] = useState('');
  useEffect(() => {
    let alive = true;
    if (me !== null) void allNears(me).then((list) => { if (alive) setNears([...list].sort((a, b) => a.name.localeCompare(b.name))); }, () => { if (alive) setNears([]); });
    return () => { alive = false; };
  }, [me]);
  const here = nears?.find((n) => n.libraryId === lib.libraryId);
  const others = (nears ?? []).filter((n) => n.libraryId !== lib.libraryId);
  const choices = others.filter((n) => { const c = homeChoice(lib.libraryId, n, nears ?? []); return c === 'ok' || c === 'names'; });
  const chosen = choices.find((n) => n.libraryId === pick);
  const names = chosen !== undefined && homeChoice(lib.libraryId, chosen, nears ?? []) === 'names';
  /* Who misses the home: nobody, when everybody reads it, or when both lie in one area that is not open to everybody. */
  const all = chosen !== undefined && (chosen.open || (chosen.areaId === lib.areaId && here?.open !== true));
  const make = () => run(async () => {
    if (chosen === undefined) return;
    await saveHome(lib, chosen);
    if (me !== null) await nearOf({ me }, lib.libraryId, true).catch(() => null);
    toast(t('cogitaAdditions.dialog.made', { name, home: chosen.name }));
    onClose();
  });
  return (
    <Modal title={t('cogitaAdditions.dialog.makeTitle', { name })} onClose={onClose}>
      <div className="cg cg-home-dialog" data-home-dialog="make">
        <p>{t('cogitaAdditions.dialog.what')}</p>
        {nears === null ? <Loading label={t('cogitaAdditions.box.looking')} /> : choices.length === 0 ? <p className="wk-empty">{t('cogitaAdditions.dialog.nowhere')}</p> : (
          <label className="wk-field">
            <span>{t('cogitaAdditions.dialog.home')}</span>
            <select value={pick} disabled={busy} onChange={(e) => setPick(e.target.value)} data-home-pick="">
              <option value="">{t('cogitaAdditions.dialog.choose')}</option>
              {choices.map((n) => <option key={n.libraryId} value={n.libraryId}>{n.open ? t('cogitaAdditions.dialog.openWorld', { name: n.name }) : n.name}</option>)}
            </select>
          </label>
        )}
        {chosen !== undefined && names && <p className="wk-warn" data-home-names="">{rich(t('cogitaAdditions.dialog.names', { name, home: chosen.name }), B)}</p>}
        {chosen !== undefined && !names && (
          <ul className="cg-home-says" data-home-says={all ? 'all' : 'some'}>
            <li><Icon name="check" /><span>{rich(t('cogitaAdditions.dialog.stays', { name, home: chosen.name }), B)}</span></li>
            <li><Icon name="check" /><span>{rich(t('cogitaAdditions.dialog.silent', { name, home: chosen.name }), B)}</span></li>
            <li className={all ? undefined : 'is-warn'}><Icon name={all ? 'check' : 'info'} /><span>{rich(t(all ? 'cogitaAdditions.dialog.everybody' : 'cogitaAdditions.dialog.without', { name, home: chosen.name }), B)}</span></li>
          </ul>
        )}
        {failed !== null && <p className="wk-error">{failed}</p>}
        <div className="cg-row">
          <button type="button" className="wk-btn" disabled={busy || chosen === undefined || names} onClick={() => void make()} data-home-do="">{t('cogitaAdditions.dialog.make')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </div>
    </Modal>
  );
}

function UndoAddition({ onClose, name, home }: { readonly onClose: () => void; readonly name: string; readonly home: string }) {
  const t = useT();
  const { lib, me } = useCtx();
  const { busy, failed, run } = useBusy();
  const leans = leansOnHome(lib);
  const undo = () => run(async () => {
    await saveHome(lib, null);
    if (me !== null) await nearOf({ me }, lib.libraryId, true).catch(() => null);
    toast(t('cogitaAdditions.dialog.undone', { name }));
    onClose();
  });
  return (
    <Modal title={t('cogitaAdditions.dialog.undoTitle', { name })} onClose={onClose}>
      <div className="cg cg-home-dialog" data-home-dialog="undo">
        <p>{t('cogitaAdditions.dialog.undoSays')}</p>
        {leans > 0 && <p className="wk-warn" data-home-leans={leans}>{t('cogitaAdditions.dialog.leans', { count: leans, home })}</p>}
        {failed !== null && <p className="wk-error">{failed}</p>}
        <div className="cg-row">
          <button type="button" className="wk-btn" disabled={busy} onClick={() => void undo()} data-home-do="">{t('cogitaAdditions.box.undo')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" onClick={onClose}>{t('common.cancel')}</button>
        </div>
      </div>
    </Modal>
  );
}
