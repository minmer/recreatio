/**
 * GETTING BACK INTO AN ACCOUNT, THE PART THAT KNOWS KEYS (0174). Everything secret happens here; the service only stores and keeps the time.
 *
 *   master key ── sealed under a random R ──► the box (service)
 *   R ── any two parts give it back ──► each part sealed for ONE helper
 *   new device ── fresh pair of keys ──► sixteen digits computed from its public key; a helper TYPES them, and their browser computes them again
 *   helper opens their part and seals it anew for that device; only the device ever holds the box and two parts
 */
import { argon2idBytes, call, masterKeyFor, newPasswordFor, passwordProof, settleSession, WorkspaceError, type Who } from '../core/session';
import {
  aad, derive, deriveRoleReadKey, Field, fromBase64Url, hmacSha256, KEY_SIZE, newSeatPairs, open, openText, sameBytes, seal, sealText, sha256Bytes, signCanonical, toBase64Url,
  unwrapKeyP256, wrapKeyP256, type Aad
} from '../core/crypto';
import { I, O, S } from '../core/canonical';
import { newId } from '../core/ids';
import { t } from '../core/i18n';
import { combine, split } from './shamir';
import type { RecordLine } from './record';

export const HELPERS_AT_LEAST = 3;
export const DIGITS = 16;
export const WAIT = { least: 7, most: 30, first: 7 } as const;

export interface OpenRequest { readonly id: string; readonly byHelperId: string; readonly askedAt: string; readonly effectiveAt: string; readonly agreed: readonly string[]; readonly needed: number }
export interface HelperRow {
  readonly id: string; readonly labelSealed: string; readonly invitedAt: string; readonly acceptedAt: string | null; readonly publicKey: string | null; readonly mac: string | null;
  readonly active: boolean; readonly gone: boolean;
}
export interface HelpingRow {
  readonly helperId: string; readonly personId: string; readonly setId: string | null; readonly active: boolean; readonly waitDays: number | null; readonly privateSealed: string | null; readonly shareSealed: string | null;
  readonly cardSealed: string | null; readonly request: OpenRequest | null; readonly record: readonly RecordLine[];
}
export interface RecoveryState {
  readonly personId: string;
  readonly set: { readonly id: string; readonly waitDays: number; readonly createdAt: string } | null;
  readonly helpers: readonly HelperRow[];
  readonly sameGroup: readonly (readonly [string, string])[];
  readonly request: OpenRequest | null;
  readonly record: readonly RecordLine[];
  readonly helping: readonly HelpingRow[];
}

export const loadRecovery = (): Promise<RecoveryState> => call<RecoveryState>('/recovery');

const post = <T>(path: string, body: unknown): Promise<T> => call<T>(path, { method: 'POST', body: JSON.stringify(body) });

/* -- The names of sealed things ------------------------------------------------------------------------------------------- */

const boxAad = (personId: string, setId: string): Aad => aad('recovery', 'box', `${personId}/${setId}`, Field.RecoveryBox, 1);
/** A part is bound to the set and the helper by its name, and to the person by what the card vouches for (`cardMac`). */
const partAad = (setId: string, helperId: string): Aad => aad('recovery', 'part', `${setId}/${helperId}`, Field.RecoveryPart, 1);
const deviceAad = (number: string, helperId: string): Aad => aad('recovery', 'device', `${number}/${helperId}`, Field.RecoveryPart, 1);
const cardAad = (setId: string, helperId: string): Aad => aad('recovery', 'card', `${setId}/${helperId}`, Field.RecoveryCard, 1);
const labelAad = (helperId: string): Aad => aad('recovery', 'helper', helperId, Field.RecoveryLabel, 1);
const fromAad = (helperId: string): Aad => aad('recovery', 'invite', helperId, Field.RecoveryLabel, 1);
const ownKeyAad = (helperId: string): Aad => aad('recovery', 'helper', helperId, Field.RecoveryHelperKey, 1);

async function ownKey(who: Who): Promise<Uint8Array> {
  const master = await masterKeyFor(who);
  if (master === null) throw new WorkspaceError(t('recovery.err.noKey'));
  try { return await derive(master, 'recreatio:v1:recovery', KEY_SIZE); } finally { master.fill(0); }
}

const utf8 = new TextEncoder();
const textOf = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/* -- Inviting and accepting ---------------------------------------------------------------------------------------------- */

/** From the secret of the link: what the service may see of it, what seals the name, what vouches for the key of the helper. */
async function linkKeys(secret: Uint8Array) {
  const [token, names, vouch, bond] = await Promise.all(['token', 'names', 'vouch', 'bond'].map((what) => derive(secret, `recreatio:v1:recovery-link:${what}`, KEY_SIZE)));
  return { token, names, vouch, bond };
}

const vouchFor = (key: Uint8Array, helperId: string, publicKey: string): Promise<Uint8Array> => hmacSha256(key, utf8.encode(`recovery-helper|1|${helperId}|${publicKey}`));

/**
 * WHOM AM I HELPING? The service could show a helper the name of somebody else above this part. So at accepting the helper keeps, sealed for themselves
 * together with their private key, the name that stood in the link and a key from its secret ("bond"); the card then carries a proof made with the bond over
 * the person, the set, this helper and this very part. Without it the helper's browser shows no name and gives no part.
 */
interface Held { readonly key: string; readonly bond: string; readonly person: string }
const cardMac = async (bond: Uint8Array, personId: string, setId: string, helperId: string, share: Uint8Array, card: Omit<Card, 'mac'>): Promise<Uint8Array> =>
  hmacSha256(bond, utf8.encode(['recovery-card', 1, personId, setId, helperId, toBase64Url(await sha256Bytes(share)), JSON.stringify([card.person, Object.entries(card.helpers)])].join('|')));

/** The secrets of the links stay with the label, sealed for the person alone: the browser needs them to check who really accepted. */
interface Label { readonly name: string; readonly secret: string }

export async function invite(who: Who, name: string, from: string): Promise<{ readonly id: string; readonly secret: string }> {
  const key = await ownKey(who), id = newId(), secret = crypto.getRandomValues(new Uint8Array(KEY_SIZE)), keys = await linkKeys(secret);
  const label: Label = { name, secret: toBase64Url(secret) };
  await post('/recovery/helper', {
    id, tokenSha256: toBase64Url(await sha256Bytes(keys.token)), labelSealed: toBase64Url(await sealText(key, labelAad(id), JSON.stringify(label))),
    fromSealed: toBase64Url(await sealText(keys.names, fromAad(id), from))
  });
  return { id, secret: toBase64Url(secret) };
}

export interface Helper { readonly row: HelperRow; readonly name: string; readonly secret: string; /** accepted, and the key is really theirs */ readonly genuine: boolean }

export async function openHelpers(who: Who, rows: readonly HelperRow[]): Promise<readonly Helper[]> {
  const key = await ownKey(who);
  return Promise.all(rows.map(async (row) => {
    const label = JSON.parse(await openText(key, labelAad(row.id), fromBase64Url(row.labelSealed))) as Label;
    const genuine = row.publicKey !== null && row.mac !== null
      && sameBytes(fromBase64Url(row.mac), await vouchFor((await linkKeys(fromBase64Url(label.secret))).vouch, row.id, row.publicKey));
    return { row, name: label.name, secret: label.secret, genuine };
  }));
}

export async function showInvite(secret: string): Promise<{ readonly id: string; readonly from: string; readonly mine: boolean; readonly ownKeys: boolean }> {
  const keys = await linkKeys(fromBase64Url(secret));
  const got = await post<{ id: string; fromSealed: string; mine: boolean; ownKeys: boolean }>('/recovery/invite', { token: toBase64Url(keys.token) });
  return { id: got.id, mine: got.mine, ownKeys: got.ownKeys, from: await openText(keys.names, fromAad(got.id), fromBase64Url(got.fromSealed)) };
}

export async function acceptInvite(who: Who, secret: string): Promise<void> {
  const keys = await linkKeys(fromBase64Url(secret)), key = await ownKey(who);
  const { id, from } = await showInvite(secret);
  const pair = await newSeatPairs(), publicKey = toBase64Url(pair.wrapPublicKey);
  const held: Held = { key: toBase64Url(pair.wrapPrivateKey), bond: toBase64Url(keys.bond), person: from };
  await post('/recovery/invite/accept', {
    token: toBase64Url(keys.token), publicKey, mac: toBase64Url(await vouchFor(keys.vouch, id, publicKey)),
    privateSealed: toBase64Url(await sealText(key, ownKeyAad(id), JSON.stringify(held)))
  });
}

/* -- The box and the parts ------------------------------------------------------------------------------------------------- */

interface Card { readonly person: string; readonly helpers: Readonly<Record<string, string>>; readonly mac: string }

/** Makes everything anew: a new R, a new box, new parts. Whatever older helpers still hold opens nothing any more. */
export async function chooseHelpers(who: Who, chosen: readonly Helper[], waitDays: number, me: string, password: string): Promise<void> {
  if (chosen.length < HELPERS_AT_LEAST || chosen.some((one) => !one.genuine || one.row.gone)) throw new WorkspaceError(t('recovery.err.three'));
  const proof = await passwordProof(who, password), master = await masterKeyFor(who);
  if (master === null) throw new WorkspaceError(t('recovery.err.noKey'));
  const r = crypto.getRandomValues(new Uint8Array(KEY_SIZE)), setId = newId();
  try {
    const box = await seal(r, boxAad(who.accountId, setId), master);
    const parts = split(r, chosen.map((_, i) => i + 1));
    const card = { person: me, helpers: Object.fromEntries(chosen.map((one) => [one.row.id, one.name])) };
    const helpers = await Promise.all(chosen.map(async (one, i) => {
      const spki = fromBase64Url(one.row.publicKey!), id = one.row.id;
      const share = await wrapKeyP256(spki, partAad(setId, id), new Uint8Array([parts[i].place, ...parts[i].bytes]));
      const mac = toBase64Url(await cardMac((await linkKeys(fromBase64Url(one.secret))).bond, who.accountId, setId, id, share, card));
      return { id, place: parts[i].place, shareSealed: toBase64Url(share), cardSealed: toBase64Url(await wrapKeyP256(spki, cardAad(setId, id), utf8.encode(JSON.stringify({ ...card, mac } satisfies Card)))) };
    }));
    /* Proved before anything is sent: two parts really open the box, and what comes out is the master key. */
    const back = await open(combine([parts[0], parts[parts.length - 1]]), boxAad(who.accountId, setId), box);
    if (!sameBytes(back, master)) throw new WorkspaceError(t('recovery.err.proof'));
    back.fill(0);
    for (const part of parts) part.bytes.fill(0);
    await post('/recovery/set', { id: setId, waitDays, boxSealed: toBase64Url(box), helpers, ...proof });
  } finally { master.fill(0); r.fill(0); }
}

export const dropHelper = (id: string): Promise<unknown> => post(`/recovery/helper/${encodeURIComponent(id)}/drop`, {});
export const endHelpers = async (who: Who, password: string): Promise<unknown> => post('/recovery/end', await passwordProof(who, password));
/** `late`: the other device had already been given what opens the key. */
export const objectTo = (id: string): Promise<{ readonly late?: boolean }> => post(`/recovery/request/${encodeURIComponent(id)}/object`, {});
export const leaveHelping = (helperId: string): Promise<unknown> => post(`/recovery/helping/${encodeURIComponent(helperId)}/leave`, {});

/* -- The sixteen digits ------------------------------------------------------------------------------------------------------ */

/**
 * Sixteen digits from a public key, slowly on purpose (the same Argon2id as a password): nobody, the service included, finds a second key with the same
 * digits. So typing them IS the comparison.
 */
export async function digitsOf(publicKey: Uint8Array): Promise<string> {
  const bytes = await argon2idBytes(toBase64Url(publicKey), (await sha256Bytes(utf8.encode('recreatio:v1:recovery-digits'))).slice(0, 16));
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return (n % 10_000_000_000_000_000n).toString().padStart(DIGITS, '0');
}

export const cleanDigits = (typed: string): string => typed.replace(/\D/g, '');

/* -- A helper asks or agrees -------------------------------------------------------------------------------------------------- */

async function heldOf(who: Who, row: HelpingRow): Promise<Held> {
  if (row.privateSealed === null) throw new WorkspaceError(t('recovery.err.noKey'));
  return JSON.parse(await openText(await ownKey(who), ownKeyAad(row.helperId), fromBase64Url(row.privateSealed))) as Held;
}

/** Whom I help, as the link said it, and the other helpers. `true`: this part really is the one this person made for me. */
export async function openCard(who: Who, row: HelpingRow): Promise<{ readonly person: string; readonly helpers: Readonly<Record<string, string>>; readonly genuine: boolean }> {
  const held = await heldOf(who, row);
  if (row.cardSealed === null || row.setId === null || row.shareSealed === null) return { person: held.person, helpers: {}, genuine: false };
  try {
    const card = JSON.parse(textOf(await unwrapKeyP256(fromBase64Url(held.key), cardAad(row.setId, row.helperId), fromBase64Url(row.cardSealed)))) as Card;
    const genuine = sameBytes(fromBase64Url(card.mac), await cardMac(fromBase64Url(held.bond), row.personId, row.setId, row.helperId, fromBase64Url(row.shareSealed), card));
    return { person: held.person, helpers: genuine ? card.helpers : {}, genuine };
  } catch { return { person: held.person, helpers: {}, genuine: false }; }
}

async function partFor(who: Who, row: HelpingRow, number: string): Promise<string> {
  const { publicKey } = await call<{ publicKey: string }>(`/recovery/device/${encodeURIComponent(number)}`);
  const spki = fromBase64Url(publicKey);
  if (await digitsOf(spki) !== number) throw new WorkspaceError(t('recovery.err.digits'));
  if (row.shareSealed === null || row.setId === null) throw new WorkspaceError(t('recovery.err.noKey'));
  if (!(await openCard(who, row)).genuine) throw new WorkspaceError(t('recovery.err.notTheirs'));
  const part = await unwrapKeyP256(fromBase64Url((await heldOf(who, row)).key), partAad(row.setId, row.helperId), fromBase64Url(row.shareSealed));
  try { return toBase64Url(await wrapKeyP256(spki, deviceAad(number, row.helperId), part)); } finally { part.fill(0); }
}

/** With the own password: an open browser of a helper must not be enough. */
const proved = async (who: Who, password: string) => ({ signInKeyBase64Url: ((await passwordProof(who, password)) as { readonly signInKeyBase64Url?: string }).signInKeyBase64Url });

export async function askFor(who: Who, row: HelpingRow, number: string, password: string): Promise<void> {
  await post('/recovery/request', { helperId: row.helperId, number, forDevice: await partFor(who, row, number), ...await proved(who, password) });
}

export async function agreeTo(who: Who, row: HelpingRow, number: string, password: string): Promise<void> {
  if (row.request === null) throw new WorkspaceError(t('recovery.err.noKey'));
  await post(`/recovery/request/${encodeURIComponent(row.request.id)}/agree`, { number, forDevice: await partFor(who, row, number), ...await proved(who, password) });
}

export const withdraw = (requestId: string): Promise<unknown> => post(`/recovery/request/${encodeURIComponent(requestId)}/withdraw`, {});

/* -- The new device --------------------------------------------------------------------------------------------------------------- */

export interface NewDevice { readonly number: string; readonly secret: string; readonly privateKey: string; readonly publicKey: string }

const DEVICE = 'recreatio:recovery-device';

/** It has to last through the waiting time, so it lies on the device. Alone it opens nothing: two helpers have to seal their parts for it first. */
export function keptDevice(): NewDevice | null {
  try {
    const raw = JSON.parse(localStorage.getItem(DEVICE) ?? 'null') as NewDevice | null;
    return raw !== null && raw.number.length === DIGITS && typeof raw.secret === 'string' && typeof raw.privateKey === 'string' && typeof raw.publicKey === 'string' ? raw : null;
  } catch { return null; }
}
export const forgetDevice = (): void => { try { localStorage.removeItem(DEVICE); } catch { /* nothing was kept */ } };

export async function makeDevice(): Promise<NewDevice> {
  const pair = await newSeatPairs(), secret = crypto.getRandomValues(new Uint8Array(KEY_SIZE)), number = await digitsOf(pair.wrapPublicKey);
  const device: NewDevice = { number, secret: toBase64Url(secret), privateKey: toBase64Url(pair.wrapPrivateKey), publicKey: toBase64Url(pair.wrapPublicKey) };
  /* Kept first: a device that cannot keep it would wait a week for nothing. */
  try { localStorage.setItem(DEVICE, JSON.stringify(device)); } catch { throw new WorkspaceError(t('recovery.err.keepsNothing')); }
  await post('/recovery/device', { number, publicKey: device.publicKey, secretSha256: toBase64Url(await sha256Bytes(secret)) });
  return device;
}

export interface DeviceState {
  readonly state: 'new' | 'expired' | 'asked' | 'waiting' | 'ready' | 'objected' | 'used' | 'ended';
  readonly effectiveAt?: string; readonly agreed?: number; readonly needed?: number;
  readonly requestId?: string; readonly setId?: string; readonly accountId?: string; readonly loginId?: string; readonly rootRoleId?: string;
  readonly signPrivateSealed?: string; readonly boxSealed?: string; readonly parts?: readonly { readonly helperId: string; readonly place: number; readonly forDevice: string }[];
}

/** Gives up on this device: its request ends, so that another device can begin. Only then the device forgets. */
export const giveUp = async (device: NewDevice): Promise<void> => { await post('/recovery/device/cancel', { number: device.number, secret: device.secret }); forgetDevice(); };

export const deviceState = (device: NewDevice): Promise<DeviceState> => post<DeviceState>('/recovery/device/state', { number: device.number, secret: device.secret });

const hex = (bytes: Uint8Array): string => Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');

/** Two parts that open the box. A wrong part shows only here; with more than two helpers every pair is tried before giving up. */
async function masterFrom(device: NewDevice, said: DeviceState): Promise<Uint8Array> {
  const parts = [];
  for (const one of said.parts ?? []) {
    try {
      const bytes = await unwrapKeyP256(fromBase64Url(device.privateKey), deviceAad(device.number, one.helperId), fromBase64Url(one.forDevice));
      if (bytes.length === KEY_SIZE + 1) parts.push({ place: bytes[0], bytes: bytes.slice(1) });
    } catch { /* not sealed for this device: the others may do */ }
  }
  for (let i = 0; i < parts.length; i += 1) for (let j = i + 1; j < parts.length; j += 1) {
    if (parts[i].place === parts[j].place) continue;
    const r = combine([parts[i], parts[j]]);
    try { return await open(r, boxAad(said.accountId!, said.setId!), fromBase64Url(said.boxSealed!)); } catch { /* a wrong part */ } finally { r.fill(0); }
  }
  throw new WorkspaceError(t('recovery.err.parts'));
}

/* After coming back: choose helpers again, renew links. Shown until it is put away. */
const BACK_IN = 'recreatio:recovery-back-in';
export const cameBackIn = (accountId: string): boolean => { try { return localStorage.getItem(BACK_IN) === accountId; } catch { return false; } };
export const forgetBackIn = (): void => { try { localStorage.removeItem(BACK_IN); } catch { /* nothing was kept */ } };

/** What the new device signs; the service builds the same from what it stored and from what it was sent (`FinishStatement`). */
export async function finishStatement(requestId: string, accountId: string, devicePublic: string, body: Awaited<ReturnType<typeof newPasswordFor>>['body']) {
  const print = async (text: string) => S(hex(await sha256Bytes(fromBase64Url(text))));
  return O({
    accountId: S(accountId), device: await print(devicePublic), kind: S('recovery-finish'), master: await print(body.ownMasterSealedBase64Url),
    requestId: S(requestId), salt: S(hex(fromBase64Url(body.ownSaltBase64Url))), signIn: await print(body.signInKeyBase64Url), v: I(1)
  });
}

/** Puts the key together, proves it, sets the new password; afterwards this device is signed in. */
export async function finishRecovery(device: NewDevice, said: DeviceState, password: string): Promise<Who> {
  const master = await masterFrom(device, said);
  try {
    const signPrivate = await open(await deriveRoleReadKey(master, said.rootRoleId!), aad('kernel', 'role', said.rootRoleId!, Field.RoleSignPrivate, 1), fromBase64Url(said.signPrivateSealed!));
    const fresh = await newPasswordFor(said.accountId!, master, password);
    const signature = await signCanonical(signPrivate, await finishStatement(said.requestId!, said.accountId!, device.publicKey, fresh.body));
    signPrivate.fill(0);
    const who = await post<Who>('/recovery/device/finish', { number: device.number, secret: device.secret, requestId: said.requestId, ...fresh.body, signature: toBase64Url(signature) });
    forgetDevice();
    try { localStorage.setItem(BACK_IN, who.accountId); } catch { /* then without the reminder */ }
    return await settleSession(who, fresh.held);
  } finally { master.fill(0); }
}
