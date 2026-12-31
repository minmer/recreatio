/**
 * LINKI DOSTĘPU (0065) — anlegen, wieder zeigen, zurückziehen.
 *
 * Angelegt wird im einen Dialog für Links (`Share.tsx`); hier steht die Liste.
 *
 * <b>0091: ein Link gibt eine ROLLE.</b> Ändert sich die Rolle, ändert sich
 * jeder Link mit. Alte Links (direkt zu Bereichen) stehen weiter in der Liste
 * und gelten.
 *
 * <b>Mit Ziel (0073).</b> Ein Link kann eine Adresse öffnen — die Seite der
 * Gruppe, ihren Kalender —, und dort gilt der Zugang sofort, auch ohne Konto:
 * der Browser behält den Link wie die persönlichen Links der Formulare, und
 * mehrere Links addieren sich. Das Ziel lässt sich später ändern; der Link
 * bleibt derselbe.
 *
 * <b>Zurückziehen hat zwei Stärken.</b> Nur den Link (wer drin ist, bleibt),
 * oder den Link UND alle, die über ihn hereinkamen. Das zweite beendet ihren
 * Zugang beim Dienst: er gibt ihnen nichts mehr heraus. Den Schlüssel, den sie
 * schon geöffnet haben, nimmt es ihnen nicht.
 */

import { forgetOnLeaving } from '../core/leaving';
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  accessWords, aimOf, heldLinkKeys, linkState, linkStateWord, linkUrl, linkUrlOf, loadLinks, makeLinkAsk, revokeLink, setLinkAim,
  type HeldInfo, type LinkRow
} from './linkAccess';
import { forgetLink } from './linkKeep';
import { reachWords } from '../roles/commonRole';
import { AimField, aimWords, useAimChoices } from './AimField';
import { LinkShare } from './LinkShare';
import { ShareButton } from './Share';
import { rowNoEnd, rowWhom } from './shareRules';
import { markLinksSeen } from '../notify/notify';
import type { AreaRow } from '../areas/area';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import { describeLink, useHeldLinksStamp } from './HeldLinkBar';
import { Loading } from '../ui/Loading';
import { rich, useT } from '../core/i18n';

/**
 * Was in diesem Tab eben angelegt wurde — das Geheimnis, sofort wieder zu
 * zeigen (auch mit geändertem Ziel), bevor der Schlüsselbund die neue
 * Linkrolle kennt (er wird nach dem Anlegen neu gebaut).
 */
const madeHere = new Map<string, string>();

export function AccessLinks({ ring, areas, focusAreaId, busy, onAct }: {
  ring: Ring | null;
  areas: readonly AreaRow[];
  /** Im Bereich geöffnet: nur seine Links, und er ist vorgewählt. */
  focusAreaId?: string;
  busy: boolean;
  onAct: (what: string, todo: () => Promise<unknown>) => Promise<void>;
}) {
  const t = useT();
  const [links, setLinks] = useState<readonly LinkRow[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState<{ id: string; url: string | null } | null>(null);

  const look = useCallback(async () => {
    try {
      setLinks((await loadLinks()).invites);
      setFailed(null);
      /* 0090 — wer über Links hereinkam, steht hier: für das Konto gesehen. */
      markLinksSeen();
    } catch (e) {
      setFailed(e instanceof WorkspaceError ? e.message : t('links.list.loadFailed'));
    }
  }, [t]);

  useEffect(() => { void look(); }, [look]);

  const urlOf = async (row: LinkRow): Promise<string | null> => {
    const token = madeHere.get(row.invitationId);
    if (token !== undefined) return linkUrl(token, row.aim);
    return ring === null ? null : linkUrlOf(ring, row);
  };

  /* Ein anderer Bereich: was hier eben angelegt oder gezeigt wurde, gehört nicht dorthin. */
  useEffect(() => { setShown(null); }, [focusAreaId]);

  /* Ein gezeigter Link folgt seinem Ziel, wenn es sich ändert (dasselbe Geheimnis, eine andere Adresse). */
  const shownId = shown?.id ?? null;
  useEffect(() => {
    if (shownId === null || links === null) return undefined;
    const row = links.find((l) => l.invitationId === shownId);
    if (row === undefined) return undefined;
    let alive = true;
    void urlOf(row).then((url) => { if (alive) setShown((was) => (was?.id === shownId && was.url !== url ? { id: shownId, url } : was)); });
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [links, shownId]);

  const mine = useMemo(() => (links ?? []).filter((l) =>
    focusAreaId === undefined || l.areas.some((a) => a.areaId === focusAreaId)), [links, focusAreaId]);

  const focus = areas.find((a) => a.areaId === focusAreaId);
  const open = mine.filter((l) => linkState(l) === 'active');
  const closed = mine.filter((l) => linkState(l) !== 'active');

  return (
    <div className="wk-links">
      {failed !== null && <p className="wk-error">{failed}</p>}

      <div className="wk-actions">
        <ShareButton label={t('links.make.titleNew')} className="wk-btn" disabled={busy}
          target={{ title: focus?.name ?? '', aim: null, areaIds: focus === undefined ? [] : [focus.areaId] }}
          onMade={(made) => { if (made.token !== undefined) madeHere.set(made.invitationId, made.token); }}
          onClosed={(made) => { if (made) void onAct(t('links.busy.create'), look); }} />
      </div>

      <h3 className="wk-h2">{t('links.list.active')}</h3>
      {links === null ? (failed === null ? <Loading /> : null)
        : open.length === 0 ? <p className="wk-empty">{t('links.list.noActive')}</p>
        : (
          <ul className="wk-link-list">
            {open.map((row) => (
              <LinkItem key={row.invitationId} row={row} ring={ring} busy={busy}
                shown={shown?.id === row.invitationId ? shown.url : undefined}
                onShow={async () => setShown({ id: row.invitationId, url: await urlOf(row) })}
                onHide={() => setShown(null)}
                onAim={(aim) => onAct(t('links.busy.aim'), async () => {
                  await setLinkAim(row.invitationId, aim);
                  await look();
                })}
                onAsk={() => onAct(t('links.busy.aim'), async () => { await makeLinkAsk(row.invitationId); await look(); })}
                onRevoke={(drop) => onAct(drop ? t('links.busy.revokeAll') : t('links.busy.revoke'), async () => {
                  await revokeLink(row.invitationId, drop, ring, row.roleId);
                  await look();
                })} />
            ))}
          </ul>
        )}

      {closed.length > 0 && (
        <details className="wk-links-old">
          <summary>{t('links.list.inactive', { count: closed.length })}</summary>
          <ul className="wk-link-list">
            {closed.map((row) => (
              <LinkItem key={row.invitationId} row={row} ring={ring} busy={busy}
                onRevoke={(drop) => onAct(t('links.busy.takeAccess'), async () => { await revokeLink(row.invitationId, drop, ring, row.roleId); await look(); })} />
            ))}
          </ul>
        </details>
      )}

      <HeldHere ring={ring} />
    </div>
  );
}

/** 0091 — die Namen der Rollen, die ein Link gibt (offen, wo mein Bund sie kennt). */
function useRoleNames(ring: Ring | null, ids: readonly string[]): readonly string[] {
  const t = useT();
  const [names, setNames] = useState<readonly string[]>([]);
  const key = ids.join(',');
  useEffect(() => {
    let alive = true;
    void (async () => {
      const out: string[] = [];
      for (const id of ids) out.push((ring === null ? null : await ring.name(id)) ?? t('links.item.someRole'));
      if (alive) setNames(out);
    })();
    return () => { alive = false; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ring, key, t]);
  return names;
}

function LinkItem({ row, ring, busy, shown, onShow, onHide, onAim, onAsk, onRevoke }: {
  row: LinkRow;
  ring: Ring | null;
  busy: boolean;
  /** `undefined`: zu; `null`: lässt sich nicht mehr zeigen; sonst die Adresse. */
  shown?: string | null;
  onShow?: () => Promise<void>;
  onHide?: () => void;
  onAim?: (aim: string | null) => Promise<void>;
  onAsk?: () => Promise<void>;
  onRevoke: (dropMembers: boolean) => Promise<void>;
}) {
  const t = useT();
  const state = linkState(row);
  const active = row.redeemed.filter((r) => r.active).length;
  const [asking, setAsking] = useState(false);
  const [aiming, setAiming] = useState(false);
  const [sure, setSure] = useState(false);
  const roleNames = useRoleNames(ring, row.roles ?? []);

  return (
    <li className="wk-link-item">
      <div className="wk-link-head">
        <strong>{row.label ?? 'Link'}</strong>
        <span className={state === 'active' ? 'wk-tag wk-tag-open' : 'wk-tag'}>{linkStateWord(state, t.lang)}</span>
      </div>
      {roleNames.length > 0 && <p className="wk-link-roles">{rich(t('links.item.roles', { count: roleNames.length, names: roleNames.join(', ') }), { b: (s) => <strong>{s}</strong> })}{row.capability === 'admin' ? ` ${t('links.item.canInvite')}` : ''}</p>}
      <p className="wk-hint">
        {roleNames.length > 0 ? reachWords(row.areas) : accessWords(row.areas)}
        {' · '}<span data-link-row-whom={rowWhom(row)}>{rowWhom(row) === 'one' ? t('links.item.once') : row.maxUses === null ? t('links.item.many') : t('links.item.upTo', { count: row.maxUses })}</span>
        {' · '}{active > 0 ? t('links.item.usedActive', { count: row.used, active }) : t('links.item.used', { count: row.used })}
        {' · '}{rowNoEnd(row) ? t('links.item.noEnd') : t('links.item.validUntil', { date: new Date(row.expiresAt).toLocaleDateString(t.locale) })}
      </p>
      <p className="wk-hint wk-link-aim-now">
        {t('links.item.opens')} {row.aim === null ? t('links.item.joinPage') : <a href={`#/${row.aim}`}>{aimWords(row.aim, t)}</a>}
        {state === 'active' && onAim !== undefined && !aiming && (
          <> · <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setAiming(true)}>{t('links.item.changeAim')}</button></>
        )}
      </p>

      {/* 0170 — a group that says what it asks for: does this link lead through it? */}
      {row.account === true && <p className="wk-card-muted" data-link-asks="account">{t('links.asks.account')}</p>}
      {row.asks === true && <p className="wk-card-muted" data-link-asks="yes">{t('links.asks.does')}</p>}
      {row.asks === false && state === 'active' && (
        <p className="wk-card-muted" data-link-asks="no">
          {t(sure ? 'links.asks.sure' : 'links.asks.old')}{' '}
          {onAsk !== undefined && <button type="button" className="wk-link-btn" disabled={busy} data-link-make-ask="" onClick={() => { if (sure) { setSure(false); void onAsk(); } else setSure(true); }}>{t('links.asks.make')}</button>}
        </p>
      )}

      {aiming && onAim !== undefined && <AimEdit row={row} busy={busy} onAim={onAim} onDone={() => setAiming(false)} />}

      {shown !== undefined && (
        shown === null
          ? <p className="wk-note">{t('links.item.cannotShow')}</p>
          : <LinkShare url={shown} title={row.label ?? undefined} />
      )}

      <div className="wk-actions">
        {state === 'active' && onShow !== undefined && (shown === undefined
          ? <button type="button" className="wk-link-btn" disabled={ring === null && !madeHere.has(row.invitationId)} onClick={() => void onShow()}>{t('links.item.show')}</button>
          : <button type="button" className="wk-link-btn" onClick={onHide}>{t('links.item.hide')}</button>)}
        {state === 'active' && (
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => setAsking(true)}>{t('links.item.disable')}</button>
        )}
        {state !== 'active' && active > 0 && (
          <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void onRevoke(true)}>{t('links.item.takeAccess', { count: active })}</button>
        )}
      </div>

      {asking && (
        <div className="wk-confirm">
          <p>{active > 0 ? t('links.item.revokeAskCount', { count: active }) : t('links.item.revokeAsk')}</p>
          <div className="wk-actions">
            <button type="button" className="wk-btn" disabled={busy} onClick={() => { setAsking(false); void onRevoke(false); }}>{t('links.item.keep')}</button>
            <button type="button" className="wk-btn wk-btn-danger" disabled={busy} onClick={() => { setAsking(false); void onRevoke(true); }}>{t('links.item.dropToo')}</button>
            <button type="button" className="wk-link-btn" onClick={() => setAsking(false)}>{t('common.cancel')}</button>
          </div>
        </div>
      )}
    </li>
  );
}

/** Das Ziel eines bestehenden Links ändern — die Vorschläge werden erst hier geladen. */
function AimEdit({ row, busy, onAim, onDone }: { row: LinkRow; busy: boolean; onAim: (aim: string | null) => Promise<void>; onDone: () => void }) {
  const t = useT();
  const [value, setValue] = useState(row.aim ?? '');
  const choices = useAimChoices(useMemo(() => new Set(row.areas.map((a) => a.areaId)), [row.areas]));
  const parsed = aimOf(value);
  return (
    <form className="wk-link-aim-edit" onSubmit={(e) => {
      e.preventDefault();
      if ('error' in parsed) return;
      void onAim(parsed.aim).then(onDone);
    }}>
      <AimField value={value} onChange={setValue} choices={choices} />
      <p className="wk-hint">{t('links.item.aimHint')}</p>
      <div className="wk-actions">
        <button type="submit" className="wk-btn" disabled={busy || 'error' in parsed}>{t('links.item.saveAim')}</button>
        <button type="button" className="wk-link-btn" onClick={onDone}>{t('common.cancel')}</button>
      </div>
    </form>
  );
}

/**
 * LINKI W TEJ PRZEGLĄDARCE (0073) — die Links, die hier geöffnet wurden: was
 * sie geben, ob sie noch gelten, ob sie schon im Konto sind; dem Konto
 * hinzufügen oder aus dem Browser nehmen.
 */
function HeldHere({ ring }: { ring: Ring | null }) {
  const t = useT();
  const stamp = useHeldLinksStamp();
  const [held, setHeld] = useState<readonly HeldInfo[] | null>(null);

  useEffect(() => {
    let alive = true;
    if (stamp === '') { setHeld([]); return undefined; }
    heldLinkKeys().then((k) => { if (alive) setHeld(k.links); }).catch(() => { if (alive) setHeld([]); });
    return () => { alive = false; };
  }, [stamp]);

  if (held === null || held.length === 0) return null;

  return (
    <section className="wk-held-here">
      <h3 className="wk-h2">{t('links.held.title')}</h3>
      <p className="wk-hint">{t('links.held.lede')}</p>
      <ul className="wk-link-list">
        {held.map((h) => {
          /* 0170 — this one leads through the questions of a group; it opens nothing by itself and works all the same. */
          const asks = h.info === null && h.asks !== undefined;
          const owned = h.info !== null && ring !== null && ring.has(h.info.roleId);
          return (
            <li key={h.token} className="wk-link-item">
              <div className="wk-link-head">
                <strong>{h.label ?? 'Link'}</strong>
                <span className={h.info === null && !asks ? 'wk-tag' : 'wk-tag wk-tag-open'}>{h.info === null && !asks ? t('links.held.dead') : owned ? t('links.held.onAccount') : t('links.held.inBrowser')}</span>
              </div>
              {h.info !== null && <p className="wk-hint">{describeLink(h.info)} · {t('links.item.validUntil', { date: new Date(h.info.expiresAt).toLocaleDateString(t.locale) })}</p>}
              {asks && <p className="wk-card-muted">{t('links.asks.does')}</p>}
              <div className="wk-actions">
                {asks && <a className="wk-link-btn" href={`#/dolacz/${h.token}`}>{t('common.open')}</a>}
                {h.info !== null && <a className="wk-link-btn" href={h.aim === null ? `#/dolacz/${h.token}` : `#/${h.aim}`}>{t('common.open')}</a>}
                {h.info !== null && !owned && <a className="wk-link-btn" href={`#/dolacz/${h.token}`}>{t('links.held.addToAccount')}</a>}
                <button type="button" className="wk-link-btn" onClick={() => forgetLink(h.token)}>{t('links.held.forget')}</button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  madeHere.clear();
});
