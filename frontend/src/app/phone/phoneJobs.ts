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

import { forgetOnLeaving } from '../core/leaving';
import { automatic } from '../core/ahead';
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
import { archiveDue, mustFetch, phonePause, pulseOf, type PulseAnswer } from './live';
import { background } from '../core/platform';

/** Gehen Bilder aus MMS mit ins Archiv? `on` (Vorgabe) oder `off`. */
export const MEDIA_PREF = 'phone.media';

let archiving: Promise<ArchiveProgress> | null = null;
/** Warum der letzte Lauf nicht alles hineinbrachte (nur in dieser geöffneten App) — `null`: alles gut. */
let trouble: string | null = null;
let archiveTried = 0;
export const archiveTrouble = (): string | null => trouble;
let writing: ReturnType<typeof toPhone> | null = null;

/**
 * ARCHIVIEREN — in den Bereich der gewählten Rolle, die gewählten Gespräche. Läuft schon ein
 * Lauf, bekommt man dessen Ergebnis.
 */
export function archiveNow(who: Who, source: PhoneSource, options: { full?: boolean; onProgress?: (p: ArchiveProgress) => void } = {}): Promise<ArchiveProgress> {
  if (archiving === null) {
    archiveTried = Date.now();
    archiving = (async () => {
      const { areaId, settings } = await archiveArea(who);
      const ctx = await openArea(who, areaId);
      const media = (await remembered(MEDIA_PREF, 'on')) !== 'off';
      return archivePhone(ctx, source, { media, choice: settings, full: options.full, onProgress: options.onProgress });
    })().finally(() => { archiving = null; });
    archiving.then(
      (done) => { trouble = done.failed > 0 ? t('phoneArchive.setup.trouble', { count: done.failed, error: done.problem ?? '' }) : null; },
      (e: unknown) => { trouble = e instanceof Error && e.message !== '' ? e.message : t('phoneArchive.setup.failed'); }
    );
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
      const done = await archiveNow(who, source);
      /* Was eben hinausging, kam vielleicht aus dem Browser: gleich melden, solange der Läufer schon wach ist. */
      if (await hasResults(source).catch(() => false)) await outboxNow(who, source).catch(() => undefined);
      return { ...done, ok: done.failed === 0, ...(done.problem !== null ? { error: done.problem } : {}) };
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

/** Ist eine aus dem Browser gesendet (oder gescheitert), und der Dienst weiss es noch nicht? — nur im Telefon nachgesehen. */
async function hasResults(source: PhoneSource): Promise<boolean> {
  const { entries } = await source.scheduled();
  return entries.some((e) => e.outboxId !== undefined && (e.state === 'sent' || e.state === 'failed'));
}

/** Einmal je Leben der App — darum bleiben Zeitgeber und Zuhörer unten bis zum Ende stehen (kein Leck). */
let started = false;
/** The jobs run once per tab; another account that signs in here takes them over. */
let handOver: (next: Who) => void = () => undefined;

/**
 * KURZ NACH DEM START der App (Ausgabe „sms"): merken, dass es das Telefon
 * gibt (dann stehen SMS und Kontakte auch im Browser im Menü), das Adressbuch
 * auffrischen, wenn es länger als eine Stunde her ist (Änderungen aus dem
 * Browser), und das Archiv aktuell halten, solange die App offen ist.
 */
export function startPhone(first: Who): void {
  handOver(first);
  if (started || !phoneHere()) return;
  started = true;
  let who = first;
  handOver = (next) => { who = next; };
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

  /*
   * 2026-12-26 — DAS ARCHIV BLEIBT AKTUELL, solange die App offen ist (`live.ts`):
   *
   *   eine Nachricht kam oder ging   zwei Sekunden später ins Netz (mehrere auf einmal zusammen)
   *   beim Öffnen, beim Zurückkommen,
   *   einmal in der Minute           ein Blick NUR ins Telefon: ist dort etwas neuer als der letzte ganze Lauf? Erst dann ins Netz.
   *
   * Ist die App zu, tut dasselbe der Hintergrund (`PhoneWork`).
   *
   * Archiviert wird von selbst erst, wenn jemand das Archiv eingerichtet hat — die Rolle gewählt
   * oder einmal „Archiwizuj teraz" gedrückt. Vorher käme alles in den eigenen Bereich, bevor man
   * sich für eine Rolle und die Gespräche entschieden hat.
   */
  const visible = () => document.visibilityState === 'visible';
  const keepArchive = async (): Promise<void> => {
    if (!visible() || archiving !== null || (await archiveSettings()).areaId === null) return;
    const status = await Phone.status();
    if (!status.smsRead) return;
    const newest = (await Phone.threads({ limit: 1 })).threads[0]?.date ?? null;
    if (!archiveDue({ newest, archivedAt: status.archivedAt, incomplete: trouble !== null, triedAt: archiveTried, now: Date.now() })) return;
    await archiveNow(who, pluginSource);
  };
  /* 2026-12-26 — von selbst: erst, wenn niemand auf etwas wartet (`core/lanes.ts`, dritte Schicht). */
  const archiveQuietly = () => automatic('sms-archive', keepArchive);

  window.setTimeout(() => {
    automatic('phone-contacts', () => (async () => {
      const status = await Phone.status();
      const hour = 3600_000;
      const fresh = status.contacts && await readBook();
      if (status.contacts && (fresh || status.contactsSyncedAt === null || Date.now() - status.contactsSyncedAt > hour)) {
        await contactsNow(await openPhone(who), pluginSource).catch(() => undefined);
      }
    })().catch(() => undefined).then(() => {
      archiveQuietly();
      window.setInterval(archiveQuietly, 60_000);
      document.addEventListener('visibilitychange', archiveQuietly);
    }));
    /* 2026-10-18 — die Timer der Lampen: was anderswo geändert wurde, gilt ab jetzt auch auf diesem Telefon. */
    automatic('lamps', () => import('../lamps/timerStart').then((m) => m.startLamps(who)));
  }, 8000);

  /* Eine Nachricht kam oder ging: gleich hinauf. Kommt während des Laufs noch eine, danach noch einmal. */
  let soon = 0;
  const archiveSoon = () => {
    window.clearTimeout(soon);
    soon = window.setTimeout(() => {
      void (async () => {
        if (!visible() || (await archiveSettings()).areaId === null) return;
        if (archiving !== null) { await archiving.catch(() => undefined); archiveSoon(); return; }
        await archiveNow(who, pluginSource);
        if (await hasResults(pluginSource)) await outboxNow(who, pluginSource);
      })().catch(() => undefined);
    }, 2000);
  };
  void Phone.addListener('smsChanged', archiveSoon).catch(() => undefined);

  /*
   * 0116 — solange die App offen ist: wartet im Browser etwas auf dieses Telefon? 2026-12-26 — gefragt wird der Puls (`live.ts`):
   * jede Minute, alle sieben Sekunden, solange dort jemand auf die SMS schaut, und sofort, wenn der Dienst weckt. Die Warteschlange
   * selbst wird nur geholt, wenn etwas wartet.
   */
  let timer = 0;
  let asking = false;
  let again = false;
  const seen = new Map<string, string>();
  const look = async (): Promise<void> => {
    window.clearTimeout(timer);
    if (!visible()) return;
    if (asking) { again = true; return; }
    asking = true;
    let answers: PulseAnswer[] = [];
    try {
      const settings = await archiveSettings();
      const areas = settings.areaId === null ? [] : [...new Set([settings.areaId, ...Object.values(settings.areas)])].filter((a) => a !== '');
      answers = await Promise.all(areas.map((a) => pulseOf(a, 'quiet')));
      const fetch = areas.length > 0 && answers.some((a, i) => mustFetch(a, seen.get(areas[i])));
      if (fetch || (areas.length > 0 && await hasResults(pluginSource))) {
        await outboxNow(who, pluginSource);
        answers.forEach((a, i) => { if (a !== null && a !== 'absent') seen.set(areas[i], a.outbox); });
      }
    } catch {
      // beim nächsten Mal
    } finally {
      asking = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void look(), again ? 500 : phonePause(answers));
      again = false;
    }
  };
  window.setTimeout(() => void look(), 12_000);
  document.addEventListener('visibilitychange', () => void look());
  background.onCheck(() => { void look(); void keepArchive().catch(() => undefined); });
}

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  trouble = null;
});
