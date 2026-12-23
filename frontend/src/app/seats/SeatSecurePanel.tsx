/**
 * 2026-12-23 — PHASE 0, P0.3: DIE SCHLÜSSEL DER PERSÖNLICHEN LINKS — für den, der den Bereich führt (Ustawienia).
 *
 * <code>
 *   Annahme      fehlt sie: anlegen (ohne sie liegen neue Plätze aus Links noch unter dem Bereich)
 *                hält dieser Bund sie: einer führenden Rolle einen zweiten Umschlag geben (`shareIntake`, B5)
 *   Plätze       „18 von 23 gesichert" + Weiter (`seatSecure.secureSeats`); Ungleiches/Unöffenbares als Liste
 *   Links        die seit 30 Tagen nicht erneuert sind (der Browser des Menschen erneuert beim nächsten Besuch)
 * </code>
 *
 * Ein Dienst von vorher schickt `admin` in der Liste der Plätze nicht — dann zeigt sich hier nichts.
 */

import { useEffect, useState } from 'react';

import { type AreaRow, loadMembers } from '../areas/area';
import { fromBase64Url } from '../core/crypto';
import { fmtDate, useT } from '../core/i18n';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import {
  createIntake, type IntakeHolder, loadIntake, loadIntakeHolders, loadMoveState, type MoveState,
  openIntakePrivate, shareIntake
} from '../forms/intake';
import { Loading } from '../ui/Loading';
import { loadSeats, type SeatRow } from './seat';
import {
  knownProblems, secureCount, secureDeps, secureSeats, type SecureNote, type SecureOutcome, type SecureProblem
} from './seatSecure';

interface Leading {
  readonly roleId: string;
  readonly name: string | null;
}

interface View {
  readonly seats: readonly SeatRow[];
  readonly seatState: MoveState;
  /** `null`: keine Annahme. */
  readonly intake: {
    readonly publicKey: Uint8Array;
    readonly sealedForRoleId: string;
    readonly holders: readonly IntakeHolder[];
    readonly opened: Uint8Array | null;
    readonly state: MoveState;
  } | null;
  /** Rollen, die den Bereich führen und die dieser Bund führt — für die Annahme. */
  readonly leading: readonly Leading[];
  readonly names: ReadonlyMap<string, string | null>;
}

const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

const NOTE_KEY: Record<SecureNote, string> = {
  area: 'seats.secure.note.area',
  intake: 'seats.secure.note.intake',
  differ: 'seats.secure.note.differ',
  write: 'seats.secure.note.write'
};

export function SeatSecurePanel({ area, ring }: { area: AreaRow; ring: Ring }) {
  const t = useT();
  const areaId = area.areaId;
  const [view, setView] = useState<View | null | undefined>(undefined);
  const [tick, setTick] = useState(0);
  const [busy, setBusy] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [said, setSaid] = useState<string | null>(null);
  const [progress, setProgress] = useState<{ done: number; count: number } | null>(null);
  const [outcome, setOutcome] = useState<SecureOutcome | null>(null);
  const [createAs, setCreateAs] = useState<string>('');

  useEffect(() => {
    let gone = false;
    void (async () => {
      const list = await loadSeats(areaId).catch(() => null);
      if (gone) return;
      /* Ein Dienst von vorher (kein `admin`) oder kein admin: hier nichts. */
      if (list === null || list.admin !== true) { setView(null); return; }

      const own = await loadIntake(areaId).catch(() => null);
      const holders = own === null ? [] : await loadIntakeHolders(areaId);
      const opened = own === null ? null : await openIntakePrivate(areaId, ring).catch(() => null);
      const [seatState, intakeState, members] = await Promise.all([
        loadMoveState(areaId, 'seat'),
        own === null ? Promise.resolve<MoveState>({ equal: [], unequal: [] }) : loadMoveState(areaId, 'intake'),
        loadMembers(areaId).then((r) => r.members, () => [])
      ]);

      const leadingIds = members
        .filter((m) => m.kind !== 'account' && m.capabilities.includes('admin') && ring.has(m.roleId) && ring.maySign(m.roleId))
        .map((m) => m.roleId);
      const names = new Map<string, string | null>();
      for (const id of [...leadingIds, ...holders.map((h) => h.roleId), ...(own === null ? [] : [own.sealedForRoleId])]) {
        if (!names.has(id)) names.set(id, await ring.name(id));
      }
      if (gone) return;

      setView({
        seats: list.seats,
        seatState,
        intake: own === null ? null : {
          publicKey: fromBase64Url(own.publicKey), sealedForRoleId: own.sealedForRoleId, holders, opened, state: intakeState
        },
        leading: leadingIds.map((roleId) => ({ roleId, name: names.get(roleId) ?? null })),
        names
      });
    })();
    return () => { gone = true; };
  }, [areaId, ring, tick]);

  if (view === undefined) return <Loading lines={2} />;
  if (view === null) return null;

  const roleName = (id: string) => view.names.get(id) ?? t('seats.secure.unnamedRole');
  const fail = (e: unknown) => setFailed(e instanceof WorkspaceError ? e.message : t('seats.secure.failed'));

  const act = async (what: string, todo: () => Promise<void>) => {
    setBusy(what); setFailed(null); setSaid(null);
    try { await todo(); } catch (e) { fail(e); } finally { setBusy(null); setTick((n) => n + 1); }
  };

  /* -- Die Annahme ------------------------------------------------------------------------------------------- */

  const intake = view.intake;
  const creatable = view.leading;
  const chosen = creatable.find((one) => one.roleId === createAs)?.roleId ?? creatable[0]?.roleId ?? null;
  const shareTo = intake === null ? [] : view.leading.filter((one) =>
    !same(one.roleId, intake.sealedForRoleId) && !intake.holders.some((h) => same(h.roleId, one.roleId)));
  const intakeUnequal = intake?.state.unequal.find((one) => same(one.refId, areaId)) ?? null;
  const intakeEqual = intake?.state.equal.some((id) => same(id, areaId)) ?? false;

  /* -- Die Plätze -------------------------------------------------------------------------------------------- */

  const count = secureCount(view.seats, view.seatState);
  const problems: readonly SecureProblem[] = outcome?.problems ?? knownProblems(view.seats, view.seatState);
  const byId = new Map(view.seats.map((row) => [row.seatId.toLowerCase(), row] as const));
  const personOf = (seatId: string) => byId.get(seatId.toLowerCase())?.recipientName ?? t('seats.secure.unnamed');
  const stale = view.seats.filter((row) => row.linkStale === true);

  const run = () => act('run', async () => {
    if (intake === null || intake.opened === null) throw new WorkspaceError(t('seats.secure.intakeClosed'));
    setOutcome(null);
    setProgress({ done: 0, count: 0 });
    try {
      const done = await secureSeats(secureDeps(ring, areaId, intake.publicKey, intake.opened),
        (d, c) => setProgress({ done: d, count: c }));
      setOutcome(done);
      setSaid(t('seats.secure.done', { filled: done.filled, compared: done.compared }));
    } finally {
      setProgress(null);
    }
  });

  return (
    <section aria-labelledby="seat-secure-h" data-seat-secure={areaId}>
      <h2 className="wk-h2" id="seat-secure-h">{t('seats.secure.title')}</h2>
      <p className="wk-hint">{t('seats.secure.lead')}</p>

      {intake === null && (
        <div className="wk-note" data-seat-secure-no-intake="">
          <p>{t('seats.secure.noIntake')}</p>
          {creatable.length === 0
            ? <p className="wk-hint">{t('seats.secure.noLeadingRole')}</p>
            : (
              <div className="wk-actions">
                {creatable.length > 1 && (
                  <label className="wk-field">
                    <span>{t('seats.secure.createAs')}</span>
                    <select value={chosen ?? ''} onChange={(e) => setCreateAs(e.target.value)} disabled={busy !== null}>
                      {creatable.map((one) => <option key={one.roleId} value={one.roleId}>{roleName(one.roleId)}</option>)}
                    </select>
                  </label>
                )}
                <button type="button" className="wk-btn" disabled={busy !== null || chosen === null}
                  onClick={() => chosen !== null && void act('create', () => createIntake(ring, areaId, chosen))}>
                  {busy === 'create' ? t('seats.secure.creating') : t('seats.secure.createIntake')}
                </button>
              </div>
            )}
        </div>
      )}

      {intake !== null && (
        <>
          {intake.opened === null
            ? <p className="wk-note" data-seat-secure-intake-closed="">{t('seats.secure.intakeClosed')}</p>
            : (
              <p className="wk-hint">
                {t('seats.secure.intakeHeld', {
                  roles: [intake.sealedForRoleId, ...intake.holders.map((h) => h.roleId)].map(roleName).join(', ')
                })}
              </p>
            )}
          {intakeUnequal !== null && !intakeEqual && (
            <p className="wk-error">{t('seats.secure.intakeUnequal')}</p>
          )}
          {intake.opened !== null && shareTo.length > 0 && (
            <div className="wk-actions">
              {shareTo.map((one) => (
                <button key={one.roleId} type="button" className="wk-btn wk-btn-line" disabled={busy !== null}
                  data-seat-secure-share={one.roleId}
                  onClick={() => void act(`share:${one.roleId}`, async () => {
                    const { equal } = await shareIntake(ring, areaId, one.roleId);
                    if (!equal) throw new WorkspaceError(t('seats.secure.sharedUnequal'));
                    setSaid(t('seats.secure.shared'));
                  })}>
                  {busy === `share:${one.roleId}` ? t('seats.secure.sharing') : t('seats.secure.share', { role: roleName(one.roleId) })}
                </button>
              ))}
            </div>
          )}
        </>
      )}

      {count.total === 0
        ? <p className="wk-hint">{t('seats.secure.nothingToSecure')}</p>
        : (
          <div className="wk-actions" data-seat-secure-count={`${count.secured}/${count.total}`}>
            <p>{count.secured >= count.total
              ? t('seats.secure.allSecured')
              : t('seats.secure.secured', { secured: count.secured, count: count.total })}</p>
            {count.secured < count.total && intake !== null && intake.opened !== null && (
              <button type="button" className="wk-btn" disabled={busy !== null} onClick={() => void run()} data-seat-secure-run="">
                {busy === 'run'
                  ? t('seats.secure.running', { done: progress?.done ?? 0, count: progress?.count ?? 0 })
                  : count.secured === 0 ? t('seats.secure.start') : t('seats.secure.continue')}
              </button>
            )}
          </div>
        )}

      {failed !== null && <p className="wk-error">{failed}</p>}
      {said !== null && <p className="wk-hint">{said}</p>}

      {problems.length > 0 && (
        <div className="wk-note" data-seat-secure-problems={problems.length}>
          <h3 className="wk-h3">{t('seats.secure.problemsTitle')}</h3>
          <p className="wk-hint">{t('seats.secure.problemsHint')}</p>
          <ul className="wk-list">
            {problems.map((one) => (
              <li key={one.seatId} data-seat-secure-problem={one.seatId}>
                {personOf(one.seatId)} — {t(NOTE_KEY[one.note])}
              </li>
            ))}
          </ul>
        </div>
      )}

      {stale.length > 0 && (
        <div className="wk-note" data-seat-secure-stale={stale.length}>
          <h3 className="wk-h3">{t('seats.secure.staleTitle')}</h3>
          <p className="wk-hint">{t('seats.secure.staleHint')}</p>
          <ul className="wk-list">
            {stale.map((row) => (
              <li key={row.seatId} data-seat-secure-stale-seat={row.seatId}>
                {row.recipientName ?? t('seats.secure.unnamed')} — {t('seats.secure.staleSince', {
                  date: fmtDate(new Date(row.linkRenewedAt ?? row.createdAt), { dateStyle: 'medium' })
                })}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
