/** Small things that every page of getting back in needs. */
import { useState, type ReactNode } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { PasswordInput } from '../ui/PasswordInput';
import type { RecordLine } from './record';

export const dayOf = (at: string | number): string => fmtDate(new Date(at), { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
/** Twelve digits are read aloud in threes. */
export const inThrees = (digits: string): string => digits.replace(/(\d{3})(?=\d)/g, '$1 ');

/** One thing at a time; what went wrong stands in words. */
export function useDoing() {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const run = async (what: () => Promise<unknown>): Promise<boolean> => {
    setBusy(true); setFailed(null);
    try { await what(); return true; } catch (e) { setFailed(e instanceof WorkspaceError ? e.message : t('recovery.err.failed')); return false; } finally { setBusy(false); }
  };
  return { busy, failed, run };
}

export function Password({ label, value, onChange, fresh = false }: { readonly label: string; readonly value: string; readonly onChange: (v: string) => void; readonly fresh?: boolean }) {
  return <label className="wk-field"><span>{label}</span><PasswordInput value={value} autoComplete={fresh ? 'new-password' : 'current-password'} onChange={onChange} /></label>;
}

export function NewPasswordFields({ value, again, onValue, onAgain }: { readonly value: string; readonly again: string; readonly onValue: (v: string) => void; readonly onAgain: (v: string) => void }) {
  const t = useT();
  const short = value !== '' && value.length < 8, other = again !== '' && again !== value;
  return <>
    <Password fresh label={t('recovery.password.new')} value={value} onChange={onValue} />
    <Password fresh label={t('recovery.password.again')} value={again} onChange={onAgain} />
    {(short || other) && <p className="wk-hint" role="status">{t(short ? 'recovery.password.short' : 'recovery.password.differ')}</p>}
  </>;
}
export const goodPassword = (value: string, again: string): boolean => value.length >= 8 && value === again;

export function Record({ lines, whole, nameOf }: { readonly lines: readonly RecordLine[]; readonly whole: boolean; readonly nameOf: (helperId: string) => string }) {
  const t = useT();
  if (lines.length === 0) return null;
  return (
    <details className="wk-fold" data-recovery-record={lines.length}>
      <summary>{t('recovery.record.title')}</summary>
      {!whole && <p className="wk-error" role="alert">{t('recovery.record.broken')}</p>}
      <ol className="wk-security-how">
        {[...lines].reverse().map((one) => <li key={one.sequence}>{dayOf(one.atMs)}: {t(`recovery.record.${one.kind}`, { name: one.byHelperId === null ? '' : nameOf(one.byHelperId) })}</li>)}
      </ol>
      <p className="wk-hint">{t('recovery.record.stays')}</p>
    </details>
  );
}

export const Failed = ({ text }: { readonly text: string | null }): ReactNode => text === null ? null : <p className="wk-error" role="alert">{text}</p>;
