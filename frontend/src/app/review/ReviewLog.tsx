/**
 * THE REVIEW LOG OF A COLLECTION (documentation/orbis/REVIEW-LOG.md), for its authors: what waits for an import, what changed since its last
 * check, what was never checked, who works on what, and all records and messages of people and assistants. A person records a check,
 * reserves, frees, answers. Nothing here changes the content, and nothing happens by itself: what an assistant writes is a hint.
 *
 * It brings no page title: the view it stands in has one. `libraryId` and `kind` are enough.
 */

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';

import { fmtDate, useT, type T } from '../core/i18n';
import { useMe, useWho, type Me } from '../core/me';
import { partPath } from '../routes';
import { fold } from '../shell/search';
import { ask, toast } from '../ui/dialogs';
import { Loading } from '../ui/Loading';
import { openLog, slotsOf, type LogOpened, type OpenedLog } from './openLog';
import { addNote, changeHolds, restartKey, type HoldAction, type NoteRow, type OpenNote } from './reviewKeys';
import { printsOf, RESULTS, type Result } from './reviewRecord';
import { GROUPS, groupOf, logOf, type Group, type Item, type LastCheck, type Log } from './reviewState';
import { targetsOf, type TargetSet } from './targets';
import './review.css';

export interface ReviewLogProps {
  readonly libraryId: string;
  /** The kind of the collection: `orbis`, `knowledge`, `books`, `writing`, `liturgy`. */
  readonly kind: string;
  /** Where what waits is imported; in Orbis the import of this world without being told. */
  readonly importHref?: string;
  /** Where a target is read; in Orbis its page on the author's side without being told. */
  readonly hrefOf?: (targetId: string) => string | undefined;
}

const SHOWN = 20;
const MAX_TEXT = 8000;
const when = (iso: string, t: T): string => fmtDate(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }, t.lang);
const said = (e: unknown, t: T): string => (e instanceof Error && e.message !== '' ? e.message : t('common.failed'));

export function ReviewLog({ libraryId, kind, importHref, hrefOf }: ReviewLogProps) {
  const t = useT();
  const who = useWho();
  const me = useMe(who);
  const [opened, setOpened] = useState<LogOpened | null>(null);
  const [set, setSet] = useState<{ readonly set: TargetSet; readonly slots: readonly string[] } | null>(null);
  const [reading, setReading] = useState<{ readonly done: number; readonly total: number } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const ring = me?.ring;
  const log = opened !== null && 'log' in opened ? opened.log : null;

  useEffect(() => {
    if (ring === undefined) return undefined;
    let alive = true;
    setFailed(null);
    void openLog(ring, libraryId).then((one) => { if (alive) setOpened(one); }, (e: unknown) => { if (alive) setFailed(said(e, t)); });
    return () => { alive = false; };
  }, [ring, libraryId, tick, t]);

  /* What assistants have of this collection is brought up to date too, once per tab. */
  const at = log?.writes === true ? log.areaId : null;
  useEffect(() => {
    if (ring === undefined || at === null) return;
    void import('../aiAccess/aiAccess').then((m) => m.aiCatchUp(ring, at, libraryId)).catch(() => undefined);
  }, [ring, at, libraryId]);

  /* What can be checked is read once; the log itself again after every step. */
  const began = log !== null;
  useEffect(() => {
    if (ring === undefined || !began || log === null) return undefined;
    let alive = true;
    void (async () => {
      const found = await targetsOf(ring, libraryId, kind, { say: (done, total) => { if (alive) setReading({ done, total }); } });
      if (found === null) throw new Error(t('review.gone'));
      const slots = await slotsOf(log.keys, found.targets.map((x) => x.id));
      if (alive) setSet({ set: found, slots });
    })().catch((e: unknown) => { if (alive) setFailed(said(e, t)); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ring, libraryId, kind, began]);

  const view = useMemo(() => (log === null || set === null ? null : logOf(set.set, set.slots, log.notes, log.holds, log.now)), [log, set]);
  const reload = useCallback(() => setTick((n) => n + 1), []);

  if (failed !== null) {
    return (
      <div className="rvl">
        <p className="wk-error" role="alert">{failed}</p>
        <button type="button" className="wk-btn rvl-tap" onClick={reload}>{t('review.again')}</button>
      </div>
    );
  }
  if (who === null || me === null) return <p className="wk-note">{t('review.signIn')}</p>;
  if (opened !== null && 'why' in opened) {
    return (
      <div className="rvl">
        <p className="wk-note">{t(`review.${opened.why}`)}</p>
        {opened.areaId !== undefined && me !== undefined && <Restart me={me} areaId={opened.areaId} libraryId={libraryId} reload={reload} />}
      </div>
    );
  }
  if (log === null || view === null || set === null || me === undefined) {
    return <Loading label={reading === null || reading.total === 0 ? t('review.loading') : t('review.reading', { done: reading.done, total: reading.total })} />;
  }

  const orbis = kind === 'orbis';
  const link = hrefOf ?? ((id: string) => (orbis && id.toLowerCase() !== libraryId.toLowerCase() ? partPath('orbis', libraryId, 'author', 'tower', id) : undefined));
  return <Shown log={log} view={view} set={set.set} libraryId={libraryId} me={me} reload={reload} hrefOf={link} importHref={importHref ?? (orbis ? partPath('orbis', libraryId, 'author', 'import') : undefined)} />;
}

export default ReviewLog;

/** Only for who leads the area, and only after a question: the key opens for nobody, a new one begins the log again. */
function Restart({ me, areaId, libraryId, reload }: { readonly me: Me; readonly areaId: string; readonly libraryId: string; readonly reload: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  return (
    <div className="wk-actions">
      <button type="button" className="wk-link-btn rvl-tap" disabled={busy} onClick={() => void (async () => {
        if (!await ask({ title: t('review.restart.ask'), body: t('review.restart.body'), confirm: t('review.restart.yes') })) return;
        setBusy(true);
        try {
          const done = await restartKey(me.ring, areaId, libraryId);
          toast(t(done ? 'review.restart.done' : 'review.restart.no'), { kind: done ? 'ok' : 'error' });
          if (done) void import('../aiAccess/aiAccess').then((m) => m.ensureAiSnapshot(me.ring, areaId, libraryId, [0])).catch(() => undefined);
        } catch (e) { toast(said(e, t), { kind: 'error' }); } finally { setBusy(false); reload(); }
      })()}>{t('review.restart.open')}</button>
    </div>
  );
}

interface Doing {
  readonly log: OpenedLog; readonly view: Log; readonly set: TargetSet; readonly libraryId: string; readonly me: Me;
  readonly reload: () => void; readonly hrefOf: (id: string) => string | undefined; readonly importHref: string | undefined;
}

function Shown(props: Doing) {
  const { log, view, set, libraryId, me, reload, importHref } = props;
  const t = useT();
  const [find, setFind] = useState('');
  const [busy, setBusy] = useState(false);
  const mine = me.names.get(me.person.id) ?? '';

  /** One step at a time; afterwards the log is read anew, also when somebody else was first. */
  const run = useCallback(async (work: () => Promise<string | null>): Promise<boolean> => {
    setBusy(true);
    try {
      const message = await work();
      if (message !== null) toast(message, { kind: 'ok' });
      return true;
    } catch (e) {
      toast(said(e, t), { kind: 'error' });
      return false;
    } finally { setBusy(false); reload(); }
  }, [reload, t]);

  const hold = useCallback((items: readonly Item[], action: HoldAction, done: string | null) => run(async () => {
    const results = await changeHolds(libraryId, action, items.map((i) => i.slot));
    const refused = results.find((r) => !r.ok);
    if (refused !== undefined) throw new Error(t(`review.refused.${refused.verdict ?? 'taken'}`));
    return done;
  }), [libraryId, run, t]);

  const check = useCallback((item: Item, result: Result, text: string) => run(async () => {
    const { target } = item;
    await addNote(log.keys, libraryId, {
      v: 1, kind: 'check', targets: [target.id], names: [target.name ?? target.title ?? target.id], result, text, by: { name: mine },
      ...(set.state === undefined ? {} : { state: set.state }), prints: printsOf([target], view.printOf)
    });
    /* My own reservation is done with; somebody else's stays. */
    if (item.hold?.state === 'taken' && item.hold.mine) await changeHolds(libraryId, 'giveBack', [item.slot]);
    return t('review.recorded');
  }), [libraryId, log.keys, mine, run, set.state, t, view]);

  const message = useCallback((text: string, about: { readonly target?: Item; readonly to?: string }) => run(async () => {
    const target = about.target?.target;
    await addNote(log.keys, libraryId, {
      v: 1, kind: 'message', text, by: { name: mine }, ...(target === undefined ? {} : { targets: [target.id], names: [target.name ?? target.title ?? target.id] }), ...(about.to === undefined ? {} : { to: about.to })
    });
    return t('review.sent');
  }), [libraryId, log.keys, mine, run, t]);

  const words = fold(find).split(/\s+/).filter((w) => w !== '');
  const groups = useMemo(() => {
    const out = new Map<Group, Item[]>(GROUPS.map((g) => [g, []]));
    for (const item of view.items) {
      const hay = fold(`${item.target.name ?? ''} ${item.target.title ?? ''} ${item.target.in ?? ''}`);
      if (words.every((w) => hay.includes(w))) out.get(groupOf(item))!.push(item);
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, find]);
  const writes = log.writes && log.keys.now !== null;
  const tools: Tools = { busy, writes, view, hrefOf: props.hrefOf, nameOf: (role) => (role === null ? undefined : me.names.get(role) || log.names.get(role) || undefined), who: (row) => whoWrote(row, me, log, t), hold, check, message };
  const waiting = groups.get('waiting')!;

  return (
    <div className="rvl" data-review="log">
      <p className="wk-note">{t('review.lede')}</p>
      {!log.writes && <p className="wk-note">{t('review.readOnly')}</p>}
      {log.writes && log.keys.now === null && <p className="wk-note">{t('review.noKey')}</p>}
      {log.leads && log.keys.now === null && <Restart me={me} areaId={log.areaId} libraryId={libraryId} reload={reload} />}
      {set.unread > 0 && <p className="wk-note">{t('review.unread', { count: set.unread })}</p>}
      {log.closed > 0 && <p className="wk-note">{t('review.closed', { count: log.closed })}</p>}
      {view.items.length > SHOWN && (
        <label className="wk-field">
          <span>{t('review.find')}</span>
          <input type="search" value={find} onChange={(e) => setFind(e.target.value)} />
        </label>
      )}

      {view.items.length === 0 ? <p className="wk-empty">{t('review.empty')}</p> : GROUPS.map((g) => (
        <Section key={g} title={t(`review.group.${g}`)} items={groups.get(g)!} open={g === 'waiting' || g === 'changed' || (g === 'never' && groups.get('changed')!.length === 0)} tools={tools}>
          {g === 'waiting' && waiting.length > 0 && (
            <div className="wk-actions">
              {importHref !== undefined && <a className="wk-btn rvl-tap" href={importHref}>{t('review.toImport')}</a>}
              {writes && (
                <button type="button" className="wk-link-btn rvl-tap" disabled={busy} onClick={() => void (async () => {
                  if (await ask({ title: t('review.allImported.ask', { count: waiting.length }), body: t('review.allImported.body'), confirm: t('review.allImported.yes') })) await hold(waiting, 'imported', t('review.markedImported', { count: waiting.length }));
                })()}>{t('review.allImported.open')}</button>
              )}
            </div>
          )}
        </Section>
      ))}

      <Records log={log} tools={tools} />
    </div>
  );
}

/** Who it was says the service: the role of a person, the connection of an assistant. */
const whoWrote = (row: Pick<NoteRow, 'actor' | 'roleId' | 'client'>, me: Me, log: OpenedLog, t: T): string =>
  row.actor === 'ai' ? row.client || t('review.assistantGone') : (row.roleId !== null && (me.names.get(row.roleId) || log.names.get(row.roleId))) || t('review.somebody');

interface Tools {
  readonly busy: boolean; readonly writes: boolean; readonly view: Log; readonly hrefOf: (id: string) => string | undefined;
  readonly nameOf: (role: string | null) => string | undefined;
  readonly who: (row: NoteRow) => string;
  readonly hold: (items: readonly Item[], action: HoldAction, done: string | null) => Promise<boolean>;
  readonly check: (item: Item, result: Result, text: string) => Promise<boolean>;
  readonly message: (text: string, about: { readonly target?: Item; readonly to?: string }) => Promise<boolean>;
}

function Section({ title, items, open, tools, children }: { readonly title: string; readonly items: readonly Item[]; readonly open: boolean; readonly tools: Tools; readonly children?: ReactNode }) {
  const t = useT();
  const [most, setMost] = useState(SHOWN);
  if (items.length === 0) return null;
  return (
    <details className="rvl-group" open={open}>
      <summary><h2 className="wk-h3">{title} <span className="wk-tag">{items.length}</span></h2></summary>
      {children}
      <ul className="rvl-items">
        {items.slice(0, most).map((item) => <Row key={item.target.id} item={item} tools={tools} />)}
      </ul>
      {items.length > most && <button type="button" className="wk-link-btn rvl-tap" onClick={() => setMost((n) => n + SHOWN * 5)}>{t('review.more', { count: items.length - most })}</button>}
    </details>
  );
}

const nameOf = (item: Item): string => item.target.title || item.target.name || item.target.id;

function Row({ item, tools }: { readonly item: Item; readonly tools: Tools }) {
  const t = useT();
  const [form, setForm] = useState<'check' | 'message' | null>(null);
  const { hold, target } = item;
  const href = tools.hrefOf(target.id);
  const others = item.changed.filter((id) => id !== target.id).map((id) => tools.view.nameOf(id) ?? id);
  const holder = hold === null ? '' : hold.actor === 'ai' ? hold.client ?? t('review.assistant') : tools.nameOf(hold.roleId) ?? t('review.somebody');
  const last = (one: LastCheck | null, key: 'byPerson' | 'byAssistant') => one !== null && (
    <li>{t(`review.${key}`, { result: t(`review.result.${one.note.record.result ?? 'open'}`), name: tools.who(one.note.row), when: when(one.note.row.createdAt, t) })}{one.holds ? '' : ` ${t('review.before')}`}</li>
  );
  return (
    <li className="rvl-item" data-target={target.id}>
      <div className="rvl-head">
        {href === undefined ? <strong>{nameOf(item)}</strong> : <a className="rvl-name" href={href}>{nameOf(item)}</a>}
        {target.in !== undefined && <small>{target.in}</small>}
      </div>
      {(hold !== null || item.changed.length > 0 || item.byPerson !== null || item.byAssistant !== null) && (
        <ul className="rvl-facts">
          {hold !== null && hold.state !== 'free' && <li>{t(hold.mine && hold.state !== 'imported' ? `review.holdMine.${hold.state}` : `review.hold.${hold.state}`, { name: holder, until: hold.until === null ? '' : when(hold.until, t), when: when(hold.changedAt, t) })}</li>}
          {item.changed.includes(target.id) && <li>{t('review.changedItself')}</li>}
          {others.length > 0 && <li>{t('review.changedBelow', { list: others.join(', ') })}</li>}
          {last(item.byPerson, 'byPerson')}
          {last(item.byAssistant, 'byAssistant')}
        </ul>
      )}
      {tools.writes && form === null && (
        <div className="wk-actions">
          <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => setForm('check')}>{t('review.act.check')}</button>
          {(hold === null || hold.state === 'imported') && <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => void tools.hold([item], 'take', t('review.taken', { name: nameOf(item) }))}>{t('review.act.take')}</button>}
          {hold?.state === 'taken' && hold.mine && <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => void tools.hold([item], 'prolong', t('review.prolonged'))}>{t('review.act.prolong')}</button>}
          {hold?.state === 'waiting' && <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => void tools.hold([item], 'imported', t('review.markedImported', { count: 1 }))}>{t('review.act.imported')}</button>}
          {(hold?.state === 'taken' || hold?.state === 'waiting') && (
            <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => void (async () => {
              if (hold.mine || await ask({ title: t('review.free.ask', { name: nameOf(item) }), body: t('review.free.body', { holder }), confirm: t('review.act.free') })) await tools.hold([item], 'free', null);
            })()}>{hold.mine ? t('review.act.giveBack') : t('review.act.free')}</button>
          )}
          <button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => setForm('message')}>{t('review.act.message')}</button>
        </div>
      )}
      {form === 'check' && <CheckForm busy={tools.busy} onCancel={() => setForm(null)} onSend={async (result, text) => { if (await tools.check(item, result, text)) setForm(null); }} />}
      {form === 'message' && <WordsForm busy={tools.busy} label={t('review.messageAbout', { name: nameOf(item) })} onCancel={() => setForm(null)} onSend={async (text) => { if (await tools.message(text, { target: item })) setForm(null); }} />}
    </li>
  );
}

function CheckForm({ busy, onSend, onCancel }: { readonly busy: boolean; readonly onSend: (result: Result, text: string) => Promise<void>; readonly onCancel: () => void }) {
  const t = useT();
  const [result, setResult] = useState<Result | ''>('');
  const [text, setText] = useState('');
  return (
    <form className="rvl-form" onSubmit={(e) => { e.preventDefault(); if (result !== '') void onSend(result, text.trim()); }}>
      <label className="wk-field">
        <span>{t('review.resultLabel')}</span>
        <select value={result} disabled={busy} required onChange={(e) => setResult(e.target.value as Result)}>
          <option value="" disabled>{t('review.choose')}</option>
          {RESULTS.map((r) => <option key={r} value={r}>{t(`review.result.${r}`)}</option>)}
        </select>
      </label>
      <label className="wk-field">
        <span>{t('review.textLabel')}</span>
        <textarea rows={4} maxLength={MAX_TEXT} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="wk-actions">
        <button type="submit" className="wk-btn rvl-tap" disabled={busy || result === ''}>{t('common.save')}</button>
        <button type="button" className="wk-link-btn rvl-tap" disabled={busy} onClick={onCancel}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

function WordsForm({ busy, label, onSend, onCancel }: { readonly busy: boolean; readonly label: string; readonly onSend: (text: string) => Promise<void>; readonly onCancel?: () => void }) {
  const t = useT();
  const [text, setText] = useState('');
  return (
    <form className="rvl-form" onSubmit={(e) => { e.preventDefault(); const words = text.trim(); if (words !== '') void onSend(words).then(() => setText('')); }}>
      <label className="wk-field">
        <span>{label}</span>
        <textarea rows={3} maxLength={MAX_TEXT} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="wk-actions">
        <button type="submit" className="wk-btn rvl-tap" disabled={busy || text.trim() === ''}>{t('review.send')}</button>
        {onCancel !== undefined && <button type="button" className="wk-link-btn rvl-tap" disabled={busy} onClick={onCancel}>{t('common.cancel')}</button>}
      </div>
    </form>
  );
}

function Records({ log, tools }: { readonly log: OpenedLog; readonly tools: Tools }) {
  const t = useT();
  const [most, setMost] = useState(SHOWN);
  const [writing, setWriting] = useState(false);
  const byId = useMemo(() => new Map(log.notes.map((n) => [n.row.id, n])), [log.notes]);
  return (
    <section aria-labelledby="rvl-records" className="rvl-records">
      <h2 className="wk-h3" id="rvl-records">{t('review.records')}</h2>
      {log.notes.length === 0 && <p className="wk-empty">{t('review.noRecords')}</p>}
      <ul className="rvl-items">
        {log.notes.slice(0, most).map((n) => <Note key={n.row.id} note={n} to={n.record.to === undefined ? undefined : byId.get(n.record.to)} tools={tools} />)}
      </ul>
      {log.notes.length > most && <button type="button" className="wk-link-btn rvl-tap" onClick={() => setMost((n) => n + SHOWN * 5)}>{t('review.more', { count: log.notes.length - most })}</button>}
      {log.more && log.notes.length <= most && <p className="wk-note">{t('review.older')}</p>}
      {tools.writes && (writing
        ? <WordsForm busy={tools.busy} label={t('review.messageLabel')} onCancel={() => setWriting(false)} onSend={async (text) => { if (await tools.message(text, {})) setWriting(false); }} />
        : <div className="wk-actions"><button type="button" className="wk-link-btn rvl-tap" onClick={() => setWriting(true)}>{t('review.write')}</button></div>)}
    </section>
  );
}

function Note({ note, to, tools }: { readonly note: OpenNote; readonly to: OpenNote | undefined; readonly tools: Tools }) {
  const t = useT();
  const [answering, setAnswering] = useState(false);
  const { record, row } = note;
  const about = (record.targets ?? []).map((id, at) => ({ id, name: tools.view.nameOf(id) ?? record.names?.[at] ?? id, href: tools.view.byId.has(id.toLowerCase()) ? tools.hrefOf(id) : undefined }));
  const by = tools.who(row);
  return (
    <li className="rvl-item" data-note={row.id}>
      <div className="rvl-head">
        <span>
          <strong>{by}</strong>{row.actor === 'ai' && <> <span className="wk-tag">{record.by?.model ? t('review.assistantModel', { model: record.by.model }) : t('review.assistant')}</span></>}
          {record.kind === 'check' && record.result !== undefined && <> <span className="wk-tag">{t(`review.result.${record.result}`)}</span></>}
        </span>
        <small>{when(row.createdAt, t)}</small>
      </div>
      {about.length > 0 && <p className="rvl-about">{about.map((a, at) => <span key={a.id}>{at > 0 && ', '}{a.href === undefined ? a.name : <a href={a.href}>{a.name}</a>}</span>)}</p>}
      {to !== undefined && <blockquote className="rvl-to">{t('review.answers', { name: tools.who(to.row), text: (to.record.text ?? '').slice(0, 140) })}</blockquote>}
      {record.text !== undefined && record.text !== '' && <p className="rvl-text">{record.text}</p>}
      {tools.writes && (answering
        ? <WordsForm busy={tools.busy} label={t('review.answerLabel', { name: by })} onCancel={() => setAnswering(false)} onSend={async (text) => { if (await tools.message(text, { to: row.id })) setAnswering(false); }} />
        : <div className="wk-actions"><button type="button" className="wk-link-btn rvl-tap" disabled={tools.busy} onClick={() => setAnswering(true)}>{t('review.act.answer')}</button></div>)}
    </li>
  );
}
