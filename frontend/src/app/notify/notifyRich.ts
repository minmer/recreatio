/**
 * WAS IN DER MELDUNG STEHT (0076) — geöffnet auf DIESEM Gerät, nie bei Firebase.
 *
 * Firebase bringt nur „sieh nach" (0075). Danach holt das Telefon die neuen
 * Nachrichten, Anmeldungen und Links VERSIEGELT über die eigene Verbindung
 * und öffnet sie hier — mit den Schlüsseln, die ohnehin auf dem Gerät liegen
 * (Klucz: Zachowany, im Android Keystore). Eine Antwort aus der Meldung wird
 * hier versiegelt und von der eigenen Rolle unterschrieben, genau wie in der
 * Rozmowa. Weder Firebase noch der Dienst sehen je einen Klartext.
 *
 * <b>Zwei Orte rufen das</b>: die Seite, wenn die App vorn ist (`notify.ts`),
 * und der Läufer im Hintergrund (`runner.ts` in einer unsichtbaren WebView,
 * RunnerHost.java). Was herauskommt, zeigt das Telefon (Notices.java): ein
 * Gespräch mit Antwortfeld, eine Liste der Anmeldungen, wer über einen Link
 * kam, Erinnerungen an Aufgaben mit „Zrobione".
 *
 * <b>Ohne offenen Schlüssel</b> (strenge Betriebsart, abgelaufene Sitzung)
 * kommt `locked` zurück — dann meldet das Telefon wie bisher nur Zahlen.
 */

import { forgetOnLeaving } from '../core/leaving';
import { loadAreas } from '../areas/area';
import { openDigest } from './digestNames';
import {
  areaKeys, chatKeysOf, deliverSeatKeys, keyHolderOf, loadAreaNames, loadChat, loadMessages, markRead, openMessage, openNames, sendMessage,
  type ChatDetail, type Opened, type SealedMessage
} from '../chat/chat';
import { fullNameOf, loadFields } from '../forms/form';
import { loadRegistrations, openSubmission, type Submission } from '../forms/submissions';
import { loadIntake, openIntakeKey } from '../forms/intake';
import type { Ring, SealedRole } from '../core/keys';
import { loadLinks } from '../links/linkAccess';
import type { Digest, DigestChat, DigestForm } from './notify';
import { handOverRoleKeys, loadFormMembers } from '../roles/memberRole';
import { loadModules } from '../modules/module';
import { clearStuck, keepStuck, noteStuck } from './waitingKeys';
import { applyVirtualArea, loadVirtualPlan } from '../forms/virtualAreas';
import { noteRenewal, renewArea } from '../areas/renew';
import { keysFor } from '../core/ringOf';
import { authorText, chooseSpeaker, messageAuthor, speakersOf, throughRole } from '../chat/chatAuthor';
import type { RoleEdge } from '../roles/roles';
import { myRoleNames } from '../roles/roleNames';
import { formNewsPath, viewPath } from '../routes';
import { t } from '../core/i18n';
import { call, type Who, WorkspaceError } from '../core/session';
import { loadTasks, markDone, openTasks, upcomingReminders, type ReminderKind } from '../calendar/tasks';

/* -- Was das Telefon bekommt --------------------------------------------------- */

/** Eine Zeile im Gespräch. */
export interface NoticeLine {
  readonly id: string;
  readonly author: string;
  readonly text: string;
  readonly at: string;
  /** Dieselbe Zeit in Millisekunden — das Telefon (API 24) rechnet ohne java.time. */
  readonly ms: number;
  readonly mine: boolean;
}

/** Eine Rozmowa mit Ungelesenem — als Gespräch in der Meldung. */
export interface Conversation {
  readonly chatId: string;
  readonly title: string;
  /** Mehr als zwei Menschen: der Name steht an jeder Zeile. */
  readonly group: boolean;
  readonly unread: number;
  readonly lastMessageAt: string | null;
  /** Das Telefon zeigt schon genau diesen Stand — nichts geöffnet, nichts zu ändern. */
  readonly unchanged: boolean;
  readonly lines: readonly NoticeLine[];
  readonly open: string;
  /** Ein Antwortfeld — nur, wo ich schreiben darf und der Läufer die Schlüssel öffnen kann. */
  readonly canReply: boolean;
}

export interface FormNews {
  readonly moduleId: string;
  readonly name: string;
  readonly count: number;
  readonly unchanged: boolean;
  /** Die neuesten Einsendungen; `who`: der Name aus den Antworten, `null`, wenn er nicht aufgeht. */
  readonly entries: readonly { readonly id: string; readonly who: string | null; readonly at: string; readonly ms: number }[];
  readonly open: string;
}

export interface LinkNews {
  readonly count: number;
  readonly unchanged: boolean;
  readonly joined: readonly {
    readonly key: string;
    readonly name: string | null;
    readonly label: string | null;
    readonly area: string | null;
    readonly at: string;
    readonly ms: number;
  }[];
  readonly open: string;
}

/** Eine Erinnerung für den Wecker des Telefons. */
export interface ReminderNotice {
  readonly tag: string;
  readonly title: string;
  readonly body: string;
  readonly at: string;
  readonly ms: number;
  readonly open: string;
  readonly taskId: string;
  /** Das Vorkommen für „Zrobione" — `null` bei „nach Ablauf" (dort gibt es keines). */
  readonly occurrenceAt: string | null;
}

export interface News {
  readonly state: 'open' | 'locked';
  /** Warum zu: keine Sitzung, oder der Schlüssel liegt nicht auf diesem Gerät. */
  readonly reason?: 'session' | 'key';
  readonly conversations: readonly Conversation[];
  readonly forms: readonly FormNews[];
  readonly links: LinkNews | null;
  /** `null`: diesmal nicht neu geplant. */
  readonly reminders: readonly ReminderNotice[] | null;
}

export interface GatherOptions {
  /** Seit wann Anmeldungen und Links als neu gelten. */
  readonly since: string;
  /** Was das Telefon schon zeigt: Rozmowa → Zeit ihrer letzten Nachricht. */
  readonly shown?: Readonly<Record<string, string>>;
  readonly formsShown?: Readonly<Record<string, number>>;
  readonly linksShown?: number;
  /** Die offene Rozmowa (Seite vorn) — sie meldet sich nicht. */
  readonly skipChat?: string | null;
  /** Erinnerungen neu planen? */
  readonly reminders?: boolean;
  /** Kann der Läufer antworten (Schlüssel auf dem Gerät)? Sonst kein Antwortfeld. */
  readonly replyable?: boolean;
  readonly settings: { readonly chats: boolean; readonly forms: boolean; readonly links: boolean; readonly reminders: boolean };
}

/* -- Rein, und deshalb geprüft (app-platform-check.mjs) ------------------------- */

/** Höchstens so viele Zeilen je Gespräch — Android zeigt ohnehin nicht mehr. */
export const MAX_LINES = 8;
/** Höchstens so viele Rozmowy auf einmal. */
export const MAX_CHATS = 8;

const clip = (text: string, max: number): string => (text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`); // i18n-ignore

/** Eine Nachricht als Zeile: Text, sonst was angehängt ist; „Przekazane" davor. */
export function lineText(opened: Opened | null): string {
  if (opened === null) return t('notify.line.cannotOpen');
  const text = opened.text.replace(/\s+/g, ' ').trim();
  const files = opened.attachments ?? [];
  let out = text;
  if (out === '' && files.length > 0) {
    const first = files[0];
    const what = first.type.startsWith('image/') ? t('notify.line.photo')
      : first.type.startsWith('audio/') ? t('notify.line.voice')
      : first.type.startsWith('video/') ? t('notify.line.video')
      : t('notify.line.file', { name: first.name });
    out = files.length > 1 ? `${what} (+${files.length - 1})` : what;
  } else if (files.length > 0) {
    out = t('notify.line.withFiles', { text: out, count: files.length });
  }
  if (out === '') out = t('notify.line.empty');
  return clip(opened.forwarded === true ? t('notify.line.forwarded', { text: out }) : out, 600);
}

/** Wer in einer Rozmowa spricht: zuerst eine Person, dann eine Rolle — wie die Rozmowa selbst. */
export function pickSpeaker(writers: readonly string[], maySign: (roleId: string) => boolean, kindOf: (roleId: string) => string | undefined): string | null {
  const speakers = writers.filter(maySign);
  return speakers.find((id) => kindOf(id) === 'person') ?? speakers[0] ?? null;
}

/** Die ungelesenen fremden Nachrichten, die neuesten zuletzt — höchstens `MAX_LINES`. */
export function unreadOf(
  messages: readonly SealedMessage[], readAt: string | null, mine: (roleId: string) => boolean, unread: number
): SealedMessage[] {
  const after = readAt === null ? null : Date.parse(readAt);
  /* 0095 — meine: die Rolle UND die Person; ein anderer aus derselben Gruppe schreibt nicht als ich. */
  const theirs = messages.filter((m) => m.deletedAt === null
    && !(m.authorRoleId !== null && mine(m.authorRoleId) && (m.authorPersonId == null || mine(m.authorPersonId)))
    && (after === null || Date.parse(m.createdAt) > after));
  const wanted = Math.max(1, Math.min(MAX_LINES, after === null ? unread : theirs.length));
  return theirs.slice(-wanted);
}

/** Wie das Gespräch heisst: die andere Person, der Mensch vom Formular, sonst der Bereich. */
export function conversationTitle(
  chat: Pick<ChatDetail, 'kind' | 'members' | 'seats'>, row: Pick<DigestChat, 'areaName' | 'seatName'>,
  names: ReadonlyMap<string, string>, mine: (roleId: string) => boolean
): string {
  if (chat.kind === 'self') return t('notify.chat.self');
  if (chat.kind === 'seat') return t('notify.chat.seat', { name: row.seatName ?? chat.seats[0]?.name ?? t('notify.chat.formPerson') });
  if (chat.kind === 'direct') {
    const other = chat.members.find((m) => !mine(m.roleId));
    const name = other === undefined ? undefined : names.get(other.roleId);
    if (name !== undefined && name.trim() !== '') return name;
  }
  /* 0080 — der Kanał steht neben der Rozmowa desselben Bereichs. */
  return chat.kind === 'channel' ? t('notify.chat.channel', { name: row.areaName }) : row.areaName;
}

/* -- Öffnen --------------------------------------------------------------------- */

interface Opener {
  readonly who: Who;
  readonly ring: Ring;
  readonly roles: readonly SealedRole[];
  /** 0095 — wer welche Rolle hält: welche Person durch welche Rolle spricht. */
  readonly edges: readonly RoleEdge[];
}

/** Schlüsselbund und Rollen — oder warum nicht. */
async function opener(who: Who | null): Promise<Opener | 'session' | 'key'> {
  if (who === null) return 'session';
  const { ring, graph } = await keysFor(who);
  if (ring === null) return 'key';
  return { who, ring, roles: graph.roles.filter((r) => r.kind !== 'account' && ring.has(r.id)), edges: graph.edges };
}

/**
 * 0081 — WER AUF SEINEN SCHLÜSSEL WARTET, bekommt ihn von dieser App: die
 * Glocke nennt die Rozmowy (`waiting`), der Schlüsselbund dieses Geräts
 * verpackt ihn. Ohne offenen Schlüsselbund geschieht nichts — beim nächsten Mal.
 */
export async function handOverWaiting(who: Who, chatIds: readonly string[]): Promise<number> {
  keepStuck('chat:', chatIds);
  if (chatIds.length === 0) return 0;
  const me = await opener(who);
  if (me === 'session' || me === 'key') {
    noteLocked();
    return 0;
  }
  clearStuck('locked');
  let done = 0;
  for (const chatId of chatIds) done += await handOverChat(me.ring, chatId);
  return done;
}

const noteLocked = (): void => noteStuck({ key: 'locked', name: null, people: null, why: 'locked', href: viewPath('account', 'bezpieczenstwo'), areaId: null });

/** One conversation, and what stayed undone in it. */
async function handOverChat(ring: Ring, chatId: string): Promise<number> {
  let chat: ChatDetail | null = null;
  try {
    chat = await loadChat(chatId);
    const epoch = chat.currentEpoch;
    const pending = chat.seats.filter((seat) => seat.wrapPublicKey !== null && !seat.epochs.includes(epoch)).length;
    const by = keyHolderOf(chat, ring);
    const done = by === undefined ? 0 : await deliverSeatKeys(chat, await areaKeys(ring, chat.areaId), by);
    if (done > 0 || pending === 0) clearStuck(`chat:${chatId}`);
    else noteStuck({ key: `chat:${chatId}`, name: chat.areaName, people: pending, why: by === undefined ? 'noRole' : 'noOpen', href: viewPath('chat', chatId), areaId: chat.areaId });
    return done;
  } catch (e) {
    /* Without the conversation itself there is nothing to name: next time. */
    if (chat !== null) noteStuck({ key: `chat:${chatId}`, name: chat.areaName, people: null, why: 'failed', message: e instanceof WorkspaceError ? e.message : undefined, href: viewPath('chat', chatId), areaId: chat.areaId });
    return 0;
  }
}

/**
 * 0091 — WER AUF DEN SCHLÜSSEL SEINER ROLLE WARTET (ein Mensch, der ein
 * Formular mit Rolle eingesandt hat), bekommt ihn ebenso von dieser App: die
 * Glocke nennt die Formulare (`roles.waiting`), der Schlüsselbund verpackt
 * den Rollenschlüssel unter jedem Platzschlüssel, den er öffnen kann.
 */
export async function handOverRoleWaiting(who: Who, moduleIds: readonly string[]): Promise<number> {
  keepStuck('role:', moduleIds);
  if (moduleIds.length === 0) return 0;
  const me = await opener(who);
  if (me === 'session' || me === 'key') {
    noteLocked();
    return 0;
  }
  clearStuck('locked');
  let done = 0;
  for (const moduleId of moduleIds) {
    /* Ging es eben nicht (ein Platz, dessen Schlüssel dieses Gerät nicht öffnet), nicht jede Minute von vorn. */
    if (Date.now() - (roleTried.get(moduleId) ?? 0) < 10 * 60_000) continue;
    const now = await handOverForm(me.ring, moduleId);
    if (now === 0) roleTried.set(moduleId, Date.now()); else roleTried.delete(moduleId);
    done += now;
  }
  return done;
}

const roleTried = new Map<string, number>();

/** One form, and what stayed undone in it. */
async function handOverForm(ring: Ring, moduleId: string): Promise<number> {
  const key = `role:${moduleId}`;
  let done = 0;
  let waiting = 0;
  let why: 'noRole' | 'noOpen' | 'failed' = 'noOpen';
  let message: string | undefined;
  try {
    const state = await loadFormMembers(moduleId);
    waiting = state.roles.reduce((n, role) => n + role.waiting.length, 0);
    if (state.roles.some((role) => role.waiting.length > 0 && !ring.has(role.roleId))) why = 'noRole';
    done = await handOverRoleKeys(ring, moduleId, state);
  } catch (e) {
    why = 'failed';
    message = e instanceof WorkspaceError ? e.message : undefined;
  }
  if (waiting === 0 || done >= waiting) {
    clearStuck(key);
    return done;
  }
  const form = await loadModules().then(({ modules }) => modules.find((m) => m.moduleId === moduleId), () => undefined);
  noteStuck({ key, name: form?.name ?? null, people: waiting - done, why, message, href: formNewsPath(moduleId), areaId: form?.areaId ?? null });
  return done;
}

/**
 * 0120 — OBSZARY OSÓB, DIE NOCH FEHLEN: die Glocke nennt die virtuellen
 * Bereiche (`virtual.waiting`), deren Regel dieses Konto anwenden darf; der
 * Schlüsselbund legt die fehlenden Kleinbereiche an und trägt nach, was eine
 * neue Rolle braucht. Was er nicht kann (ein Platz, den er nicht öffnet),
 * versucht er nicht jede Minute von vorn.
 */
export async function applyVirtualWaiting(who: Who, virtualAreaIds: readonly string[]): Promise<number> {
  if (virtualAreaIds.length === 0) return 0;
  const me = await opener(who);
  if (me === 'session' || me === 'key') return 0;
  let done = 0;
  for (const areaId of virtualAreaIds) {
    if (Date.now() - (virtualTried.get(areaId) ?? 0) < 10 * 60_000) continue;
    const result = await loadVirtualPlan(areaId).then((plan) => applyVirtualArea(me.ring, plan)).catch(() => null);
    const now = result === null ? 0 : result.created + result.mirrored;
    if (now === 0) virtualTried.set(areaId, Date.now()); else virtualTried.delete(areaId);
    done += now;
  }
  return done;
}

const virtualTried = new Map<string, number>();

/**
 * 2026-10-22 — MITGLIEDSCHAFTEN, DIE EIN JAHR ALT SIND: die Glocke nennt die
 * Bereiche (`renewals.waiting`), in denen dieses Konto aufnehmen darf; der
 * Schlüsselbund unterschreibt die Zertifikate neu (`areas/renew.ts`). Was
 * nicht geht, wird nicht jede Minute von vorn versucht.
 */
export async function renewWaiting(who: Who, areaIds: readonly string[]): Promise<number> {
  if (areaIds.length === 0) return 0;
  const me = await opener(who);
  if (me === 'session' || me === 'key') return 0;
  let done = 0;
  for (const areaId of areaIds) {
    if (Date.now() - (renewTried.get(areaId) ?? 0) < 60 * 60_000) continue;
    let now = 0;
    try {
      now = await renewArea(me.ring, areaId);
      noteRenewal(areaId, null);
    } catch (e) {
      noteRenewal(areaId, e instanceof WorkspaceError ? e.message : t('notify.renewFailed'));
    }
    if (now === 0) renewTried.set(areaId, Date.now()); else renewTried.delete(areaId);
    done += now;
  }
  return done;
}

const renewTried = new Map<string, number>();

const locked = (reason: 'session' | 'key'): News => ({ state: 'locked', reason, conversations: [], forms: [], links: null, reminders: null });

async function conversationOf(me: Opener, row: DigestChat, replyable: boolean, shownAt: string | undefined): Promise<Conversation> {
  const open = viewPath('chat', row.chatId);
  if (shownAt !== undefined && shownAt === row.lastMessageAt) {
    return { chatId: row.chatId, title: '', group: false, unread: row.unread, lastMessageAt: row.lastMessageAt, unchanged: true, lines: [], open, canReply: false };
  }

  const chat = await loadChat(row.chatId);
  let held = await areaKeys(me.ring, chat.areaId);
  let talk = await chatKeysOf(chat.chatId, held);
  const { messages } = await loadMessages(chat.chatId);
  if (messages.some((m) => !talk.has(m.epoch))) {
    held = await areaKeys(me.ring, chat.areaId, true);
    talk = await chatKeysOf(chat.chatId, held);
  }
  const names = await openNames(held, chat.areaId, chat.names);
  const mine = (roleId: string) => me.ring.has(roleId);

  const lines: NoticeLine[] = [];
  for (const message of unreadOf(messages, chat.readAt, mine, row.unread)) {
    const opened = await openMessage(talk, message);
    /* 0095 — „Anna Nowak (Rada)": die Person, und die Rolle, durch die sie spricht. */
    const author = authorText(messageAuthor(message, opened, {
      name: (id) => names.get(id),
      seat: (seatId) => chat.seats.find((one) => one.seatId === seatId)
    }));
    lines.push({ id: message.messageId, author, text: lineText(opened), at: message.createdAt, ms: Date.parse(message.createdAt), mine: false });
  }

  const kindOf = (roleId: string) => me.roles.find((r) => r.id === roleId)?.kind;
  return {
    chatId: chat.chatId,
    title: conversationTitle(chat, row, names, mine),
    group: chat.kind === 'area' || chat.kind === 'channel' || chat.kind === 'group',
    unread: row.unread,
    lastMessageAt: row.lastMessageAt,
    unchanged: false,
    lines,
    open,
    canReply: replyable && chat.kind !== 'self' && pickSpeaker(chat.writers, (id) => me.ring.maySign(id), kindOf) !== null
  };
}

/** Die neuen Einsendungen eines Formulars, mit dem Namen aus den Antworten, wo er aufgeht. */
async function formOf(me: Opener, row: DigestForm, since: string, shownCount: number | undefined): Promise<FormNews> {
  const open = formNewsPath(row.moduleId);
  if (shownCount !== undefined && shownCount === row.count) {
    return { moduleId: row.moduleId, name: row.name, count: row.count, unchanged: true, entries: [], open };
  }

  const after = Date.parse(since);
  const { registrations } = await loadRegistrations(row.moduleId);
  const fresh = registrations
    /* 0077 — nur, was ein Mensch eingesandt hat: was die Kanzlei selbst einträgt, ist für sie keine Neuigkeit. */
    .filter((r) => !r.hidden && r.withdrawnAt === null && r.byOffice !== true && Date.parse(r.submittedAt) > after)
    .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt))
    .slice(0, 6);

  let named: (submission: Submission) => Promise<string | null> = async () => null;
  try {
    const { fields } = await loadFields(row.moduleId);
    const keys: { privateKey: Uint8Array; officeKey: Uint8Array | undefined }[] = [];
    for (const areaId of [...new Set(fields.map((f) => f.areaId))]) {
      try {
        const intake = await loadIntake(areaId);
        keys.push({
          privateKey: await openIntakeKey(intake, me.ring),
          officeKey: me.ring.has(intake.sealedForRoleId) ? me.ring.keyOf(intake.sealedForRoleId) : undefined
        });
      } catch {
        // Ein Bereich, dessen Annahme ich nicht öffne — dann fehlen nur seine Antworten.
      }
    }
    named = async (submission) => {
      const values = new Map<string, string>();
      for (const key of keys) {
        for (const [id, value] of await openSubmission(submission, key.privateKey, key.officeKey).catch(() => new Map<string, string>())) values.set(id, value);
      }
      return fullNameOf(fields, (fieldId) => values.get(fieldId));
    };
  } catch {
    // Ohne Fragen kein Name — die Meldung steht trotzdem.
  }

  const entries = [];
  for (const one of fresh) entries.push({ id: one.registrationId, who: await named(one).catch(() => null), at: one.submittedAt, ms: Date.parse(one.submittedAt) });
  return { moduleId: row.moduleId, name: row.name, count: row.count, unchanged: false, entries, open };
}

/** Die Namen der Mitglieder eines Bereichs, geöffnet. */
const loadAreaNamesOpened = async (ring: Ring, areaId: string): Promise<ReadonlyMap<string, string>> =>
  openNames(await areaKeys(ring, areaId), areaId, (await loadAreaNames(areaId)).names);

/** Wer seit `since` über einen meiner Links kam — mit dem Namen, den der Bereich trägt. */
async function linksOf(me: Opener, count: number, since: string, shown: number | undefined): Promise<LinkNews | null> {
  if (count === 0) return null;
  const open = viewPath('areas');
  if (shown !== undefined && shown === count) return { count, unchanged: true, joined: [], open };

  const after = Date.parse(since);
  const { invites } = await loadLinks();
  const fresh = invites.flatMap((invite) => invite.redeemed
    .filter((r) => Date.parse(r.at) > after)
    .map((r) => ({ invite, r })))
    .sort((a, b) => Date.parse(b.r.at) - Date.parse(a.r.at))
    .slice(0, 8);

  const namesOf = new Map<string, Promise<ReadonlyMap<string, string>>>();
  const joined = [];
  for (const { invite, r } of fresh) {
    const area = invite.areas[0] ?? null;
    let name: string | null = null;
    if (area !== null) {
      let found = namesOf.get(area.areaId);
      if (found === undefined) {
        found = loadAreaNamesOpened(me.ring, area.areaId).catch(() => new Map<string, string>());
        namesOf.set(area.areaId, found);
      }
      name = (await found).get(r.roleId) ?? null;
    }
    joined.push({ key: `${invite.invitationId}:${r.roleId}:${r.at}`, name, label: invite.label, area: area?.name ?? null, at: r.at, ms: Date.parse(r.at) });
  }
  return { count, unchanged: false, joined, open };
}

const REMINDER_WORD: Record<ReminderKind, string> = {
  start: 'notify.reminder.start',
  middle: 'notify.reminder.middle',
  end: 'notify.reminder.end'
};

/**
 * DIE ERINNERUNGEN DER NÄCHSTEN SIEBEN TAGE — mit Titel, wenn der Schlüssel
 * offen ist (sonst „Zadanie"; die Zeit stimmt trotzdem).
 */
export async function remindersFor(ring: Ring | null): Promise<ReminderNotice[]> {
  const now = new Date();
  const { tasks } = await loadTasks(new Date(now.getTime() - 86400_000), new Date(now.getTime() + 7 * 86400_000));
  const withReminders = tasks.filter((one) => (one.remind ?? 0) !== 0);
  if (withReminders.length === 0) return [];

  const named = ring === null ? withReminders.map((one) => ({ ...one, title: t('notify.reminder.task'), notes: null })) : await openTasks(ring, withReminders);
  const areaName = new Map((await loadAreas().catch(() => ({ areas: [] }))).areas.map((a) => [a.areaId, a.name]));

  return named.flatMap((task) => upcomingReminders(task, now).map((r) => {
    const where = areaName.get(task.areaId);
    return {
      tag: `task:${task.taskId}:${r.occurrenceAt}:${r.kind}`,
      title: task.title,
      body: where === undefined ? t(REMINDER_WORD[r.kind]) : `${t(REMINDER_WORD[r.kind])} · ${where}`,
      at: r.at.toISOString(),
      ms: r.at.getTime(),
      open: viewPath('tasks'),
      taskId: task.taskId,
      occurrenceAt: task.kind === 'after' ? null : r.occurrenceAt
    };
  })).sort((a, b) => Date.parse(a.at) - Date.parse(b.at)).slice(0, 60);
}

/**
 * ALLES NEUE, GEÖFFNET. Die Zahlen kommen vom Dienst (`/workspace/notifications`),
 * die Inhalte versiegelt und werden hier geöffnet. Was das Telefon schon zeigt
 * (`shown`), wird nicht noch einmal geöffnet.
 */
export async function gatherNews(who: Who | null, o: GatherOptions): Promise<News> {
  const me = await opener(who);
  if (me === 'session' || me === 'key') return locked(me);

  /*
   * 0090 — ohne `since`: neu ist, was das KONTO noch nicht gesehen hat (die Marke
   * liegt beim Dienst). Die Zeit des Telefons wäre eine zweite Wahrheit daneben.
   */
  /* 0097 — die Namen kommen versiegelt und werden hier, auf dem Telefon, geöffnet — wie die Nachrichten. */
  const digest = await openDigest(await call<Digest>('/workspace/notifications'));
  const replyable = o.replyable ?? true;

  const conversations: Conversation[] = [];
  if (o.settings.chats) {
    const loud = digest.chats.list.filter((c) => !c.quiet && c.unread > 0 && c.chatId !== (o.skipChat ?? null)).slice(0, MAX_CHATS);
    for (const row of loud) {
      try {
        conversations.push(await conversationOf(me, row, replyable, o.shown?.[row.chatId]));
      } catch {
        // Eine Rozmowa, die nicht aufgeht, hält die anderen nicht auf.
      }
    }
  }

  const forms: FormNews[] = [];
  if (o.settings.forms) {
    for (const row of digest.registrations.list.slice(0, 6)) {
      try {
        forms.push(await formOf(me, row, row.since ?? o.since, o.formsShown?.[row.moduleId]));
      } catch {
        forms.push({ moduleId: row.moduleId, name: row.name, count: row.count, unchanged: false, entries: [], open: formNewsPath(row.moduleId) });
      }
    }
  }

  const links = o.settings.links ? await linksOf(me, digest.links, digest.linksSince ?? o.since, o.linksShown).catch(() => null) : null;
  const reminders = o.reminders === true
    ? (o.settings.reminders ? await remindersFor(me.ring).catch(() => null) : [])
    : null;

  return { state: 'open', conversations, forms, links, reminders };
}

/* -- Handeln aus der Meldung -------------------------------------------------------- */

/**
 * ANTWORTEN — versiegelt unter dem Chatschlüssel, unterschrieben von der Rolle,
 * die hier spricht (zuerst die Person). Danach gilt die Rozmowa als gelesen
 * (der Dienst setzt das beim eigenen Schreiben).
 *
 * `messageId` kommt vom Telefon: ein zweiter Versuch (nach einem Abbruch
 * unterwegs) findet die Nachricht schon vor und schickt sie nicht doppelt.
 */
export async function replyIn(
  who: Who | null, chatId: string, text: string, messageId?: string
): Promise<{ messageId: string; at: string; author: string; already?: boolean }> {
  const me = await opener(who);
  if (me === 'session') throw new WorkspaceError(t('notify.reply.session'));
  if (me === 'key') throw new WorkspaceError(t('notify.reply.noKey'));
  const body = text.trim();
  if (body === '') throw new WorkspaceError(t('notify.reply.empty'));

  const chat = await loadChat(chatId);
  if (messageId !== undefined) {
    const sent = (await loadMessages(chat.chatId)).messages.find((m) => m.messageId === messageId);
    if (sent !== undefined) return { messageId, at: sent.createdAt, author: t('notify.reply.you'), already: true };
  }
  const held = await areaKeys(me.ring, chat.areaId, true);
  const talk = await chatKeysOf(chat.chatId, held);
  /* 0095 — eine Person spricht: am liebsten als sie selbst, sonst durch eine Rolle, die sie hält. */
  const as = chooseSpeaker(speakersOf(chat.writers, { roles: me.roles, edges: me.edges }, (id) => me.ring.maySign(id)), null);
  if (as === null) {
    throw new WorkspaceError(chat.writers.some((id) => me.ring.maySign(id)) ? t('notify.reply.needPerson') : t('notify.reply.readOnly'));
  }

  /* Der Name reist mit — für die, die die Namen des Bereichs nicht lesen (0053). */
  const names = await openNames(held, chat.areaId, chat.names);
  const own = await myRoleNames(me.who).catch(() => new Map<string, string>());
  const known = (id: string) => names.get(id) ?? own.get(id) ?? null;
  const name = known(as.personId);
  const via = throughRole(as) ? known(as.roleId) : null;
  const done = await sendMessage(me.ring, chat.chatId, talk, as.roleId, body, name,
    { ...(messageId === undefined ? {} : { messageId }), personId: as.personId, via });
  return { messageId: done.messageId, at: done.createdAt, author: name ?? t('notify.reply.you') };
}

/** „Przeczytane" aus der Meldung — dazu braucht es keinen Schlüssel, nur die Sitzung. */
export async function readIn(who: Who | null, chatId: string): Promise<void> {
  if (who === null) throw new WorkspaceError(t('notify.reply.session'));
  await markRead(chatId);
}

/** „Zrobione" aus einer Erinnerung — im Namen meiner Person, wie in der Liste der Zadania. */
export async function doneIn(who: Who | null, taskId: string, occurrenceAt: string | null): Promise<void> {
  if (who === null) throw new WorkspaceError(t('notify.reply.session'));
  const { graph } = await keysFor(who);
  const person = graph.roles.find((r) => r.kind === 'person');
  if (person === undefined) throw new WorkspaceError(t('notify.reply.noPerson'));
  await markDone(taskId, person.id, occurrenceAt ?? undefined);
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  roleTried.clear(); virtualTried.clear(); renewTried.clear();
});
