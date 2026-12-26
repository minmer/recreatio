/**
 * WAS DAS TELEFON VON SELBST TUT — das Archiv der SMS und das Adressbuch auf dem
 * Telefon, im Läufer (App zu, `PhoneWork.java`) und in der offenen App.
 *
 * <code>
 *   archive    die gewählten Gespräche ins Archiv der gewählten Rolle
 *              (`archiveSettings.ts`; Bilder, wenn „phone.media" an ist) — von
 *              selbst erst, wenn jemand das Archiv eingerichtet hat
 *   contacts   neue Einträge aus dem Adressbuch nach recreatio (2026-12-26, wenn eingeschaltet:
 *              `phoneBook.ts`), dann die Kontakte aus recreatio ins Adressbuch des Telefons
 *   outbox     was im Browser auf dieses Telefon wartet (0116): übernehmen und
 *              planen, Ausgänge melden, Absagen umsetzen (`outbox.ts`)
 * </code>
 *
 * In der offenen App läuft beides kurz nach dem Start (`startPhone`), wenn es
 * eine Weile her ist — und nie zweimal zugleich.
 */

import { t } from '../core/i18n';
import { remembered, setValue } from '../core/prefs';
import { whoIsThere, WorkspaceError, type Who } from '../core/session';
import { archiveArea, archiveSettings } from './archiveSettings';
import { toPhone } from './contactStore';
import { PHONE_PREF, phoneHere } from './here';
import { bridgeSource, Phone, pluginSource, type PhoneSource } from './native';
import { forgetContacts } from './lines';
import { runOutbox } from './outbox';
import { BOOK_PREF, syncBook, type BookDone } from './phoneBook';
import { LOCKED, openArea, openPhone, type PhoneCtx } from './phoneContext';
import { toast } from '../ui/dialogs';
import { archivePhone, type ArchiveProgress } from './smsArchive';

/** Gehen Bilder aus MMS mit ins Archiv? `on` (Vorgabe) oder `off`. */
export const MEDIA_PREF = 'phone.media';

let archiving: Promise<ArchiveProgress> | null = null;
let writing: ReturnType<typeof toPhone> | null = null;

/**
 * ARCHIVIEREN — in den Bereich der gewählten Rolle, die gewählten Gespräche. Läuft schon ein
 * Lauf, bekommt man dessen Ergebnis.
 */
export function archiveNow(who: Who, source: PhoneSource, options: { full?: boolean; onProgress?: (p: ArchiveProgress) => void } = {}): Promise<ArchiveProgress> {
  if (archiving === null) {
    archiving = (async () => {
      const { areaId, settings } = await archiveArea(who);
      const ctx = await openArea(who, areaId);
      const media = (await remembered(MEDIA_PREF, 'on')) !== 'off';
      return archivePhone(ctx, source, { media, choice: settings, full: options.full, onProgress: options.onProgress });
    })().finally(() => { archiving = null; });
  }
  return archiving;
}

export const archiveRunning = (): boolean => archiving !== null;

/**
 * Die Kontakte ins Telefon — nie zweimal zugleich. Läuft schon ein Abgleich, bekommt man dessen
 * Ergebnis; `again`: danach noch einer, denn der laufende hat die Liste VOR einer Änderung gelesen.
 */
export function contactsNow(ctx: PhoneCtx, source: PhoneSource, again = false): ReturnType<typeof toPhone> {
  if (writing !== null && !again) return writing;
  const mine = (writing ?? Promise.resolve()).catch(() => undefined).then(() => toPhone(ctx, source));
  writing = mine;
  mine.then(() => undefined, () => undefined).finally(() => { if (writing === mine) writing = null; });
  return mine;
}

let reading: Promise<BookDone | null> | null = null;

/** Neue Einträge aus dem Adressbuch des Telefons nach recreatio — nur, wenn es eingeschaltet ist (`null`: ist es nicht). */
export function bookNow(who: Who, source: PhoneSource): Promise<BookDone | null> {
  if (reading === null) {
    reading = (async () => {
      if ((await remembered(BOOK_PREF, '')) !== 'on') return null;
      const done = await syncBook(who, source);
      if (done.added + done.updated > 0) forgetContacts();
      return done;
    })().finally(() => { reading = null; });
  }
  return reading;
}

/** Ein Auftrag des Läufers (`runner.ts`). `locked`: ohne Schlüssel oder Sitzung — Wiederholen hilft nicht. */
export async function runPhoneJob(job: string): Promise<Record<string, unknown>> {
  const who = await whoIsThere();
  if (who === null) return { ok: false, locked: true, error: t('phone.jobs.noSession') };
  const source = bridgeSource();
  if (source === null) return { ok: false, error: t('phone.jobs.notSms') };
  try {
    if (job === 'archive') {
      /* Von selbst erst, wenn das Archiv eingerichtet ist (Rolle gewählt oder einmal von Hand archiviert). */
      if ((await archiveSettings()).areaId === null) return { ok: true, skipped: 'not set up' };
      return { ok: true, ...(await archiveNow(who, source)) };
    }
    if (job === 'contacts') {
      /* Erst herein, dann hinaus — dann steht das Neue gleich in beidem. Geht das Lesen nicht, bleibt das Schreiben. */
      const book = await bookNow(who, source).catch(() => null);
      return { ok: true, ...(await toPhone(await openPhone(who), source)), fromPhone: book?.added ?? 0 };
    }
    if (job === 'outbox') return { ok: true, ...(await outboxNow(who, source)) };
  } catch (e) {
    if (e instanceof WorkspaceError && e.verdict === LOCKED) return { ok: false, locked: true, error: e.message };
    throw e;
  }
  return { ok: false, error: t('phone.jobs.unknown') };
}

let sending: ReturnType<typeof runOutbox> | null = null;

/** Was im Browser wartet — nie zweimal zugleich (ein zweiter Ruf bekommt den laufenden). */
export function outboxNow(who: Who, source: PhoneSource): ReturnType<typeof runOutbox> {
  if (sending === null) sending = runOutbox(who, source).finally(() => { sending = null; });
  return sending;
}

/** Einmal je Leben der App — darum bleiben Zeitgeber und Zuhörer unten bis zum Ende stehen (kein Leck). */
let started = false;

/**
 * KURZ NACH DEM START der App (Ausgabe „sms"): merken, dass es das Telefon
 * gibt (dann stehen SMS und Kontakte auch im Browser im Menü), das Adressbuch
 * auffrischen, wenn es länger als eine Stunde her ist (Änderungen aus dem
 * Browser), und archivieren, was seit einer halben Stunde dazukam.
 */
export function startPhone(who: Who): void {
  if (started || !phoneHere()) return;
  started = true;
  setValue(PHONE_PREF, 'on');
  /*
   * 2026-12-26 — neue Kontakte des Telefons: beim Start und wenn die App wieder nach vorn kommt, höchstens alle zehn
   * Minuten (im Hintergrund mit `contacts`). `true`: es kam etwas dazu — dann bekommt auch das Telefon die Liste neu.
   */
  let bookAt = 0;
  const readBook = async (): Promise<boolean> => {
    bookAt = Date.now();
    const done = await bookNow(who, pluginSource).catch(() => null);
    if (done === null || done.added + done.updated === 0) return false;
    if (done.added > 0) toast(t('phoneBook.fresh', { count: done.added }));
    return true;
  };
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible' || bookAt === 0 || Date.now() - bookAt < 10 * 60_000) return;
    void readBook().then(async (some) => { if (some) await contactsNow(await openPhone(who), pluginSource, true); }).catch(() => undefined);
  });

  window.setTimeout(() => {
    void (async () => {
      const status = await Phone.status();
      const hour = 3600_000;
      const fresh = status.contacts && await readBook();
      if (status.contacts && (fresh || status.contactsSyncedAt === null || Date.now() - status.contactsSyncedAt > hour)) {
        await contactsNow(await openPhone(who), pluginSource).catch(() => undefined);
      }
      /*
       * Archiviert wird von selbst erst, wenn jemand das Archiv eingerichtet hat — die Rolle gewählt
       * oder einmal „Archiwizuj teraz" gedrückt. Vorher käme alles in den eigenen Bereich, bevor man
       * sich für eine Rolle und die Gespräche entschieden hat.
       */
      const settings = await archiveSettings();
      if (status.smsRead && settings.areaId !== null
        && (status.archivedAt === null || Date.now() - status.archivedAt > hour / 2)) {
        await archiveNow(who, pluginSource).catch(() => undefined);
      }
    })().catch(() => undefined);
    /* 2026-10-18 — die Timer der Lampen: was anderswo geändert wurde, gilt ab jetzt auch auf diesem Telefon. */
    void import('../lamps/timerStart').then((m) => m.startLamps(who)).catch(() => undefined);
  }, 8000);

  /*
   * 0116 — solange die App offen ist: jede Minute nachsehen, ob im Browser etwas auf dieses
   * Telefon wartet (ohne Firebase gibt es sonst nur das Fragen im Takt, alle 15 Minuten).
   */
  const look = () => {
    if (document.visibilityState !== 'visible') return;
    void archiveSettings().then((s) => (s.areaId === null ? undefined : outboxNow(who, pluginSource))).catch(() => undefined);
  };
  window.setTimeout(look, 12_000);
  window.setInterval(look, 60_000);
  document.addEventListener('visibilitychange', look);
}
