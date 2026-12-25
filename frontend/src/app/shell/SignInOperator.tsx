/**
 * 0154 — SPRAWY → ANMELDUNG MIT EIGENEN SCHLÜSSELN: was der Betreiber davon sieht und tut (`Identity/SignInOperator.cs`).
 *
 * <code>
 *   der Schalter        was die Konfiguration des Dienstes sagt (off, eine Liste, alle) — hier nur zu lesen
 *   N von M             wie viele Konten eigene Schlüssel haben, und wie viele davon noch die alte Art dazu
 *   alte Art schließen  je Konto, mit Auswahl, Rückfrage und Knopf
 *   zweite Hüllen       wie viele Schlüssel schon die zweite Hülle haben; die RSA-Umschläge daneben leeren
 * </code>
 *
 * Nur für den Betreiber: sagt der Dienst nein (403, oder ein Dienst von vorher: 404), gibt es den Abschnitt nicht.
 */

import { useEffect, useState } from 'react';

import { appLang, localeOf, useT } from '../core/i18n';
import { call, WorkspaceError } from '../core/session';
import { ask, toast } from '../ui/dialogs';

interface Counts {
  readonly total: number;
  readonly held: number;
  readonly heldWithRsa: number;
  readonly rsaOnly: number;
}

interface Overview {
  readonly ready: boolean;
  readonly mode: 'off' | 'list' | 'everyone';
  readonly names: readonly string[];
  readonly accounts: number;
  readonly own?: number;
  readonly ownWithFirst?: number;
  readonly open?: readonly { readonly loginId: string; readonly ownSince: string | null }[];
  readonly grants?: Counts;
  readonly forms?: Counts;
}

const day = (iso: string) => new Date(iso).toLocaleDateString(localeOf(appLang()), { day: 'numeric', month: 'short', year: 'numeric' });

export function SignInOperatorSection() {
  const t = useT();
  const [view, setView] = useState<Overview | null | undefined>(undefined);
  const [round, setRound] = useState(0);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    call<Overview>('/workspace/sign-in').then(
      (found) => { if (alive) setView(found); },
      () => { if (alive) setView((was) => (was === undefined ? null : was)); });
    return () => { alive = false; };
  }, [round]);

  if (view == null) return null;

  const open = view.open ?? [];
  const pick = (loginId: string, on: boolean) => setChosen((was) => {
    const next = new Set(was);
    if (on) next.add(loginId); else next.delete(loginId);
    return next;
  });
  const allChosen = open.length > 0 && open.every((a) => chosen.has(a.loginId));

  const run = async (go: () => Promise<string>) => {
    setBusy(true);
    setFailed(null);
    try {
      toast(await go());
      setChosen(new Set());
      setRound((n) => n + 1);
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('shell.ownKeys.failed'));
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    const names = open.map((a) => a.loginId).filter((n) => chosen.has(n));
    if (names.length === 0) return;
    const yes = await ask({
      title: t('shell.ownKeys.closeAsk'), body: t('shell.ownKeys.closeHint'), list: names,
      confirm: t('shell.ownKeys.closeConfirm'), danger: true
    });
    if (!yes) return;
    await run(async () => {
      const { closed } = await call<{ closed: number }>('/workspace/sign-in/close', { method: 'POST', body: JSON.stringify({ loginIds: names }) });
      return t('shell.ownKeys.closed', { count: closed });
    });
  };

  const empty = async (what: 'grants' | 'forms') => {
    const yes = await ask({
      title: t('shell.ownKeys.emptyAsk'), body: t('shell.ownKeys.envHint'),
      confirm: t('shell.ownKeys.emptyConfirm'), danger: true
    });
    if (!yes) return;
    await run(async () => {
      const { emptied } = await call<{ emptied: number }>('/workspace/sign-in/empty', { method: 'POST', body: JSON.stringify({ what }) });
      return t('shell.ownKeys.emptied', { count: emptied });
    });
  };

  const mode = view.mode === 'list'
    ? t('shell.ownKeys.mode.list', { names: view.names.join(', ') })
    : view.mode === 'everyone' ? t('shell.ownKeys.mode.everyone') : t('shell.ownKeys.mode.off');

  return (
    <section aria-labelledby="sprawy-sign-in-h" data-sign-in-operator="">
      <h2 className="wk-h2" id="sprawy-sign-in-h">{t('shell.ownKeys.title')}</h2>
      <p>{t('shell.ownKeys.lede')}</p>
      <p>{mode}</p>

      {!view.ready ? <p className="wk-warn">{t('shell.ownKeys.notReady')}</p> : (
        <>
          <p data-sign-in-count="">
            {t('shell.ownKeys.count', { own: view.own ?? 0, count: view.accounts })}
            {(view.ownWithFirst ?? 0) > 0 && <> {t('shell.ownKeys.firstToo', { count: view.ownWithFirst ?? 0 })}</>}
          </p>

          <h3 className="wk-h3">{t('shell.ownKeys.closeTitle')}</h3>
          <p className="wk-warn">{t('shell.ownKeys.closeHint')}</p>
          {open.length === 0 ? <p className="wk-empty">{t('shell.ownKeys.closeNone')}</p> : (
            <>
              <label className="wk-check">
                <input type="checkbox" checked={allChosen} disabled={busy}
                  onChange={(e) => setChosen(e.target.checked ? new Set(open.map((a) => a.loginId)) : new Set())} />
                <span>{t('shell.ownKeys.selectAll')}</span>
              </label>
              <div className="wk-checks">
                {open.map((a) => (
                  <label className="wk-check" key={a.loginId}>
                    <input type="checkbox" checked={chosen.has(a.loginId)} disabled={busy} onChange={(e) => pick(a.loginId, e.target.checked)} />
                    <span>{a.loginId}{a.ownSince !== null && <span className="wk-card-muted"> · {t('shell.ownKeys.since', { date: day(a.ownSince) })}</span>}</span>
                  </label>
                ))}
              </div>
              <div className="wk-actions">
                <button type="button" className="wk-btn wk-btn-danger" disabled={busy || chosen.size === 0} onClick={() => void close()}>
                  {t('shell.ownKeys.closeGo', { count: chosen.size })}
                </button>
              </div>
            </>
          )}

          <h3 className="wk-h3">{t('shell.ownKeys.envTitle')}</h3>
          <p className="wk-warn">{t('shell.ownKeys.envHint')}</p>
          {view.grants !== undefined && (
            <div className="wk-actions">
              <p>{t('shell.ownKeys.grants', { held: view.grants.held, total: view.grants.total, both: view.grants.heldWithRsa })}</p>
              {view.grants.heldWithRsa > 0 && (
                <button type="button" className="wk-btn wk-btn-danger" disabled={busy} onClick={() => void empty('grants')}>
                  {t('shell.ownKeys.emptyGrants', { count: view.grants.heldWithRsa })}
                </button>
              )}
            </div>
          )}
          {view.forms !== undefined && (
            <div className="wk-actions">
              <p>{t('shell.ownKeys.forms', { held: view.forms.held, total: view.forms.total, both: view.forms.heldWithRsa })}</p>
              {view.forms.heldWithRsa > 0 && (
                <button type="button" className="wk-btn wk-btn-danger" disabled={busy} onClick={() => void empty('forms')}>
                  {t('shell.ownKeys.emptyForms', { count: view.forms.heldWithRsa })}
                </button>
              )}
            </div>
          )}
        </>
      )}

      {failed !== null && <p className="wk-error" role="alert">{failed}</p>}
    </section>
  );
}
