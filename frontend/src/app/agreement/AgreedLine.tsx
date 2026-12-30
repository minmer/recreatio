/** In the account: the version of the terms it agreed to last, and when. Nothing while it has agreed to none, or the service does not know. */
import { useEffect, useState } from 'react';
import { fmtDate, useT } from '../core/i18n';
import './legal.css';
import { call } from '../core/session';
import type { Standing } from './gate';
import { dayDate, versionOf } from './terms';

export function AgreedLine() {
  const t = useT();
  const [last, setLast] = useState<{ readonly version: number; readonly at: string } | null>(null);
  useEffect(() => {
    let alive = true;
    call<Standing>('/agreement').then((s) => { if (alive) setLast(s.agreed?.[(s.agreed?.length ?? 0) - 1] ?? null); }, () => undefined);
    return () => { alive = false; };
  }, []);
  const version = last === null ? null : versionOf(last.version);
  if (last === null || version === null) return null;
  const day = (at: Date) => fmtDate(at, { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  return <p className="wk-legal-said" data-agreed={last.version}>{t('legal.account.agreed', { from: day(dayDate(version.from)), date: day(new Date(last.at)) })}</p>;
}
