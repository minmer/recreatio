/**
 * SPRAWY → WEBSITES FOR PASSAGES (only the operator of the service, behind the switch "sources"): which websites there are, who may read from them, the
 * preview of a passage, the small check. A template is brought as JSON and changed as JSON; nothing is saved without a button, and the check changes
 * nothing but what it says about itself.
 */
import './fetch.css';
import { useEffect, useMemo, useRef, useState } from 'react';

import { appLang, localeOf, useT } from '../../core/i18n';
import { readJsonText } from '../../core/jsonText';
import { call, WorkspaceError } from '../../core/session';
import { useTrial } from '../../core/trials';
import { ask, toast } from '../../ui/dialogs';
import { readSourcesFile, runCheck, SOURCES_FORMAT, tryBooks, type CheckResult, type SourcesFile } from './check';
import { rowOf } from './shelf';
import { fetchPassage, type Fetched } from './passage';
import { askedPlace, planOf } from './plan';
import { deviceHere, forgetSources, loadSources, wireOf, type SourceRow, type Sources } from './sources';
import { USES_OF_SOURCE, type SourceUse } from './template';

const today = (): string => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const one = (key: string): string => `/workspace/fetch-sources/${encodeURIComponent(key)}`;
type Raw = Readonly<Record<string, unknown>>;
/** What the service adds when it answers does not belong to the template. */
const bare = ({ checked: _, ...raw }: Record<string, unknown>): Raw => raw;
/** `open`: the switch of the operator itself was pressed; the service opens a source for everybody in no other way. */
const put = (raw: Raw, version: number, position?: number, open = false): Promise<{ version: number }> => call(one(String(raw.key)), { method: 'PUT', body: JSON.stringify({ body: raw, version, position: position ?? null, ...(open ? { open } : {}) }) });
/** Does this template say "everybody" where nobody has pressed the switch for it? */
const opensItself = (raw: Raw, had: Raw | undefined): boolean => raw.use === 'allowed' && had?.use !== 'allowed';
/** What a file brings is for the operator alone until they switch it. */
const notOpen = (raw: Raw, had: Raw | undefined): Raw => {
  if (!opensItself(raw, had)) return raw;
  const { allowed: _, ...rest } = raw;
  return { ...rest, use: raw.read === undefined ? 'link' : 'me' };
};

export function SourcesAdmin() {
  const t = useT(), on = useTrial('sources');
  const [got, setGot] = useState<Sources | null>(null), [round, setRound] = useState(0);
  useEffect(() => {
    let alive = true;
    if (on) loadSources(true).then((s) => { if (alive) setGot(s); }, () => undefined);
    return () => { alive = false; };
  }, [on, round]);
  if (!on || got === null || (got.served && !got.me)) return null;
  const again = (): void => { forgetSources(); setRound((n) => n + 1); };
  const exported = (): string => JSON.stringify({ format: SOURCES_FORMAT, version: 1, sources: got.rows.map((r) => bare({ ...r.raw })) }, null, 2);
  return (
    <section aria-labelledby="fetch-admin" data-fetch-admin="">
      <h2 className="wk-h2" id="fetch-admin">{t('fetch.admin.title')}</h2>
      <p className="wk-note">{t('fetch.admin.says')}</p>
      {!got.served ? <p className="wk-warn">{t('fetch.admin.notServed')}</p> : <>
        {got.rows.length === 0 && <p className="wk-empty">{t('fetch.admin.none')}</p>}
        {got.rows.map((r) => <One key={`${String(r.raw.key)}|${r.version}`} row={r} onChanged={again} />)}
        <Bring rows={got.rows} onDone={again} />
        {got.rows.length > 0 && <details className="wk-fold fch-adm-out"><summary>{t('fetch.admin.out')}</summary><textarea readOnly rows={10} value={exported()} aria-label={t('fetch.admin.out')} onFocus={(e) => e.target.select()} /></details>}
      </>}
    </section>
  );
}
/** What is written there as JSON; `null`: it cannot be read. */
function fileOf(text: string): SourcesFile | null {
  const read = readJsonText(text);
  return read === null || !('value' in read) ? null : readSourcesFile(read.value);
}

/* -- Bringing templates -------------------------------------------------------------------------------------------------- */

function Bring({ rows, onDone }: { rows: readonly SourceRow[]; onDone: () => void }) {
  const t = useT(), [text, setText] = useState(''), [busy, setBusy] = useState(false), [failed, setFailed] = useState('');
  const file = useMemo((): SourcesFile | 'unreadable' | null => {
    return text.trim() === '' ? null : fileOf(text) ?? 'unreadable';
  }, [text]);
  const there = (raw: Raw): SourceRow | undefined => rows.find((r) => r.raw.key === raw.key), raws = file === null || file === 'unreadable' ? [] : file.raws.map((raw) => notOpen(raw, there(raw)?.raw)), same = (raw: Raw): boolean => { const had = there(raw); return had !== undefined && JSON.stringify(bare({ ...had.raw })) === JSON.stringify(raw); };
  const run = async (): Promise<void> => {
    if (file === null || file === 'unreadable') return;
    setBusy(true); setFailed('');
    try {
      let n = 0;
      for (const [i, raw] of raws.entries()) if (!same(raw)) { await put(raw, there(raw)?.version ?? 0, there(raw)?.position ?? rows.length + i + 1); n += 1; }
      toast(t('fetch.admin.brought', { count: n }));
      setText('');
      onDone();
    } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('fetch.admin.failed')); onDone(); } finally { setBusy(false); }
  };
  return (
    <details className="wk-fold" data-fetch-bring="">
      <summary>{t('fetch.admin.bring')}</summary>
      <label className="wk-field"><span>{t('fetch.admin.file')}</span><input type="file" accept=".json,application/json" onChange={(e) => { void e.target.files?.[0]?.text().then(setText); }} /></label>
      <label className="wk-field"><span>{t('fetch.admin.paste')}</span><textarea rows={6} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} /></label>
      {file === 'unreadable' && <p className="wk-warn">{t('fetch.admin.unreadable')}</p>}
      {file !== null && file !== 'unreadable' && <>
        <ul>
          {raws.map((raw, i) => <li key={i}><strong>{file.templates[i]!.name}</strong> — {file.templates[i]!.edition}: {t(same(raw) ? 'fetch.admin.same' : there(raw) === undefined ? 'fetch.admin.new' : 'fetch.admin.changed')} ({t(`fetch.admin.use.${String(raw.use)}`)})</li>)}
        </ul>
        {file.raws.some((raw) => opensItself(raw, there(raw)?.raw)) && <p className="wk-note" data-fetch-not-open="">{t('fetch.admin.notOpen')}</p>}
        {file.faults.map((f, i) => <p key={i} className="wk-warn" data-fetch-fault={f.at}>{f.key}{f.at === '' ? '' : ` · ${f.at}`}: {t(`fetch.admin.fault.${f.why}`)}</p>)}
        <button type="button" className="wk-btn" disabled={busy || raws.every(same)} onClick={() => { void run(); }}>{t('fetch.admin.save')}</button>
      </>}
      {failed !== '' && <p className="wk-warn">{failed}</p>}
    </details>
  );
}

/** An address with its letters written out, where they can be. */
const plainly = (url: string): string => { try { return decodeURI(url); } catch { return url; } };

/* -- One of them ------------------------------------------------------------------------------------------------------------- */

function One({ row, onChanged }: { row: SourceRow; onChanged: () => void }) {
  const t = useT(), key = String(row.raw.key), template = row.template;
  const [busy, setBusy] = useState(false), [failed, setFailed] = useState(''), [by, setBy] = useState(''), [wants, setWants] = useState<SourceUse | null>(null), [text, setText] = useState<string | null>(null);
  const run = async (what: () => Promise<unknown>): Promise<void> => {
    setBusy(true); setFailed('');
    try { await what(); onChanged(); } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('fetch.admin.failed')); } finally { setBusy(false); }
  };
  const change = (use: SourceUse): void => {
    if (use === 'allowed') { setWants(use); return; }
    setWants(null);
    void run(() => put({ ...bare({ ...row.raw }), use, allowed: undefined }, row.version));
  };
  const checked = template?.checked;
  return (
    <div className="fch-adm-row" data-fetch-row={key}>
      <h3>{template?.name ?? key} — {template?.edition ?? t('fetch.admin.newer')}</h3>
      {template !== null && <>
        <fieldset className="fch-adm-uses" disabled={busy}>
          <legend>{t('fetch.admin.who')}</legend>
          {USES_OF_SOURCE.filter((u) => u === 'link' || template.read !== undefined).map((u) => <label key={u}><input type="radio" name={`use-${key}`} checked={(wants ?? template.use) === u} onChange={() => change(u)} />{t(`fetch.admin.use.${u}`)}</label>)}
        </fieldset>
        {wants === 'allowed' && (
          <form className="fch-acts" onSubmit={(e) => { e.preventDefault(); if (by.trim() !== '') void run(() => put({ ...bare({ ...row.raw }), use: 'allowed', allowed: { by: by.trim(), on: today() } }, row.version, undefined, true)); }}>
            <label className="wk-field"><span>{t('fetch.admin.by')}</span><input value={by} required maxLength={200} onChange={(e) => setBy(e.target.value)} /></label>
            <button className="wk-btn" disabled={busy || by.trim() === ''}>{t('fetch.admin.allow')}</button>
          </form>
        )}
        {template.allowed !== undefined && wants === null && <p className="fch-quiet">{t('fetch.admin.allowed', { by: template.allowed.by, on: template.allowed.on })}</p>}
        {template.read !== undefined && <p className={checked?.ok === false ? 'wk-warn' : 'fch-quiet'} data-fetch-checked={String(checked?.ok ?? 'never')}>{checked === undefined ? t(template.use === 'allowed' ? 'fetch.admin.neverAllowed' : 'fetch.admin.never') : t(checked.ok ? 'fetch.admin.right' : 'fetch.admin.wrong', { on: new Date(checked.at).toLocaleDateString(localeOf(appLang())) })}</p>}
        {template.of === 'bible' && <Preview row={row} />}
        {template.read !== undefined && <Check row={row} onChanged={onChanged} />}
      </>}
      <details className="wk-fold" onToggle={(e) => { if (e.currentTarget.open && text === null) setText(JSON.stringify(bare({ ...row.raw }), null, 2)); }}>
        <summary>{t('fetch.admin.edit')}</summary>
        {text !== null && <EditJson text={text} own={key} had={row.raw} busy={busy} onText={setText} onSave={(raw) => { void run(() => put(raw, row.version)); }} />}
        <button type="button" className="wk-btn wk-btn-quiet" disabled={busy} onClick={() => { void ask({ title: t('fetch.admin.removeAsk', { name: key }), confirm: t('fetch.admin.remove'), danger: true }).then((yes) => { if (yes) void run(() => call(`${one(key)}?version=${row.version}`, { method: 'DELETE' })); }); }}>{t('fetch.admin.remove')}</button>
      </details>
      {failed !== '' && <p className="wk-warn" role="alert">{failed}</p>}
    </div>
  );
}

function EditJson({ text, own, had, busy, onText, onSave }: { text: string; own: string; had: Raw; busy: boolean; onText: (x: string) => void; onSave: (raw: Raw) => void }) {
  const t = useT();
  const file = useMemo(() => fileOf(text), [text]);
  const itself = file?.raws.some((one) => opensItself(one, had)) === true;
  const raw = !itself && file?.faults.length === 0 && file.raws.length === 1 && file.raws[0]!.key === own ? file.raws[0]! : null;
  return (
    <>
      <textarea value={text} onChange={(e) => onText(e.target.value)} spellCheck={false} aria-label={t('fetch.admin.edit')} />
      {file === null ? <p className="wk-warn">{t('fetch.admin.unreadable')}</p> : file.faults.map((f, i) => <p key={i} className="wk-warn">{f.at}: {t(`fetch.admin.fault.${f.why}`)}</p>)}
      {itself && <p className="wk-warn" data-fetch-not-open="">{t('fetch.admin.onlySwitch')}</p>}
      <p><button type="button" className="wk-btn" disabled={busy || raw === null} onClick={() => raw !== null && onSave(raw)}>{t('common.save')}</button></p>
    </>
  );
}

/** What somebody would get: the address, and the passage where this device can read it. */
function Preview({ row }: { row: SourceRow }) {
  const t = useT(), template = row.template!, [place, setPlace] = useState('Ps 23'), [state, setState] = useState<'closed' | 'coming' | Fetched>('closed'), run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const plan = useMemo(() => planOf(template, askedPlace(place)), [template, place]), made = useMemo(() => rowOf({ ...template, use: template.read === undefined ? 'link' : 'me', checked: undefined }, plan, { me: true, device: deviceHere, use: 'read' }, place), [template, plan, place]);
  const show = async (): Promise<void> => { const mine = new AbortController(); run.current?.abort(); run.current = mine; setState('coming'); const got = await fetchPassage(template, plan, await wireOf(template), mine.signal).catch((): Fetched => ({ ok: false, why: 'net' })); if (run.current === mine) setState(got); };
  return (
    <div className="fch-acts">
      <label className="wk-field"><span>{t('fetch.admin.preview')}</span><input value={place} onChange={(e) => { run.current?.abort(); run.current = null; setPlace(e.target.value); setState('closed'); }} /></label>
      {plan.links.map((l, i) => <a key={i} className="wk-link" href={l.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{plainly(l.url)}</a>)}
      {made?.fetch === true && <button type="button" className="wk-btn wk-btn-quiet" disabled={state === 'coming'} onClick={() => { void show(); }}>{t('fetch.show')}</button>}
      {made?.why !== undefined && made.why !== 'never' && made.why !== 'off' && <span className="fch-quiet">{t(`fetch.only.${made.why}`)}</span>}
      {typeof state !== 'string' && (state.ok ? <div className="fch-text" lang={template.lang}>{state.pieces.flatMap((p, k) => p.verses.map((v) => <p key={`${k}-${v.n}`} className="fch-verse"><span>{v.n}</span><span>{v.lines.join(' ')}</span></p>))}</div> : <p className="wk-warn">{t(`fetch.admin.why.${state.why}`)}</p>)}
    </div>
  );
}

function Check({ row, onChanged }: { row: SourceRow; onChanged: () => void }) {
  const t = useT(), template = row.template!, [step, setStep] = useState(''), [result, setResult] = useState<CheckResult | null>(null), [books, setBooks] = useState<Awaited<ReturnType<typeof tryBooks>> | null>(null), [failed, setFailed] = useState(''), run = useRef<AbortController | null>(null);
  useEffect(() => () => run.current?.abort(), []);
  const canAsk = template.read?.way === 'browser' || deviceHere === 'app';
  const save = async (r: CheckResult, expects: boolean): Promise<void> => {
    setFailed('');
    try {
      await call(`${one(template.key)}/check`, { method: 'POST', body: JSON.stringify({ ok: expects ? r.rows.every((x) => x.state !== 'missing') : r.ok, version: row.version, rows: r.rows.map(({ place, state, why }) => ({ place, state, why })), expects: expects ? r.rows.flatMap((x) => (x.found === undefined ? [] : [{ place: x.place, ...x.found }])) : null }) });
      onChanged();
    } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('fetch.admin.failed')); }
  };
  const go = async (what: 'check' | 'books'): Promise<void> => {
    const mine = new AbortController();
    run.current?.abort(); run.current = mine;
    setResult(null); setBooks(null); setFailed('');
    const tell = (done: number, all: number): void => setStep(t('fetch.admin.step', { done, all }));
    tell(0, what === 'books' ? template.unsure.length : 1);
    const wire = await wireOf(template);
    if (what === 'books') { const got = await tryBooks(template, wire, tell, mine.signal); if (!mine.signal.aborted) setBooks(got); }
    else { const got = await runCheck(template, wire, undefined, tell, mine.signal); if (!mine.signal.aborted) setResult(got); }
    setStep('');
  };
  const rows = result?.rows ?? row.says, fresh = result?.rows.some((r) => r.state === 'new' || r.state === 'changed') === true;
  return (
    <div className="fch-acts" data-fetch-check="">
      {canAsk ? <button type="button" className="wk-btn" disabled={step !== ''} onClick={() => { void go('check'); }}>{t('fetch.admin.check')}</button> : <span className="fch-quiet">{t('fetch.admin.onlyApp')}</span>}
      {canAsk && template.unsure.length > 0 && <button type="button" className="wk-btn wk-btn-quiet" disabled={step !== ''} onClick={() => { void go('books'); }}>{t('fetch.admin.books', { count: template.unsure.length })}</button>}
      {step !== '' && <span role="status">{step}</span>}
      {rows.length > 0 && <ul>{rows.map((r, i) => <li key={i} data-fetch-said={r.state}>{r.place}: {t(`fetch.admin.state.${r.state}`)}{r.why === undefined || r.state === 'link' ? '' : ` (${t(`fetch.admin.why.${r.why}`)})`}</li>)}</ul>}
      {result !== null && (!result.reached ? <p className="wk-warn">{t('fetch.admin.notReached')}</p> : <>
        <p>{t(result.ok ? 'fetch.admin.okSays' : 'fetch.admin.badSays')}</p>
        <button type="button" className="wk-btn" onClick={() => { void save(result, false); }} data-fetch-write="">{t(result.ok ? 'fetch.admin.writeRight' : 'fetch.admin.writeWrong')}</button>
        {fresh && <button type="button" className="wk-btn wk-btn-quiet" onClick={() => { void save(result, true); }} data-fetch-expect="">{t('fetch.admin.expect')}</button>}
      </>)}
      {books !== null && <>
        <p>{t('fetch.admin.booksFound', { found: books.found.length, not: books.not.length })} {books.not.map((b) => b.book).join(', ')}</p>
        {books.found.length > 0 && <button type="button" className="wk-btn" onClick={() => { void put({ ...bare({ ...row.raw }), unsure: template.unsure.filter((b) => !books.found.includes(b)) }, row.version).then(onChanged, () => setFailed(t('fetch.admin.failed'))); }}>{t('fetch.admin.booksTake')}</button>}
      </>}
      {failed !== '' && <p className="wk-warn" role="alert">{failed}</p>}
    </div>
  );
}
