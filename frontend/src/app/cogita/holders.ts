/**
 * COGITA — WER LERNT, und wohin seine Antworten gehen (COGITA.md §7).
 *
 * <code>
 *   ein Konto      eine seiner Personen (mehrere Personen, je ein Fortschritt [E11])
 *   ein Platz      ein Mensch aus einem Formular, ohne Konto (P-256)
 *   niemand        im Browser behalten, nach der Anmeldung mitnehmen [L6]
 * </code>
 */

import { forgetOnLeaving } from '../core/leaving';
import { openWith, seatOwnNameAad } from '../core/names';
import { Unreachable } from '../core/session';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { loadAreas, type AreaRow } from '../areas/area';
import type { From } from '../core/copies';
import { fromBase64Url } from '../core/crypto';
import type { Ring, SealedRole } from '../core/keys';
import type { Me } from '../core/me';
import { remembered, setValue, valuesUnder } from '../core/prefs';
import { loadLibraries } from '../library/library';
import { isChallenge, loadPortal, openGrants, openPortal } from '../seats/seat';
import { loadSeatChats, openIdentity, seatIdentity } from '../seats/seatChat';
import { openSeatRoles } from '../roles/memberRole';
import { heldSeats, keyTextOf, recall } from '../seats/seatKeep';
import type { SeatView } from '../seats/seatContext';
import { answersArea, placeFor, seatPlaceFor } from './answersTo';
import { allPages, Learner, loadDue, loadEveryBatch, pending, targetOf, type Holder, type Target } from './learn';
import { along, fromSign } from './worlds/cut/along';
import type { CogitaLibrary } from './store';
import { t } from '../core/i18n';

export function holderOfMe(me: Me, roleId?: string | null): Holder {
  const role = (roleId == null ? undefined : me.roles.find((r) => r.id === roleId && r.kind === 'person')) ?? me.person;
  return { kind: 'role', roleId: role.id, wrapPublicKey: fromBase64Url(role.wrapPublicKey), wrapPrivate: () => me.ring.wrapPrivate(role.id) };
}

/** Der Platz als Lernender — seine Identität wird angelegt, wenn er noch keine hat (wie für die Rozmowa). */
export async function holderOfSeat(seat: SeatView): Promise<Holder | null> {
  if (seat.seatKey === null) return null;
  let found = (await loadSeatChats(seat.token)).identity;
  const opened = await seatIdentity(seat.token, seat.seatId, seat.seatKey, found, linkKeysHere(seat.token));
  if (found === null) found = (await loadSeatChats(seat.token)).identity;
  if (found === null) return null;
  return { kind: 'seat', token: seat.token, seatId: seat.seatId, wrapPublicKey: fromBase64Url(found.wrapPublicKey), wrapPrivate: opened.wrapPrivateKey, seatKey: seat.seatKey };
}

/** 2026-11-24 — ein Platz, den dieser Browser nur als Link hält (die Klassenseite ohne Konto): Kennung und Identität vom Dienst. */
export async function holderOfKeptSeat(token: string): Promise<Holder | null> {
  /* 2026-11-25 — im Browser liegt der Schlüssel des LINKS; der Platzschlüssel liegt unter ihm im Portal (vorher fälschlich gleichgesetzt). */
  const linkKey = recall(token);
  if (linkKey === null) return null;
  const portal = await loadPortal(token);
  if (isChallenge(portal)) return null;
  const seatKey = await openPortal(portal, linkKey);
  const { seatId, identity } = await loadSeatChats(token);
  const opened = await seatIdentity(token, seatId, seatKey, identity, linkKeysHere(token));
  const found = identity ?? (await loadSeatChats(token)).identity;
  if (found === null) return null;
  return { kind: 'seat', token, seatId, wrapPublicKey: fromBase64Url(found.wrapPublicKey), wrapPrivate: opened.wrapPrivateKey, seatKey };
}

/**
 * 2026-12-30 — A KEPT LINK, ONLY LOOKED AT: nothing is made or written at the service. `holder` null: it has no identity, so nobody ever learned
 * with it; `later` is the same link as a learner whose identity is made with the first thing it has to keep. `null`: it does not open.
 */
export async function seatHere(token: string): Promise<{ readonly holder: Holder | null; readonly later: () => Holder; readonly name: string | null } | null> {
  const linkKey = recall(token);
  if (linkKey === null) return null;
  const portal = await loadPortal(token);
  if (isChallenge(portal)) return null;
  const { seatId } = portal, seatKey = await openPortal(portal, linkKey), { identity } = await loadSeatChats(token);
  const name = portal.ownNameSealed == null ? null : await openWith(seatKey, seatOwnNameAad(seatId), portal.ownNameSealed).catch(() => null);
  const holder: Holder | null = identity === null ? null
    : { kind: 'seat', token, seatId, wrapPublicKey: fromBase64Url(identity.wrapPublicKey), wrapPrivate: (await openIdentity(seatId, seatKey, identity, linkKeysHere(token))).wrapPrivateKey, seatKey };
  const later = (): Holder => {
    let making: Promise<void> | null = null;
    const one = {
      kind: 'seat' as const, token, seatId, wrapPublicKey: new Uint8Array(0) as Uint8Array, wrapPrivate: new Uint8Array(0) as Uint8Array, seatKey,
      made: (): Promise<void> => (making ??= holderOfKeptSeat(token).then((made) => {
        if (made?.kind !== 'seat') throw new Error(t('cogitaData.holders.loadFailed'));
        one.wrapPublicKey = made.wrapPublicKey;
        one.wrapPrivate = made.wrapPrivate;
      }).catch((e: unknown) => { making = null; throw e; }))
    };
    return one;
  };
  return { holder, later, name };
}

/**
 * 2026-11-25 (LiveRoom) — EIN PLATZ OHNE IDENTITÄT: Token, Kennung und Platzschlüssel — genug, um eine Stunde der Klasse zu lesen
 * (`seatAreaKeys`). Aus der Seite (`SeatView`) oder aus dem Link, den dieser Browser hält. `null`: kein Schlüssel hier.
 */
export interface SeatPass { readonly token: string; readonly seatId: string; readonly seatKey: Uint8Array }

export async function seatPassOf(seat: SeatView | null, kept: string | null): Promise<SeatPass | null> {
  if (seat !== null) return seat.seatKey === null ? null : { token: seat.token, seatId: seat.seatId, seatKey: seat.seatKey };
  if (kept === null) return null;
  const linkKey = recall(kept);
  if (linkKey === null) return null;
  const portal = await loadPortal(kept);
  if (isChallenge(portal)) return null;
  return { token: kept, seatId: portal.seatId, seatKey: await openPortal(portal, linkKey) };
}

/**
 * 2026-11-25 (LiveRoom) — DIE SCHLÜSSEL EINES BEREICHS, DIE EIN PLATZ SELBST HÄLT (je Epoche): über seine Freigaben und über die
 * Rollen seines Formulars (der Link der Klasse gibt die Rolle der Klasse — ihr Schlüssel liegt gleich unter dem Platzschlüssel).
 * Damit rechnet der Platz den Schlüssel einer Stunde selbst, wie ein Mitglied — niemand muss ihn ihm erst geben.
 */
export async function seatAreaKeys(pass: SeatPass, areaId: string): Promise<Map<number, Uint8Array>> {
  const out = new Map<number, Uint8Array>();
  const portal = await loadPortal(pass.token);
  if (isChallenge(portal)) return out;
  const want = areaId.toLowerCase();
  for (const one of (await openGrants(portal.grants.filter((g) => g.areaId.toLowerCase() === want), pass.seatKey)).values()) out.set(one.epoch, one.key);
  const roles = await openSeatRoles(portal.seatId, pass.seatKey, portal.roles).catch(() => null);
  for (const [area, epochs] of roles?.areaKeys ?? []) {
    if (area.toLowerCase() !== want) continue;
    for (const [e, k] of epochs) out.set(e, k);
  }
  return out;
}

/** 2026-11-25 — die Link-Schlüssel dieses Browsers (der des Platzes zuerst): unter einem davon kann eine alte Identität liegen. */
function linkKeysHere(token: string): Uint8Array[] {
  const out: Uint8Array[] = [];
  for (const one of [token, ...heldSeats().filter((x) => x !== token)].slice(0, 20)) {
    const text = keyTextOf(one);
    if (text === null) continue;
    try { out.push(fromBase64Url(text)); } catch { /* unlesbar */ }
  }
  return out;
}

const LOCAL = 'recreatio:cogita:local';

/** Wer ohne Konto lernt: eine Kennung je Browser — sie bleibt, bis die Daten der Seite gelöscht werden. */
export function localHolder(): Holder {
  let id = '';
  try {
    id = localStorage.getItem(LOCAL) ?? '';
    if (id === '') { id = crypto.randomUUID(); localStorage.setItem(LOCAL, id); }
  } catch {
    id = 'tab';
  }
  return { kind: 'local', id };
}

let personal: Promise<string | null> | null = null;

/** Der eigene private Bereich — dorthin gehen die Antworten, wenn der Kurs keinen nennt. */
export function personalArea(from: From = 'service'): Promise<string | null> {
  const ask = () => loadAreas(from).then((r) => r.areas.find((a) => a.personal === true)?.areaId ?? null);
  if (from === 'kept') return ask();
  /* 2026-12-20 — eine Frage, die nicht ankam, wird nicht gemerkt: sonst gälte für diesen Tab „kein eigener Bereich". */
  personal ??= ask().catch(() => { personal = null; return null; });
  return personal;
}

/**
 * 2026-12-30 — MY PRIVATE AREA, MADE WHEN THERE IS SOMETHING OF MINE TO KEEP and there is none yet, as for a private appointment. Without it
 * the answers of an account would stay on one device for ever (Orbis never puts them into the area of a base). `null`: it is refused. Throws
 * what may pass by itself.
 */
export async function ownPlace(): Promise<string | null> {
  const had = await personalArea();
  if (had !== null) return had;
  const { areas } = await loadAreas('service');
  const there = areas.find((a) => a.personal === true);
  if (there !== undefined) { personal = Promise.resolve(there.areaId); return there.areaId; }
  const [{ whoIsThere }, { loadMe }] = await Promise.all([import('../core/session'), import('../core/me')]);
  const who = await whoIsThere();
  const me = who === null ? null : await loadMe(who).catch((e: unknown) => { if (passes(e)) throw e; return null; });
  return me === null ? null : makeOwnPlace(me.ring, me.person, me.roles.filter((r) => r.kind === 'person').map((r) => r.id), areas);
}

/**
 * ANSWERS IN THE EARLIER WORLDS GO ON WHERE THEY WENT. Somebody without a private area sends their answers to the area of the base, and whoever
 * leads there reads them. That must not change under them because Orbis makes an area for its own. So exactly then, and only then, it is written down
 * for which bases it was so (`GOES_ON`, sealed with the account, on every device). Whoever has an area already is never asked. The question comes
 * first: as long as nobody answers it (it throws), no area is made, and what was learned in Orbis waits on this device.
 */
export async function makeOwnPlace(ring: Ring, person: SealedRole, persons: readonly string[], areas: readonly AreaRow[]): Promise<string | null> {
  const to = await sendingToBases(persons);
  try {
    const { ensurePrivateArea } = await import('../calendar/agenda');
    const made = await ensurePrivateArea(ring, person, areas, (area) => { if (to.length > 0) setValue(GOES_ON, JSON.stringify({ area, to })); });
    personal = Promise.resolve(made);
    return made;
  } catch (e) { personal = null; if (passes(e)) throw e; return null; }
}
/** No network or a fault of the service: later it may go. */
const passes = (e: unknown): boolean => e instanceof Unreachable || ((e as { readonly status?: number } | null)?.status ?? 0) >= 500;

const GOES_ON = 'orbis.goesOn';
const goingOn = (libraryId: string, roleId: string): string => `${libraryId}:${roleId}`.toLowerCase();

/** The bases in whose own area answers of these persons lie, or wait on this device to go there. */
async function sendingToBases(persons: readonly string[]): Promise<string[]> {
  const [{ libraries }, { due }] = await Promise.all([loadLibraries('service'), loadDue('service')]);
  const areaOf = new Map([...libraries, ...due].map((l) => [l.libraryId.toLowerCase(), l.areaId.toLowerCase()]));
  const out = new Set<string>(), mine = new Set(persons.map((id) => id.toLowerCase()));
  const seen = (b: { readonly libraryId: string; readonly areaId: string }, roleId: string | null | undefined): void => {
    if (roleId != null && mine.has(roleId.toLowerCase()) && areaOf.get(b.libraryId.toLowerCase()) === b.areaId.toLowerCase()) out.add(goingOn(b.libraryId, roleId));
  };
  await allPages((after) => loadEveryBatch(after, ['answers', 'values', 'suspend']), (batches) => { for (const b of batches) seen(b, b.holderRoleId); });
  for (const roleId of persons) for (const b of await pending({ kind: 'role', roleId, wrapPublicKey: new Uint8Array(0), wrapPrivate: () => Promise.resolve(new Uint8Array(0)) })) seen(b, roleId);
  return [...out];
}

/** Is it written down for this base? What is not read yet, or not to be read, is a no. */
function goesOn(lib: CogitaLibrary, roleId: string, own: string): boolean {
  try {
    const { area, to } = JSON.parse(valuesUnder(GOES_ON)[''] ?? '{}') as { readonly area?: unknown; readonly to?: unknown };
    return typeof area === 'string' && area.toLowerCase() === own.toLowerCase() && Array.isArray(to) && to.includes(goingOn(lib.libraryId, roleId));
  } catch { return false; }
}

/**
 * Wohin (`answersTo.ts`): was der Ort sagt — ein Baustein auf einer Seite, eine Powtórka, ein Schritt (`override`) —,
 * sonst die Baza (Ustawienia), sonst der eigene Bereich. 2026-11-01: dazu der Ausweichort — nimmt der Dienst den
 * genannten Bereich nicht (der Lernende gehört nicht dazu), gehen die Antworten dorthin (`Learner.retarget`).
 */
export async function targetFor(lib: CogitaLibrary, holder: Holder, override?: string | null, from: From = 'service'): Promise<{ readonly target: Target | null; readonly fallback: Target | null }> {
  if (holder.kind === 'local') return { target: null, fallback: null };
  const said = answersArea(override, lib.settings().storageAreaId);
  /* What the account remembers is read beside the rest; nobody waits for it (`goesOn`). */
  if (holder.kind === 'role') void remembered(GOES_ON, '').catch(() => undefined);
  /*
   * 2026-12-04 (Eigentümer: „die Antworten gehören in den privaten Bereich der Person — oder einen, den zum Lesen der Leiter des
   * Formulars teilt") — EIN MENSCH AUS EINEM FORMULAR (ein Platz) LERNT IN SEINEM EIGENEN BEREICH:
   *
   *   1. sein Bereich der Person im Formular („Bereiche der Personen", ein virtueller Bereich, 0120) — privat, und jeder, den die
   *      Regel dieses Bereichs zulässt (die Leitung des Formulars), liest ihn; versiegelt unter seinem Schlüssel (0136). Nennt der
   *      Ort einen dieser virtuellen Bereiche, genau der; sonst der erste.
   *   2. hat das Formular keine Bereiche der Personen: der Bereich des Formulars — versiegelt NUR für den Menschen selbst und für
   *      die Przyjęcia des Bereichs (die Leitung); andere Menschen des Formulars lesen dort nichts davon.
   *   3. Nennt der Ort ausdrücklich einen ANDEREN Bereich (der Baustein, die Powtórka, die Ustawienia der Baza), geht es zuerst
   *      dorthin — nimmt der Dienst ihn nicht, in den eigenen (1, sonst 2).
   *
   * Der Bereich der Baza ist für ihn nie das Ziel ohne ausdrückliche Wahl: vorher war er es — liegt die Baza in einem öffentlichen
   * Bereich, den der Mensch nicht liest, nahm der Dienst nichts, und die Antworten blieben für immer in diesem Browser.
   */
  if (holder.kind === 'seat') {
    const portal = await loadPortal(holder.token).catch(() => null);
    if (portal !== null && !isChallenge(portal)) {
      /* Nur Bereiche der Person, deren Schlüssel dieser Platz öffnet (ohne Schlüssel kann er dort nicht versiegeln). */
      const keys = holder.seatKey === undefined ? new Map<string, { epoch: number; key: Uint8Array }>()
        : await openGrants(portal.grants.filter((g) => (g.virtualAreaId ?? '') !== ''), holder.seatKey).catch(() => new Map<string, { epoch: number; key: Uint8Array }>());
      const minis = portal.grants.filter((g) => (g.virtualAreaId ?? '') !== '' && keys.has(g.areaId)).map((g) => ({ areaId: g.areaId, virtualAreaId: g.virtualAreaId! }));
      const plan = seatPlaceFor(said, minis, portal.areaId);
      const as = async (where: { readonly areaId: string; readonly mini: boolean }): Promise<Target> => {
        const key = where.mini ? keys.get(where.areaId) : undefined;
        return key !== undefined ? { areaId: where.areaId, intake: null, areaKey: { epoch: key.epoch, key: key.key } } : targetOf(where.areaId);
      };
      return { target: await as(plan.place), fallback: plan.fallback === null ? null : await as(plan.fallback) };
    }
  }
  const personal = holder.kind === 'role' ? await personalArea(from) : null;
  const { place, fallback } = placeFor(holder.kind, said, personal, lib.areaId);
  const as = async (where: { readonly areaId: string; readonly own: boolean }): Promise<Target> => {
    const target = await targetOf(where.areaId, from);
    return where.own ? { ...target, own: true } : target;
  };
  const goes = (): boolean => holder.kind === 'role' && personal !== null && goesOn(lib, holder.roleId, personal);
  const found = await (async () => ({ target: await as(place), fallback: fallback === null ? null : await as(fallback) }))().catch((e: unknown) => { if (goes()) return null; throw e; });
  /* Only where Orbis made the private area (`makeOwnPlace`): looked up last and without waiting, everybody else has what stands above. */
  if (found !== null && !goes()) return found;
  const before = placeFor(holder.kind, said, null, lib.areaId);
  return { target: await as(before.place), fallback: before.fallback === null ? { areaId: personal!, intake: null, own: true } : await as(before.fallback) };
}

/** 2026-11-05 — wie weit das Laden der eigenen Fortschritte ist: geöffnete Stapel, und wie viele es sind (`null`: unbekannt). */
export interface LearnerLoading {
  readonly done: number;
  readonly total: number | null;
}

/**
 * Ein Lernender in dieser Bibliothek — geladen, und neu gezeichnet, wenn sich sein Fortschritt ändert.
 * 2026-10-27 — nur der des JETZIGEN Halters: wechselt er (jemand stellt sich vor, eine andere Person wird
 * gewählt), ist es `null`, bis der neue geladen ist. Vorher galt so lange der alte weiter, und die ersten
 * Antworten gingen an ihn (im Browser statt an den Kurs).
 * 2026-12-20 — `askArea`: wohin, wenn es erst nachgesehen werden muss (in welcher Klasse jemand mit dieser Baza lernt): der Fortschritt
 * wartet nicht darauf, nur das Senden (`Learner.aim`).
 * 2026-12-26 — in a home and its addition shown as one (`lib.parts`): one learner of both (`worlds/joinedLearner.ts`), each half with its own target.
 */
export function useLearner(lib: CogitaLibrary | null, holder: Holder | null, override?: string | null, askArea?: (from: From) => Promise<string | null>): { learner: Learner | null; tick: number; failed: string | null; loading: LearnerLoading | null; retry: () => void } {
  const [held, setHeld] = useState<{ key: string; both: CogitaLibrary | null; learner: Learner } | null>(null);
  const [tick, setTick] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  /* 2026-11-05 — solange die eigenen Fortschritte laden: wie weit (der Kreis über dem Krajobraz). */
  const [loading, setLoading] = useState<LearnerLoading | null>(null);
  /* 2026-12-19 — the world's loading layer („Spróbuj ponownie"): the same load once more. */
  const [attempt, setAttempt] = useState(0);
  const retry = useCallback(() => { setFailed(null); setAttempt((n) => n + 1); }, []);
  const key = holder === null ? '' : holder.kind === 'role' ? holder.roleId : holder.kind === 'seat' ? holder.seatId : holder.id;
  /* 2026-12-26 (4d) — a world that was cut or joined while it is open: its learner anew, with what he won before (`worlds/cut`). */
  const came = fromSign(lib) + (lib?.parts === undefined ? '' : fromSign(lib.parts.home) + fromSign(lib.parts.addition));
  const whose = `${lib?.libraryId ?? ''}|${key}|${override ?? ''}|${came}`;
  const both = lib?.parts === undefined ? null : lib;
  const asking = useRef(askArea);
  asking.current = askArea;
  useEffect(() => {
    if (lib === null || holder === null) { setHeld(null); setLoading(null); return undefined; }
    let alive = true;
    setLoading({ done: 0, total: null });
    let off = () => undefined as void;
    void (async () => {
      try {
        const parts = lib.parts;
        const joined = parts === undefined ? null : new (await import('./worlds/joinedLearner')).JoinedLearner(parts, holder);
        if (!alive) return;
        const made = joined ?? new Learner(lib.libraryId, holder, null);
        if (joined === null) await along(made, lib);
        if (!alive) return;
        const ask = asking.current;
        const where = async (from: From) => targetFor(parts?.addition ?? lib, holder, ask === undefined ? override : await ask(from) ?? override, from);
        if (parts !== undefined && joined !== null) {
          const there = async (from: From) => targetFor(parts.home, holder, parts.homeWrites === true ? undefined : await (await import('./worlds/leadOn')).classFor(parts.home, from), from);
          joined.aimHome(there('service'), holder.kind === 'role' ? there('kept') : undefined).catch((e: unknown) => {
            if (alive) { setHeld(null); setFailed(e instanceof Error ? e.message : t('cogitaData.holders.loadFailed')); setLoading(null); }
          });
        }
        made.aim(where('service'), holder.kind === 'role' ? where('kept') : undefined).catch((e: unknown) => {
          if (alive) { setHeld(null); setFailed(e instanceof Error ? e.message : t('cogitaData.holders.loadFailed')); setLoading(null); }
        });
        let last = 0;
        made.onLoad = (done, total) => { const now = Date.now(); if (!alive || (now - last < 120 && done !== total)) return; last = now; setLoading({ done, total }); };
        off = made.subscribe(() => setTick((n) => n + 1));
        await made.load();
        made.onLoad = undefined;
        if (alive) { setHeld({ key: whose, both, learner: made }); setFailed(null); setLoading(null); }
      } catch (e) {
        if (alive) { setFailed(e instanceof Error ? e.message : t('cogitaData.holders.loadFailed')); setLoading(null); }
      }
    })();
    return () => { alive = false; off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib?.libraryId, both, key, override, attempt, came]);
  const learner = held !== null && held.key === whose && held.both === both ? held.learner : null;
  /* 2026-11-04 (Prompt 15) — was die Baza für alle einstellt (die Abstände), immer der jetzige Stand ihrer Ustawienia. */
  if (learner !== null && lib !== null) learner.areaSpacing = lib.settings().spacing;
  useEffect(() => {
    if (learner === null) return undefined;
    const online = () => { void learner.flush().catch(() => undefined); };
    window.addEventListener('online', online);
    const leave = () => { void learner.flush(true).catch(() => undefined); };
    window.addEventListener('pagehide', leave);
    return () => { window.removeEventListener('online', online); window.removeEventListener('pagehide', leave); void learner.flush().catch(() => undefined); };
  }, [learner]);
  return useMemo(() => ({ learner, tick, failed, loading, retry }), [learner, tick, failed, loading, retry]);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  personal = null;
});
