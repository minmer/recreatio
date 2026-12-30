/** 2026-12-30 — an existing page in the new form: look at it, take it over, and back (`docTurn.ts`). */

import { useRef, useState } from 'react';

import { useT } from '../../core/i18n';
import { WorkspaceError } from '../../core/session';
import { pagePath, pageSteps, viewPath } from '../../routes';
import { loadDesk } from '../../workspace/desk';
import { Icon } from '../../ui/icons';
import { toast } from '../../ui/dialogs';
import { loadPage, pageModeOf, pageViewOf, savePageLook, saveParts, toDraft, type DraftPart, type PageContent, type PageMode } from '../page';
import { readLook, writeLook, type Look } from '../slides/slideLook';
import { isDocPage } from './docModel';
import { formBefore, turnPage, turnPageBack, turnProblem } from './docTurn';
import './docEdit.css';

/** The address that shows a page in the new form without changing it. */
export const TURN_ASKED = 'nowa';
export const turnPath = (path: string): string => `${pagePath(path)}?${TURN_ASKED}=1`;

const writes = (path: string, seen: string | null) => ({
  parts: (parts: readonly DraftPart[]) => saveParts(path, parts, seen),
  look: (mode: PageMode, look: Look) => savePageLook(path, { mode, theme: writeLook(look) })
});

/** Always on what lies at the service now, never on what a window opened an hour ago shows. */
async function back(path: string): Promise<void> {
  const page = await loadPage(path);
  await turnPageBack(writes(path, page.partsMark ?? null), page.parts.map(toDraft), readLook(page.theme));
}

const said = (e: unknown, other: string): string => (e instanceof WorkspaceError ? e.message : other);

/** Under the page that is only being looked at. */
export function TurnBar({ page, onDone }: { readonly page: PageContent; readonly onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const path = page.aliasOf ?? page.path;
  const look = readLook(page.theme);
  const mode = pageModeOf(page.mode);
  const form = pageViewOf(mode, look);
  const parts = page.parts.map(toDraft);
  const problem = turnProblem(parts, form);
  const leave = () => { window.location.hash = pagePath(page.path).slice(1); };

  const undo = () => void back(path).then(() => { toast(t('pageDocEdit.turn.isBack'), { kind: 'ok' }); onDone(); }, (e) => toast(said(e, t('pageDocEdit.failed')), { kind: 'error' }));
  const take = async () => {
    setBusy(true);
    setFailed(null);
    try {
      await turnPage(writes(path, page.partsMark ?? null), parts, mode, look);
      leave();
      onDone();
      toast(t('pageDocEdit.turn.done'), { kind: 'ok', ms: 15000, action: { label: t('pageDocEdit.turn.back'), run: undo } });
    } catch (e) {
      setFailed(said(e, t('pageDocEdit.failed')));
      setBusy(false);
    }
  };

  return (
    <aside className="pd-turn" data-turn="" aria-label={t('pageDocEdit.turn.label')}>
      <div className="pd-turn-in">
        <p>
          <strong>{t('pageDocEdit.turn.label')}</strong> {t('pageDocEdit.turn.only')}
          {form !== 'page' && <> {t(`pageDocEdit.turn.was.${form}`)}</>}
        </p>
        {problem !== null && <p role="alert">{t(`pageDocEdit.turn.problem.${problem}`)}</p>}
        {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || problem !== null} data-turn-take="" onClick={() => void take()}>{busy ? t('pageDocEdit.turn.busy') : t('pageDocEdit.turn.take')}</button>
          <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} data-turn-leave="" onClick={leave}>{t('pageDocEdit.turn.leave')}</button>
        </div>
      </div>
    </aside>
  );
}

/** In the editor of a page in an older form. */
export function TurnLine({ path, unsaved }: { readonly path: string; readonly unsaved: boolean }) {
  const t = useT();
  return (
    <div className="wk-note" data-turn-line="">
      <p>{t('pageDocEdit.turn.says')}</p>
      {unsaved ? <p className="wk-blocker">{t('pageDocEdit.turn.saveFirst')}</p>
        : <a className="wk-btn wk-btn-quiet" href={turnPath(path)} data-turn-see=""><Icon name="eye" />{t('pageDocEdit.turn.see')}</a>}
    </div>
  );
}

/** In the editor of a page that changed over: the one press back. */
export function TurnBackLine({ flush, path, onDone }: { readonly path: string; readonly flush: () => Promise<boolean>; readonly onDone: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const go = async () => {
    setBusy(true);
    setFailed(null);
    try {
      if (!(await flush())) { setFailed(t('pageDocEdit.failed')); return; }
      await back(path);
      toast(t('pageDocEdit.turn.isBack'), { kind: 'ok' });
      onDone();
    } catch (e) {
      setFailed(said(e, t('pageDocEdit.failed')));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="pd-turned" data-turn-back="">
      <p>{t('pageDocEdit.turn.backSays')}</p>
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => void go()}>{busy ? t('pageDocEdit.turn.busy') : t('pageDocEdit.turn.back')}</button>
      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </div>
  );
}

interface Old { readonly path: string; readonly title: string; readonly state: 'old' | 'new' | 'turned' | 'closed' }

/** In the list of pages: which ones are still in an older form. Read only when somebody asks, one page after the other. */
export function OlderPages() {
  const t = useT();
  const [rows, setRows] = useState<readonly Old[] | null>(null);
  const [left, setLeft] = useState(0);
  const running = useRef(false);

  const look = async () => {
    if (running.current) return;
    running.current = true;
    try {
      const pages = (await loadDesk()).pages.filter((p) => p.aliasOf === null);
      setRows([]);
      setLeft(pages.length);
      for (const card of pages) {
        const page = await loadPage(card.path).catch(() => null);
        const title = card.title ?? `recreatio.pl/${card.path}`;
        const parts = page === null ? [] : page.parts.map(toDraft);
        if (page === null || page.locked === true) setRows((had) => [...(had ?? []), { path: card.path, title, state: 'closed' }]);
        else if (parts.length > 0) setRows((had) => [...(had ?? []), { path: card.path, title, state: !isDocPage(parts) ? 'old' : formBefore(parts) !== null ? 'turned' : 'new' }]);
        setLeft((n) => n - 1);
      }
    } catch (e) {
      toast(said(e, t('pageDocEdit.failed')), { kind: 'error' });
    } finally {
      running.current = false;
    }
  };

  const of = (state: Old['state']) => (rows ?? []).filter((r) => r.state === state);
  const edit = (path: string) => viewPath('pages', ...pageSteps(path));
  const lines = (state: Old['state'], end: string, to: (path: string) => string) => (
    <ul className="wk-box pd-older">
      {of(state).map((r) => (
        <li key={r.path}>
          <a className="wk-line" href={to(r.path)}>
            <span className="wk-line-text"><span className="wk-line-title">{r.title}</span><span className="wk-line-sub">{`recreatio.pl/${r.path}`}</span></span>
            <span className="wk-line-end">{end}<Icon name="next" /></span>
          </a>
        </li>
      ))}
    </ul>
  );
  return (
    <details className="wk-fold" data-older-pages="" onToggle={(e) => { if (e.currentTarget.open && rows === null) void look(); }}>
      <summary>{t('pageDocEdit.turn.list.title')}</summary>
      <p>{t('pageDocEdit.turn.list.says')}</p>
      {left > 0 && <p role="status">{t('pageDocEdit.turn.list.left', { count: left })}</p>}
      {of('old').length > 0 && lines('old', t('pageDocEdit.turn.see'), turnPath)}
      {left === 0 && rows !== null && of('old').length === 0 && <p>{t('pageDocEdit.turn.list.none')}</p>}
      {of('turned').length > 0 && <><h3 className="wk-h2">{t('pageDocEdit.turn.list.turned')}</h3>{lines('turned', t('pageDocEdit.turn.list.open'), edit)}</>}
      {of('closed').length > 0 && <><h3 className="wk-h2">{t('pageDocEdit.turn.list.closed')}</h3><p>{t('pageDocEdit.turn.list.closedSays')}</p>{lines('closed', t('pageDocEdit.turn.list.open'), edit)}</>}
    </details>
  );
}
