/**
 * Die Links der Menschen eines Formulars: lesen, senden, an einen Platz schreiben, die Prüffragen beim ersten Öffnen.
 */

import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';

import { type AreaRow, loadMembers, myEpochKeys } from '../areas/area';
import { AreaPick } from '../areas/AreaPick';
import { meetingAreas } from '../areas/audience';
import { loadChats, startSeatChat } from '../chat/chat';
import { fromBase64Url } from '../core/crypto';
import type { Ring } from '../core/keys';
import { fmtDate, useT } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { viewPath } from '../routes';
import { type Link, type SeatRow, loadSeats, mayManageLink, officeSeatKey, relinkSeat, revokeSeat, seatKeyMiss, seatPath } from '../seats/seat';
import { handLink, mayHandLink } from '../seats/handLink';
import { type CheckAnswer, checkText, openLink } from '../seats/seatCheck';
import { pageAddress } from '../seats/seatKeep';
import { askText } from '../ui/dialogs';
import { numbersOf } from './entryDesk';
import { KIND_LABEL, type OpenField, fullNameOf, setLinkCheck } from './form';
import { type ValueCheck } from './valueCheck';
import { reviseAsOffice } from './revisions';
import { loadPublicIntake, openIntakePrivate } from './intake';
import { joinPhones, splitPhones, withPhone } from './phone';

const ClaimedNote = lazy(() => import('../seats/ClaimedNote'));

/**
 * 0069 — „NAPISZ DO TEJ OSOBY": die Rozmowa mit dem Menschen hinter diesem
 * Platz. Gibt es sie, öffnet sie sich; sonst entsteht sie — angelegt von einer
 * meiner Rollen, die den Bereich liest. Den Schlüssel gibt mein Browser ihm,
 * sobald er sie das erste Mal öffnet.
 *
 * 0080 — der Zugang „jeden na jeden" (`audience.ts`): AN WELCHEM BEREICH,
 * wählt, wer schreibt — der des Formulars, einer seiner Fragen, der des
 * Platzes, oder einer darüber (`meetingAreas`). Mitlesen alle, die diesen
 * Bereich lesen; die anderen aus dem Formular nicht. Je Bereich eine Rozmowa.
 */
export function WriteToSeat({ seatId, near, areas, ring, busy, onError }: {
  seatId: string;

  /** Die Bereiche, mit denen dieser Mensch zu tun hat — der nächste zuerst. */
  near: readonly (string | null)[];
  areas: readonly AreaRow[];
  ring: Ring;
  busy: boolean;
  onError: (message: string | null) => void;
}) {
  const [working, setWorking] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [pick, setPick] = useState('');
  const [had, setHad] = useState<ReadonlyMap<string, string>>(new Map());
  /* 2026-12-06 — wie viele Rollen jeden Bereich lesen (sie alle lesen eine dort begonnene Rozmowa mit). */
  const [readers, setReaders] = useState<ReadonlyMap<string, number>>(new Map());
  const t = useT();
  const choices = meetingAreas(areas, near);

  const open = async (areaId: string) => {
    setWorking(true);
    onError(null);
    try {
      const existing = (await loadChats()).chats.find((c) => c.seatId === seatId && c.areaId === areaId);
      if (existing !== undefined) { window.location.hash = viewPath('chat', existing.chatId); return; }
      const { members } = await loadMembers(areaId);
      const as = members.find((m) => ring.has(m.roleId) && m.kind !== 'account'
        && (m.capabilities.includes('read') || m.capabilities.includes('write') || m.capabilities.includes('admin')));
      if (as === undefined) throw new WorkspaceError(t('forms.links.noRoleReads'));
      const chatId = await startSeatChat(areaId, as.roleId, seatId);
      window.location.hash = viewPath('chat', chatId);
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.links.chatFailed'));
    } finally {
      setWorking(false);
    }
  };

  /* Ein Bereich zur Wahl: gleich hinein. Mehrere: wählen — einer, in dem es die Rozmowa schon gibt, steht vorn. */
  const begin = async () => {
    onError(null);
    if (choices.length === 0) { onError(t('forms.links.noArea')); return; }
    if (choices.length === 1) { await open(choices[0].areaId); return; }
    try {
      const mine = (await loadChats()).chats.filter((c) => c.seatId === seatId);
      setHad(new Map(mine.map((c) => [c.areaId, c.chatId])));
      /*
        2026-12-06 (Eigentümer) — ohne bestehende Rozmowa: der Bereich mit den WENIGSTEN Lesern vorgewählt (die engste Wahl), nicht der erste.
      */
      const counts = new Map<string, number>();
      await Promise.all(choices.map(async (a) => { const r = await loadMembers(a.areaId).catch(() => null); if (r !== null) counts.set(a.areaId, r.members.length); }));
      setReaders(counts);
      const narrow = [...choices].sort((x, y) => (counts.get(x.areaId) ?? 1e9) - (counts.get(y.areaId) ?? 1e9))[0];
      setPick(mine.find((c) => choices.some((a) => a.areaId === c.areaId))?.areaId ?? narrow.areaId);
      setChoosing(true);
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.links.chatFailed'));
    }
  };

  if (choosing) {
    return (
      <span className="wk-seat-meet">
        {/* 2026-12-06 — wer mitliest, steht ÜBER der Wahl (die offene Liste deckte den Satz darunter zu), mit der Zahl der Leser. */}
        <span className="wk-hint" data-chat-readers={readers.get(pick) ?? ''}>{readers.has(pick) ? t('forms.links.chatReadersCount', { count: readers.get(pick)! }) : t('forms.links.chatReaders')}</span>
        <label>
          <span>{t('forms.links.chatFrom')}</span>{' '}
          <AreaPick label={t('forms.links.chatFrom')} areas={areas} only={choices} value={pick} disabled={working} onChange={setPick}
            note={(areaId) => (had.has(areaId) ? t('forms.links.chatExists') : readers.has(areaId) ? t('forms.links.chatReadersShort', { count: readers.get(areaId)! }) : null)} />
        </label>
        <button type="button" className="wk-link-btn" disabled={busy || working || pick === ''} onClick={() => void open(pick)}>
          {working ? t('forms.ext.opening') : had.has(pick) ? t('common.open') : t('forms.links.chatStart')}
        </button>
        <button type="button" className="wk-link-btn" disabled={working} onClick={() => setChoosing(false)}>{t('common.cancel')}</button>
      </span>
    );
  }

  return (
    <button type="button" className="wk-link-btn" disabled={busy || working} onClick={() => void begin()}>
      {working ? t('forms.ext.opening') : t('forms.links.write')}
    </button>
  );
}

/* -- Die Menschen, die sich eingetragen haben ------------------------------- */

/**
 * Was in einer Nachricht für DIESEN Menschen eingesetzt wird — nach
 * Beschriftung der Frage, dazu `{imie}` und `{osoba}`.
 *
 * `{imie}` neben `{osoba}` — der Altbestand hatte beide, und aus gutem Grund:
 * „Cześć Anna Kowalska" grüsst niemand.
 */
export function holesOf(values: ReadonlyMap<string, string> | undefined, fields: readonly OpenField[]): Map<string, string> {
  const out = new Map<string, string>();
  if (values === undefined) return out;

  for (const f of fields) {
    const v = values.get(f.fieldId);
    if (f.label !== null && v !== undefined) out.set(f.label, v);
  }

  const full = fullNameOf(fields.filter((f) => f.identityRole !== 'nickname'), (fieldId) => values.get(fieldId));
  const given = fields.find((f) => f.identityRole === 'given_name');
  const givenValue = given === undefined ? '' : (values.get(given.fieldId) ?? '').trim();

  if (full !== null) {
    out.set('osoba', full);
    out.set('imie', givenValue !== '' ? givenValue : full.split(/\s+/)[0]);
  }

  return out;
}

/** Was ein neuer Link dieses Menschen beim ersten Öffnen fragt — seine Antworten auf die gewählten Fragen. */
export const checkOf = (values: ReadonlyMap<string, string> | undefined, fields: readonly OpenField[]): readonly CheckAnswer[] =>
  fields.filter((f) => f.linkCheck)
    .map((f) => ({ fieldId: f.fieldId, kind: f.kind, value: values?.get(f.fieldId) ?? '' }));

/** Die Adresse, vor die ein Link gehängt wird. */
export const base = () => `${window.location.origin}${window.location.pathname}`;

/* -- Die Links der Menschen, für die Kanzlei (0046) ------------------------ */

/**
 * Was die Kanzlei über die Links ihrer Menschen weiss — und wie sie an einen
 * kommt.
 */
export interface SeatLinks {
  /** Die Plätze dieses Formulars, wie die Kanzlei sie sieht. */
  readonly rows: ReadonlyMap<string, SeatRow>;

  /**
   * 2026-12-31 (0171, DECISIONS.md R30, R32) — THE LINKS BELONG TO THE PERSONS: nobody here reads one again (`peek` is always `null`), and a message to
   * many carries the address of the page, never somebody's link (`forSms`). So no reminder ends a link that works.
   */
  readonly theirs: boolean;

  /** Der Link, OHNE etwas zu ändern — `null`, wenn die Kanzlei ihn nicht lesen kann. */
  readonly peek: (seatId: string) => Promise<string | null>;

  /**
   * Der Link zum VERSCHICKEN. Der vorhandene, wenn er taugt; sonst ein neuer,
   * der beim ersten Öffnen fragt, was das Formular dafür vorsieht.
   */
  readonly forSms: (seatId: string, check: readonly CheckAnswer[]) => Promise<string>;

  /** Ein NEUER Link — der bisherige hört auf zu gelten. */
  readonly renew: (seatId: string, check: readonly CheckAnswer[]) => Promise<string>;

  /** 0171 — a link to hand over, for many in a row (`HandLinks.tsx`): the list is not read again after each of them. */
  readonly hand: (seatId: string, check: readonly CheckAnswer[]) => Promise<string>;

  /** Der Platzschlüssel — für eine Berichtigung durch die Kanzlei. */
  readonly key: (seatId: string) => Promise<Uint8Array>;

  /** Die vorhandenen Links im Hintergrund aufmachen, damit ein Tipp auf nichts wartet. */
  readonly warm: (seatIds: readonly string[]) => void;

  readonly reload: () => Promise<void>;

  /** 0069 — in welchem Bereich der Platz steht (für die Rozmowa mit ihm). */
  readonly areaOf: (seatId: string) => string | null;
}

/** Die ganze Adresse eines Links — die Seite, unter der der Platz hängt, mit dem Platz daran. */
const linkUrl = (link: Link, under: string | null, at?: string | null) => `${base()}${seatPath(link, under, at)}`;

/** The address of the page alone: whoever opened their link in this browser, or is signed in, stands there with their place. */
const pageUrl = (under: string | null, at: string): string => `${base()}${under === null || under === '' ? '' : pageAddress(under, at)}`;

/**
 * DIE LINKS DER MENSCHEN — gelesen, nicht neu gewürfelt.
 *
 * <b>Vorher gab es nur „Wystaw link"</b>: gespeichert war vom Link nur sein
 * Abdruck, also stellte jeder Klick einen NEUEN aus, und der alte starb. Jetzt
 * liegt der Link versiegelt unter dem Platzschlüssel (0046), und die Kanzlei,
 * die den Platz öffnen kann, liest ihn — für jeden Menschen, ohne etwas zu
 * tun.
 *
 * <b>Neu gewürfelt wird nur, wenn es sein muss:</b> ein Platz von vor 0046
 * (sein Link ist nirgends lesbar), ein gesperrter, oder einer, der beim ersten
 * Öffnen fragen soll und es noch nicht tut — etwa der Link aus der eigenen
 * Anmeldung, der nie verschickt wurde. Dann entsteht der neue beim
 * Verschicken, und nur dann.
 */
export function useSeatLinks(
  areaIds: readonly string[], ring: Ring | null,
  /** 0086 — die Seite nach dem Absenden und ihr Zusatz (`portalAt`): der Link öffnet dort, wo die Kanzlei es will. */
  portal: { readonly under: string; readonly at: string } | null = null
): SeatLinks {
  const [rows, setRows] = useState<ReadonlyMap<string, SeatRow>>(new Map());
  const [theirs, setTheirs] = useState(false);
  const t = useT();

  /*
   * 2026-11-20 — DER LINK ÖFFNET DIE SEITE, DIE IM FORMULAR GEWÄHLT IST, mit ihrem
   * Zusatz (`?s=3`) — auch für einen Platz von früher, der an einer anderen Seite
   * hing (der Dienst gibt ihm beim Wählen den Zugang dazu, `Form.ConfigAsync`).
   * Ohne Wahl bleibt es die Seite des Platzes.
   */
  const portalRef = useRef(portal);
  portalRef.current = portal;
  const urlOf = (link: Link, under: string | null): string => {
    const p = portalRef.current;
    if (p !== null && p.under !== '') return linkUrl(link, p.under, p.at === '' ? null : p.at);
    return linkUrl(link, under, p !== null && p.at !== '' && under !== null && under.toLowerCase() === p.under.toLowerCase() ? p.at : null);
  };

  /* Stabil über das Zeichnen hinweg — die Funktionen unten lesen immer den neuesten Stand. */
  const found = useRef(new Map<string, { row: SeatRow; areaId: string; theirs: boolean }>());
  const links = useRef(new Map<string, Link>());
  const seatKeys = useRef(new Map<string, Uint8Array>());
  const areaKeys = useRef(new Map<string, { epochs: Map<number, Uint8Array>; intake: Uint8Array | undefined }>());

  const areaList = areaIds.join(',');

  const reload = useCallback(async () => {
    const out = new Map<string, { row: SeatRow; areaId: string; theirs: boolean }>();

    for (const areaId of areaList === '' ? [] : areaList.split(',')) {
      try {
        const got = await loadSeats(areaId);
        for (const row of got.seats) out.set(row.seatId, { row, areaId, theirs: got.links });
      } catch {
        // Ein Bereich, dessen Plätze ich nicht sehe — seine Menschen bleiben ohne Link.
      }
    }

    found.current = out;

    /* Ein Link kann sich inzwischen geändert haben — ein Mensch hat seine Angaben berichtigt. */
    links.current = new Map();
    setTheirs([...out.values()].some((one) => one.theirs));
    setRows(new Map([...out].map(([id, one]) => [id, one.row])));
  }, [areaList]);

  useEffect(() => { void reload(); }, [reload]);

  const key = useCallback(async (seatId: string): Promise<Uint8Array> => {
    const known = seatKeys.current.get(seatId);
    if (known !== undefined) return known;

    const one = found.current.get(seatId);
    if (one === undefined) throw new WorkspaceError(t('forms.links.seatUnknown'));
    if (ring === null) throw new WorkspaceError(t('forms.links.noPassword'));

    let area = areaKeys.current.get(one.areaId);

    if (area === undefined) {
      const epochs = await myEpochKeys(ring, one.areaId).catch(() => new Map<number, Uint8Array>());
      /* 2026-12-23 (Phase 0, B5) — der eigene Umschlag der Annahme oder ein zweiter für eine Rolle dieses Bundes. */
      const intake = (await openIntakePrivate(one.areaId, ring).catch(() => null)) ?? undefined;
      area = { epochs, intake };
      areaKeys.current.set(one.areaId, area);
    }

    const areaKey = area.epochs.get(one.row.epoch) ?? [...area.epochs.values()].pop() ?? null;
    const opened = await officeSeatKey(one.row, areaKey, area.intake);
    /* 2026-12-23 (S1) — den Umschlag unter dem Bereich bekommt nur, wer ihn führt: das sagt die Zeile, statt zu scheitern. */
    if (opened === null) throw new WorkspaceError(seatKeyMiss(one.row) === 'onlyAdmin' ? t('forms.links.onlyAdmin') : t('forms.links.seatNoKey'));

    seatKeys.current.set(seatId, opened);
    return opened;
  }, [ring, t]);

  const peek = useCallback(async (seatId: string): Promise<string | null> => {
    const one = found.current.get(seatId);
    const known = links.current.get(seatId);
    if (known !== undefined) return urlOf(known, one?.row.under ?? null);

    if (one === undefined || one.row.linkSealed === null || one.row.revokedAt !== null) return null;

    const link = await openLink(seatId, await key(seatId), one.row.linkSealed);
    if (link === null) return null;

    links.current.set(seatId, link);
    return urlOf(link, one.row.under);
  }, [key]);

  const renew = useCallback(async (seatId: string, check: readonly CheckAnswer[]): Promise<string> => {
    const one = found.current.get(seatId);
    if (one !== undefined && one.theirs) {
      /* Shown once, by whoever asked for it, and not kept. */
      const handed = await handLink(one.row, await key(seatId), check);
      await reload();
      return urlOf(handed, one.row.under);
    }
    const link = await relinkSeat(seatId, await key(seatId), check);
    links.current.set(seatId, link);
    await reload();
    return urlOf(link, found.current.get(seatId)?.row.under ?? null);
  }, [key, reload]);

  const hand = useCallback(async (seatId: string, check: readonly CheckAnswer[]): Promise<string> => {
    const one = found.current.get(seatId);
    if (one === undefined) throw new WorkspaceError(t('forms.links.seatUnknown'));
    return urlOf(await handLink(one.row, await key(seatId), check), one.row.under);
  }, [key, t]);

  const forSms = useCallback(async (seatId: string, check: readonly CheckAnswer[]): Promise<string> => {
    const one = found.current.get(seatId);
    if (one === undefined) throw new WorkspaceError(t('forms.links.seatUnknown'));
    if (one.row.revokedAt !== null) throw new WorkspaceError(t('forms.links.revokedNoSend'));

    if (one.theirs) {
      const p = portalRef.current, chosen = p !== null && p.under !== '';
      return pageUrl(chosen ? p.under : one.row.under, chosen ? p.at : '');
    }

    /*
     * DER VORHANDENE TAUGT, wenn er lesbar und nicht gesperrt ist — und wenn
     * er beim ersten Öffnen fragt, sobald das Formular es verlangt. Der Link
     * aus der eigenen Anmeldung fragt nicht (wer sich anmeldet, hat die Daten
     * eben getippt); verschickt wird deshalb ein neuer, der es tut.
     */
    const wantsQuestion = check.some((c) => checkText(c.kind, c.value) !== '');
    const reusable = one.row.linkSealed !== null && !one.row.locked && (one.row.asks || !wantsQuestion);

    if (reusable) {
      const url = await peek(seatId);
      if (url !== null) return url;
    }

    /* 2026-12-23 (A3) — einen neuen Link stellt nur aus, wer den Bereich führt; der Dienst lehnte es ohnehin ab. */
    if (!mayManageLink(one.row)) throw new WorkspaceError(t('forms.links.onlyAdmin'));
    return renew(seatId, check);
  }, [peek, renew, t]);

  const warm = useCallback((seatIds: readonly string[]) => {
    void (async () => {
      for (const seatId of seatIds) await peek(seatId).catch(() => null);
    })();
  }, [peek]);

  const areaOf = useCallback((seatId: string) => found.current.get(seatId)?.areaId ?? null, []);

  return { rows, theirs, peek, forSms, renew, hand, key, warm, reload, areaOf };
}

/* -- Der Link eines Menschen (0027/0046) ----------------------------------- */

/**
 * Der Link eines Menschen — wie er gerade ist, und was man mit ihm tun kann.
 *
 * <b>Er steht einfach da</b> (0046). Vorher stand hier „Wystaw link", und jeder
 * Klick machte den vorigen ungültig — weil der alte nirgends lesbar lag. Jetzt
 * liest die Kanzlei ihn; einen neuen gibt es nur, wenn sie ihn ausdrücklich
 * will („Wystaw nowy link") oder wenn beim Verschicken einer fällig ist.
 *
 * <b>Die SMS steht nicht mehr hier</b>, sondern an der Zeile — im Durchgang
 * „Napisz SMS", mit EINER Nachricht für alle.
 */
export function SendPanel({
  seatId, registrationId, values, fields, checks, links, onError, onChanged
}: {
  seatId: string;

  /** Welche Einsendung — eine Bestätigung hängt am WERT, nicht am Menschen. */
  readonly registrationId: string;

  values: ReadonlyMap<string, string> | undefined;
  fields: readonly OpenField[];

  /** Was an einzelnen Werten schon bestätigt ist (0030). */
  checks: readonly ValueCheck[];

  links: SeatLinks;
  onError: (message: string | null) => void;

  /** Nach dem Umschreiben ist die Liste veraltet. */
  onChanged: () => Promise<void>;
}) {
  /** `undefined`: wird gerade gelesen. `null`: die Kanzlei kennt ihn nicht. */
  const [url, setUrl] = useState<string | null | undefined>(undefined);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const t = useT();

  const row = links.rows.get(seatId);
  const { peek } = links;

  useEffect(() => {
    let alive = true;
    void peek(seatId)
      .then((found) => { if (alive) setUrl(found); })
      .catch(() => { if (alive) setUrl(null); });
    return () => { alive = false; };
  }, [peek, seatId, row?.linkSealed]);

  const numbers = numbersOf(values, fields);
  const orphans = numbers.filter((n) => n.orphan);

  /** Wohin ein umgeschriebener Wert gehört — die Frage von heute. */
  const livePhone = fields.find((f) => f.kind === 'phone');

  /** Wonach der Link beim ersten Öffnen fragt — lesbar. */
  const asked = (row?.verifyFields ?? '').split(',').filter((id) => id !== '')
    .map((id) => fields.find((f) => f.fieldId === id)?.label ?? t('forms.links.questionRemoved'));

  const renew = async () => {
    if (links.theirs ? !(await askText(t('forms.links.theirsAsk'))) : url !== null && !(await askText(t('forms.links.renewAsk')))) return;

    setBusy(true);
    onError(null);

    try {
      setUrl(await links.renew(seatId, checkOf(values, fields)));
      setCopied(false);
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.links.renewFailed'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Einen verwaisten Wert auf die HEUTIGE Frage umschreiben.
   *
   * <b>Warum es das überhaupt braucht.</b> `value_check.field_id` zeigt auf
   * `slug_field` — eine Bestätigung ohne Frage kann es nicht geben. Wer sein
   * Formular neu gebaut hat, trägt aber Antworten, die auf die Fragen von
   * gestern zeigen: lesbar, und trotzdem nicht zu bestätigen.
   *
   * <b>Der Platzschlüssel muss mit</b> — wie bei jeder Korrektur der Kanzlei.
   * Ohne ihn stünde im Portal des Menschen hinterher nichts mehr.
   */
  const rebind = async () => {
    if (livePhone === undefined) return;
    setBusy(true);
    onError(null);

    try {
      /* Die Annahme des Bereichs, in den DIESE Frage schreibt — bei mehreren nicht irgendeine. */
      const intake = await loadPublicIntake(livePhone.areaId);
      const seatKey = await links.key(seatId).catch(() => null);

      /* Was schon unter der heutigen Frage steht, bleibt — und geht voran. */
      let merged = [...splitPhones(values?.get(livePhone.fieldId) ?? '')];
      for (const one of orphans) merged = [...withPhone(merged, one.dial).numbers];

      await reviseAsOffice(registrationId, [
        { fieldId: livePhone.fieldId, value: joinPhones(merged) },
        /* Der verwaiste Wert wird geleert, nicht verdoppelt. */
        ...[...new Set(orphans.map((o) => o.fieldId))].map((fieldId) => ({ fieldId, value: '' }))
      ], { intakePublic: fromBase64Url(intake.publicKey), seatKey });

      await onChanged();
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.links.rebindFailed'));
    } finally {
      setBusy(false);
    }
  };

  /**
   * Den Link ZURÜCKNEHMEN — der einzige Handgriff gegen einen Link, der in
   * die falschen Hände geraten ist. Es löscht nichts: die Einsendung bleibt,
   * was aufhört, ist der Zugang über diesen Platz.
   */
  const withdraw = async () => {
    if (!(await askText(t('forms.links.withdrawAsk')))) return;

    setBusy(true);
    onError(null);

    try {
      await revokeSeat(seatId);
      await links.reload();
      setUrl(null);
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.links.withdrawFailed'));
    } finally {
      setBusy(false);
    }
  };

  const when = (at: string) =>
    fmtDate(new Date(at), { day: 'numeric', month: 'long', year: 'numeric' }, t.lang);
  const dayMonth = (at: string) => fmtDate(new Date(at), { day: 'numeric', month: 'long' }, t.lang);

  if (row !== undefined && row.revokedAt !== null) {
    return (
      <p className="wk-hint">
        {t('forms.links.revoked', { date: when(row.revokedAt) })}
      </p>
    );
  }

  /* 2026-12-23 (Phase 0, S1/A3) — den persönlichen Link lesen, neu ausstellen und zurücknehmen kann nur, wer den Bereich führt. */
  const manages = row === undefined || mayManageLink(row);

  return (
    <div className="wk-form">
      <h4 className="wk-h3">{t('forms.links.title')}</h4>

      {url === undefined ? (
        <p className="wk-hint">{t('forms.links.opening')}</p>
      ) : url === null && row?.claimedAt != null ? null : url === null ? (
        <p className="wk-hint" data-link-admin-only={manages ? undefined : 'yes'}>
          {links.theirs
            ? row?.personHolds === true ? `${t('forms.links.theirsHeld')} ${t('seats.noWay.lead')}` : t(manages ? 'forms.links.theirs' : 'forms.links.theirsAdmin')
            : manages ? t('forms.links.old') : t('forms.links.onlyAdmin')}
        </p>
      ) : (
        <div className="wk-link-row">
          <input readOnly className="wk-mono" value={url} aria-label={t('forms.links.title')} onFocus={(e) => e.currentTarget.select()} />
          <button
            type="button" className="wk-link-btn"
            onClick={() => {
              void navigator.clipboard?.writeText(url)
                .then(() => setCopied(true)).catch(() => setCopied(false));
            }}
          >
            {copied ? t('common.copied') : t('common.copy')}
          </button>
        </div>
      )}

      {row !== undefined && row.claimedAt != null && <Suspense fallback={null}><ClaimedNote row={row} seatKey={() => links.key(seatId)} /></Suspense>}
      {links.theirs && url != null && <p className="wk-note" data-link-once="">{t('forms.links.theirsOnce')}</p>}
      {links.theirs && url === null && row?.handedAt != null && (
        <p className="wk-note" data-link-waits="">{t('forms.links.theirsWaits', { date: when(row.handedAt) })}</p>
      )}

      {row !== undefined && (
        <p className="wk-hint">
          {row.locked
            ? t('forms.links.locked')
            : row.asks && row.verifiedAt === null
              ? t('forms.links.notOpened', { list: asked.join(', ') || '—' })
              : row.asks
                ? t('forms.links.verified', { date: when(row.verifiedAt!) })
                : t('forms.links.asksNothing')}
          {row.viewCount > 0 && ` ${t('forms.links.views', { count: row.viewCount })}`}
        </p>
      )}

      {manages && (
        <div className="wk-actions">
          {(!links.theirs || row === undefined || mayHandLink(row)) && (
            <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void renew()} data-link-issue="">
              {busy ? t('forms.links.issuing') : links.theirs ? t('forms.links.theirsNew') : url === null ? t('forms.links.issue') : t('forms.links.issueNew')}
            </button>
          )}
          <button
            type="button" className="wk-link-btn wk-danger" disabled={busy}
            title={t('forms.links.withdrawTitle')}
            onClick={() => void withdraw()}
          >
            {t('forms.links.withdraw')}
          </button>
        </div>
      )}

      {/*
        DER VERWAISTE WERT — und was dagegen zu tun ist. Er lässt sich lesen
        und anwählen, aber NICHT bestätigen: eine Bestätigung zeigt auf eine
        Frage, und diese gibt es nicht mehr.
      */}
      {orphans.length > 0 && (
        <p className="wk-note">
          {orphans.length === 1 ? t('forms.links.orphanOne') : t('forms.links.orphanMany')}
          {livePhone === undefined ? (
            <> {t('forms.links.addPhoneFirst')}</>
          ) : (
            <>
              {' '}
              <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void rebind()}>
                {t('forms.links.rebind', { label: livePhone.label ?? t('forms.links.phone') })}
              </button>
            </>
          )}
        </p>
      )}

      {/*
        DER ZUSTAND JEDER NUMMER, die einen Bestätigungslink (`{weryfikacja}`)
        bekommen hat — bestätigt, oder „ist draussen und wartet".
      */}
      {[...new Set(numbers.filter((n) => !n.orphan).map((n) => n.fieldId))].map((fieldId) => {
        const mark = checks.find((c) => c.fieldId === fieldId);
        if (mark === undefined) return null;

        const label = fields.find((f) => f.fieldId === fieldId)?.label ?? t('forms.links.number');

        return mark.verifiedAt !== null ? (
          <p className="wk-hint" key={fieldId}>
            <strong>{t('forms.links.confirmed', { label })}</strong> {when(mark.verifiedAt)}
            {' '}{mark.origin === 'sms' ? t('forms.links.confirmedSms') : t('forms.links.confirmedPortal')}
          </p>
        ) : (
          <p className="wk-hint" key={fieldId}>
            {t('forms.links.checkSent', { sent: dayMonth(mark.sentAt), until: dayMonth(mark.expiresAt) })}
          </p>
        );
      })}
    </div>
  );
}

/* -- Das erste Öffnen eines Links (0046) ----------------------------------- */

/**
 * „O CO ZAPYTAĆ PRZY PIERWSZYM OTWARCIU LINKU" — eine Einstellung des
 * ganzen Formulars.
 *
 * <b>Wozu.</b> Ein Link in einer SMS kann bei der falschen Nummer landen. Wer
 * ihn zum ersten Mal öffnet, nennt einmal, was hier gewählt ist — etwa Imię
 * und Nazwisko —, so wie es im Zgłoszenie steht. Einmal richtig: der Link
 * fragt nie wieder. Nichts gewählt: er fragt nichts.
 */
export function LinkCheckBox({ partId, fields, busy, onSaved, onError }: {
  partId: string;
  fields: readonly OpenField[];
  busy: boolean;
  onSaved: () => void;
  onError: (message: string | null) => void;
}) {
  const current = fields.filter((f) => f.linkCheck).map((f) => f.fieldId).join(',');
  const [draft, setDraft] = useState<ReadonlySet<string>>(new Set());
  const [saving, setSaving] = useState(false);
  const t = useT();

  useEffect(() => {
    setDraft(new Set(current === '' ? [] : current.split(',')));
  }, [current]);

  /* Was sich zum Wiedererkennen eignet — keine langen Texte, keine Auswahl aus einer Liste. */
  const askable = fields.filter((f) => f.kind === 'line' || f.kind === 'date' || f.kind === 'phone'
    || f.kind === 'email' || f.kind === 'number');

  const changed = [...draft].sort().join(',') !== current.split(',').filter((id) => id !== '').sort().join(',');

  const save = async () => {
    setSaving(true);
    onError(null);

    try {
      await setLinkCheck(partId, askable.filter((f) => draft.has(f.fieldId)).map((f) => f.fieldId));
      onSaved();
    } catch (e) {
      onError(e instanceof WorkspaceError ? e.message : t('forms.ext.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="wk-field">
      <span>{t('forms.links.checkTitle')}</span>

      <p className="wk-hint">
        {t('forms.links.checkHint')}
      </p>

      {askable.length === 0 ? (
        <p className="wk-empty">{t('forms.links.checkNone')}</p>
      ) : (
        <ul className="wk-checks">
          {askable.map((f) => (
            <li key={f.fieldId}>
              <label>
                <input
                  type="checkbox"
                  checked={draft.has(f.fieldId)}
                  disabled={busy || saving || (!draft.has(f.fieldId) && draft.size >= 10)}
                  onChange={(e) => {
                    const next = new Set(draft);
                    if (e.target.checked) next.add(f.fieldId); else next.delete(f.fieldId);
                    setDraft(next);
                  }}
                />
                {' '}{f.label ?? t('forms.ext.sealedQuestion')}
                <span className="wk-row-side"> · {KIND_LABEL[f.kind]}</span>
              </label>
            </li>
          ))}
        </ul>
      )}

      <p className="wk-hint">
        {t('forms.links.checkFromNow')}
      </p>

      {changed && (
        <div className="wk-actions">
          <button type="button" className="wk-btn" disabled={busy || saving} onClick={() => void save()}>
            {saving ? t('common.saving') : t('common.save')}
          </button>
          <button
            type="button" className="wk-link-btn" disabled={saving}
            onClick={() => setDraft(new Set(current === '' ? [] : current.split(',')))}
          >
            {t('forms.links.undo')}
          </button>
        </div>
      )}
    </div>
  );
}
