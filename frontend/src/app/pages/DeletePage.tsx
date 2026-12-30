/** 2026-12-30 — deleting a page, and the list „Bin" (`pageBin.ts`). The question says what happens before anything happens. */

import { useState } from 'react';

import { useT } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { WorkspaceError, type Who } from '../core/session';
import { loadModules } from '../modules/module';
import { mayAct } from '../roles/roleAct';
import { ask, toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { loadDesk, pageName, type BinCard, type Desk } from '../workspace/desk';
import { asideOrder, binDay, binOrder, bringBack, HalfWay, isLate, lookBin, outcome, putAside, type BinLook, type BinThen, type PageNames } from './pageBin';

type T = ReturnType<typeof useT>;
type Names = Readonly<Pick<Map<string, string>, 'get'>>;
const said = (e: unknown, t: T): string => (e instanceof WorkspaceError ? e.message : t('core.session.failed'));
const WORDED: ReadonlySet<string> = new Set(['home', 'start', 'alias', 'domain', 'in-bin']);

/** Names of the pages a sentence speaks of: the first few, how many more, and how many that somebody else leads. */
const listed = ({ pages, others }: PageNames, titles: Names, t: T): string => {
  const names = pages.slice(0, 5).map((path) => titles.get(path) ?? pageName(path, null));
  return [...names, ...(others > 0 ? [t('pageBin.others', { count: others })] : [])].join(', ') + (pages.length > 5 ? ` ${t('pageBin.more', { count: pages.length - 5 })}` : '');
};
const some = (names: PageNames): boolean => names.pages.length + names.others > 0;

/** What changes with one page, one line each; nothing is said about what stays as it is. */
function consequences(then: BinThen, titles: Names, forms: Names, t: T): readonly string[] {
  const lines: string[] = [];
  for (const form of then.forms) {
    const name = forms.get(form.id) ?? '';
    lines.push(`${name === '' ? t('pageBin.then.aForm') : t('pageBin.then.form', { name })}${form.answers === 0 ? '' : ` ${t('pageBin.then.answers', { count: form.answers })}`}`);
  }
  for (const form of then.portals) {
    const name = (form.id === null ? undefined : forms.get(form.id)) ?? '';
    lines.push(name === '' ? t('pageBin.then.aPortal') : t('pageBin.then.portal', { name }));
  }
  if (some(then.menus)) lines.push(t('pageBin.then.menu', { pages: listed(then.menus, titles, t) }));
  if (some(then.links)) lines.push(t('pageBin.then.links', { pages: listed(then.links, titles, t) }));
  if (then.addresses.length > 0) lines.push(t('pageBin.then.addresses', { pages: then.addresses.join(', ') }));
  for (const one of then.groups) lines.push(t(one.after ? 'pageBin.then.after' : 'pageBin.then.group', { name: one.name ?? '…' }));
  if (then.people > 0) lines.push(t('pageBin.then.people', { count: then.people }));
  if (some(then.files)) lines.push(t('pageBin.then.files', { pages: listed(then.files, titles, t) }));
  if (then.fileGroups > 0) lines.push(t('pageBin.then.fileGroups', { count: then.fileGroups }));
  return lines;
}

const Lines = ({ lines }: { readonly lines: readonly string[] }) => (lines.length === 0 ? null : <ul className="ui-ask-list">{lines.map((one) => <li key={one}>{one}</li>)}</ul>);

function Question({ look, titles, forms, onChosen }: { readonly look: BinLook; readonly titles: Names; readonly forms: Names; readonly onChosen: (paths: readonly string[]) => void }) {
  const t = useT();
  const [chosen, setChosen] = useState<readonly string[]>([]);
  const gone = new Set([look.path, ...chosen]);
  const encrypted = look.encrypted.filter((path) => !gone.has(path));
  const own = [...consequences(outcome(look.then, gone), titles, forms, t), ...(look.top ? [t('pageBin.then.code')] : []),
    ...(encrypted.length > 0 ? [t('pageBin.then.encrypted', { pages: listed({ pages: encrypted, others: 0 }, titles, t) })] : [])];
  const along = look.below.filter((one) => one.then !== null && chosen.includes(one.path))
    .map((one) => ({ one, lines: consequences(outcome(one.then!, gone), titles, forms, t) })).filter((each) => each.lines.length > 0);
  const mine = look.below.filter((one) => one.may).map((one) => one.path);
  const choose = (next: readonly string[]) => { setChosen(next); onChosen(next); };
  return (
    <>
      <p className="ui-ask-body">{t('pageBin.what', { date: binDay(look.until) })}</p>
      {look.below.length > 0 && (
        <fieldset className="wk-field" data-bin-below="">
          <legend>{t('pageBin.below', { count: look.below.length })}</legend>
          {mine.length > 2 && (
            <label className="wk-check">
              <input type="checkbox" checked={chosen.length === mine.length} onChange={(e) => choose(e.target.checked ? mine : [])} />
              <span>{t('pageBin.all')}</span>
            </label>
          )}
          {look.below.map((one) => (
            <label key={one.path} className="wk-check">
              <input type="checkbox" checked={chosen.includes(one.path)} disabled={!one.may} data-bin-take={one.path}
                onChange={(e) => choose(e.target.checked ? [...chosen, one.path] : chosen.filter((had) => had !== one.path))} />
              <span>{pageName(one.path, one.title)}{one.may ? '' : ` — ${t('pageBin.notMine')}`}</span>
            </label>
          ))}
        </fieldset>
      )}
      <Lines lines={own} />
      {along.map(({ one, lines }) => (
        <div key={one.path} data-bin-then={one.path}><strong>{pageName(one.path, one.title)}</strong><Lines lines={lines} /></div>
      ))}
    </>
  );
}

/** „Delete page…", with the question before and „Undo" afterwards. */
export function DeletePage({ path, title, who, blocked = null, flush, onChanged }: {
  readonly path: string;
  readonly title: string | null;
  readonly who: Who;
  /** Why not now (something is not saved yet). */
  readonly blocked?: string | null;
  /** What is still on its way goes out first; `false`: it did not. */
  readonly flush?: () => Promise<boolean>;
  /** `true`: the page is in the bin; `false`: it is back. */
  readonly onChanged: (gone: boolean) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [no, setNo] = useState<string | null>(null);

  const undo = (paths: readonly string[], name: string) => void bringBack(paths)
    .then(() => { toast(t('pageBin.isBack', { name }), { kind: 'ok' }); onChanged(false); }, (e) => { toast(said(e, t), { kind: 'error' }); onChanged(false); });

  const go = async () => {
    setBusy(true);
    setNo(null);
    try {
      if (flush !== undefined && !(await flush())) { setNo(t('core.session.failed')); return; }
      const [look, { ring }] = await Promise.all([lookBin(path), keysFor(who)]);
      if (look.refused !== null) { setNo(WORDED.has(look.refused.code) ? t(`pageBin.refused.${look.refused.code}`) : look.refused.error); return; }
      if (look.roleId === null || !mayAct(ring, look.roleId)) { setNo(t('pageBin.refused.leader')); return; }
      const [desk, modules] = await Promise.all([loadDesk().catch(() => null),
        [look.then, ...look.below.map((one) => one.then)].some((one) => one !== null && one.forms.length + one.portals.length > 0) ? loadModules().then((r) => r.modules, () => []) : []]);
      const titles = new Map([...look.below, ...(desk?.pages ?? [])].map((one) => [one.path, pageName(one.path, one.title)]));
      const forms = new Map(modules.filter((one) => one.nameLocked !== true && one.nameMissing !== true).map((one) => [one.moduleId, one.name.trim()]));
      const name = pageName(path, title);
      let below: readonly string[] = [];
      const yes = await ask({
        title: t('pageBin.title', { name }),
        body: <Question look={look} titles={titles} forms={forms} onChosen={(paths) => { below = paths; }} />,
        confirm: t('pageBin.confirm'),
        danger: true
      });
      if (!yes) return;
      const paths = asideOrder(path, below);
      await putAside(paths);
      onChanged(true);
      toast(paths.length === 1 ? t('pageBin.done', { name }) : t('pageBin.doneMore', { count: paths.length }),
        { kind: 'ok', ms: 15000, action: { label: t('pageBin.undo'), run: () => undo(paths, name) } });
    } catch (e) {
      setNo(said(e, t));
      if (e instanceof HalfWay && e.done.length > 0) onChanged(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="wk-actions" data-page-delete="">
      <button type="button" className="wk-btn wk-btn-quiet" disabled={busy || blocked !== null} onClick={() => void go()}><Icon name="trash" />{t('pageBin.button')}</button>
      {blocked !== null && <span className="wk-blocker">{blocked}</span>}
      {no !== null && <p className="wk-error" role="alert">{no}</p>}
    </div>
  );
}

function useBack(onChanged: () => void) {
  const t = useT();
  const [busy, setBusy] = useState<string | null>(null);
  const back = async (path: string, name: string) => {
    setBusy(path);
    try {
      await bringBack([path]);
      toast(t('pageBin.isBack', { name }), { kind: 'ok' });
      onChanged();
    } catch (e) {
      toast(said(e, t), { kind: 'error' });
    } finally {
      setBusy(null);
    }
  };
  return { busy, back };
}

/** In place of the editor: the address of a page that lies in the bin was opened. */
export function BinnedPage({ card, onChanged }: { readonly card: BinCard; readonly onChanged: () => void }) {
  const t = useT();
  const { busy, back } = useBack(onChanged);
  const name = pageName(card.path, card.title);
  return (
    <div className="ui-empty" data-binned-page="">
      <h2 className="wk-h2">{t('pageBin.done', { name })}</h2>
      <p>{isLate(card.until) ? t('pageBin.hereLate') : t('pageBin.here', { date: binDay(card.until) })}</p>
      <button type="button" className="wk-btn" disabled={busy !== null} onClick={() => void back(card.path, name)}>{t('pageBin.list.back')}</button>
    </div>
  );
}

/** In the list of pages, folded, and only when something lies there. */
export function BinList({ desk, onChanged }: { readonly desk: Desk; readonly onChanged: () => void }) {
  const t = useT();
  const { busy, back } = useBack(onChanged);
  if (desk.bin == null || desk.bin.length === 0) return null;
  return (
    <details className="wk-fold" data-page-bin="">
      <summary>{t('pageBin.list.title', { count: desk.bin.length })}</summary>
      <p>{t('pageBin.list.says')}</p>
      <ul className="wk-page-list">
        {binOrder(desk.bin).map((one) => {
          const name = pageName(one.path, one.title);
          return (
            <li key={one.path} data-binned={one.path}>
              <span className="wk-page-name">{name}{name !== one.path && <small className="wk-page-at">{one.path}</small>}</span>
              <span className="wk-row-side">{isLate(one.until) ? t('pageBin.list.late') : t('pageBin.list.until', { date: binDay(one.until) })}</span>
              <span className="wk-part-acts">
                <button type="button" className="wk-link-btn" disabled={busy !== null} aria-label={t('pageBin.list.backName', { name })} onClick={() => void back(one.path, name)}>{t('pageBin.list.back')}</button>
              </span>
            </li>
          );
        })}
      </ul>
    </details>
  );
}
