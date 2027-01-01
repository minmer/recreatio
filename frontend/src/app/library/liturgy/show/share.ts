/**
 * 2026-12-28 (documentation/LITURGY.md, „Share by link") — WHAT A LINK NEEDS BEFORE IT EXISTS: the sheet music as pages (made here, in the browser of the one who
 * shares), whether everything may be shown, and the links that are open now. The link itself and its key: `together.ts`.
 *
 * <code>
 *   I lead                     row in `library_live` for every edition and every score   minutes, at most 4 hours
 *   everybody at their pace    the same, and I write in each of their collections         1, 7 or 30 days
 * </code>
 * The service checks both again (`Cogita.Together.cs`).
 */
import { t } from '../../../core/i18n';
import type { Me } from '../../../core/me';
import { call } from '../../../core/session';
import { areaKeysFor } from '../../../chat/chat';
import { joinLink, joinSecretFor, loadMyLinks, openTitle, sessionKeyOf } from '../../../cogita/live';
import { openedLibraryNames, openedLibraryRow, openedLibraryWrites } from '../../library';
import type { LibraryStore } from '../../libraryStore';
import { LITURGY_FORMAT, LITURGY_VERSION } from '../liturgyJson';
import { KIND, LIVE_DEVICES, type OfType } from '../schema';
import { rightsRefusal } from '../../rights/refusal';
import type { From } from './source';
import type { SheetRef } from './sheets';
import { TOGETHER } from './together';

/** All pages of one link; the service takes a little more, for what sealing adds. */
export const MOST_MB = 100;
export const DAYS = [1, 7, 30] as const;

/* -- May it be shown ----------------------------------------------------------------------------------- */

/** The edition an own or neighbouring collection holds, and its entry at the service. */
export function editionIn(store: LibraryStore | undefined, edition: string): { entryId: string; edition: OfType<'text_edition'> } | null {
  const row = store?.all().find((e) => e.kind === KIND.text_edition && e.data.id === edition);
  return row === undefined ? null : { entryId: row.id, edition: row.data as unknown as OfType<'text_edition'> };
}
export const grantLive = (libraryId: string, entryId: string, devices: number | null): Promise<unknown> =>
  call(`/workspace/library/${encodeURIComponent(libraryId)}/entry/${encodeURIComponent(entryId)}/live`, { method: 'PUT', body: JSON.stringify({ devices }) }).catch((e: unknown): never => { throw rightsRefusal(e); });
export async function liveIn(libraryId: string): Promise<ReadonlyMap<string, number>> {
  const { live } = await call<{ live: readonly { entryId: string; devices: number }[] }>(`/workspace/library/${encodeURIComponent(libraryId)}/live`);
  return new Map(live.map((x) => [x.entryId.toLowerCase(), x.devices]));
}

/** Something that is shown: an edition of texts, a score, or (without `entryId`) an edition that is not here. */
export interface Item { readonly kind: 'edition' | 'score'; readonly libraryId: string; readonly entryId: string | null; readonly id: string; readonly title: string; readonly collection: string; readonly open: boolean; readonly mine: boolean; readonly devices: number; readonly edition?: OfType<'text_edition'> }
export interface Standing { readonly items: readonly Item[]; /** Own texts among it: entries that need nobody's yes. */ readonly own: readonly string[] }

/** How everything that would go out stands now, asked at the service. */
export async function standing(from: readonly From[], scores: readonly SheetRef[], homeOf: (libraryId: string) => LibraryStore | undefined): Promise<Standing> {
  const live = new Map<string, ReadonlyMap<string, number>>(), items = new Map<string, Item>(), own: string[] = [];
  for (const id of new Set([...from.filter((f) => f.edition !== undefined).map((f) => f.libraryId), ...scores.map((s) => s.libraryId)])) live.set(id, await liveIn(id).catch(() => new Map<string, number>()));
  const about = (libraryId: string) => ({ libraryId, collection: openedLibraryNames().get(libraryId) ?? '', mine: openedLibraryWrites(libraryId) });
  for (const f of from) {
    if (f.edition === undefined) { if (f.entry !== undefined) own.push(f.entry); continue; }
    const found = editionIn(homeOf(f.libraryId), f.edition), said = found !== null && found.edition.permitted_usage.includes('live'), devices = found === null ? undefined : live.get(f.libraryId)?.get(found.entryId.toLowerCase());
    /* The edition says so, the service not yet (it came with an import into a new collection): its owner opened it, a hand that writes there only passes it on. */
    let open = said && devices !== undefined;
    if (said && !open && about(f.libraryId).mine) { await grantLive(f.libraryId, found.entryId, found.edition.live_devices ?? LIVE_DEVICES).then(() => { open = true; }, () => undefined); }
    items.set(`${f.libraryId}/${f.edition}`, { kind: 'edition', ...about(f.libraryId), entryId: found?.entryId ?? null, id: f.edition, title: found?.edition.title ?? f.edition, open, devices: found?.edition.live_devices ?? devices ?? LIVE_DEVICES, ...(found === null ? {} : { edition: found.edition }) });
  }
  for (const s of scores) { const devices = live.get(s.libraryId)?.get(s.entry.toLowerCase()); items.set(`${s.libraryId}/${s.entry}`, { kind: 'score', ...about(s.libraryId), entryId: s.entry, id: s.entry, title: s.title, open: devices !== undefined, devices: devices ?? LIVE_DEVICES }); }
  return { items: [...items.values()], own };
}

/** The owner's yes, said once for these: an edition keeps it in its own data (as on its page), a score at the service. */
export async function openItems(items: readonly Item[], homeOf: (libraryId: string) => LibraryStore | undefined): Promise<void> {
  const { commitImport } = await import('../persistence');
  for (const i of items) {
    if (i.entryId === null) continue;
    const store = homeOf(i.libraryId);
    if (i.kind === 'edition' && i.edition !== undefined && !i.edition.permitted_usage.includes('live') && store !== undefined) {
      await commitImport(store, { format: LITURGY_FORMAT, version: LITURGY_VERSION, provenance: t('liturgy.live.title'), entities: [{ id: i.id, permitted_usage: [...i.edition.permitted_usage, 'live'], live_devices: i.devices }] }, openedLibraryRow(i.libraryId)?.areaPublic === true, { live: true });
    }
    await grantLive(i.libraryId, i.entryId, i.devices);
  }
}

/* -- The pages ------------------------------------------------------------------------------------------- */

export interface ReadySheet { readonly title: string; readonly label: string; readonly raw: boolean; readonly pages: readonly { readonly blob: Blob; readonly w: number; readonly h: number }[] }
export interface Ready { readonly sheets: readonly ReadySheet[]; /** What cannot be drawn as pages. */ readonly cannot: readonly SheetRef[]; readonly bytes: number }

/** Files as pages, one after the other. `raw`: those the person wants to send as they are. */
export async function makePages(refs: readonly SheetRef[], raw: ReadonlySet<string>, homeOf: (libraryId: string) => LibraryStore | undefined, step: (title: string, page: number, of: number) => void, signal: AbortSignal): Promise<Ready> {
  const { openSheet } = await import('../../../music/sheet/sheetPages');
  const sheets: ReadySheet[] = [], cannot: SheetRef[] = [];
  let bytes = 0;
  for (const ref of refs) {
    signal.throwIfAborted();
    step(ref.title, 0, 0);
    const file = await homeOf(ref.libraryId)?.fileBlob(ref.media) ?? null, name = { title: ref.title, label: ref.label };
    if (file === null) throw new Error(t('liturgy.share.noFile', { title: ref.title }));
    if (raw.has(ref.key)) { bytes += file.size; sheets.push({ ...name, raw: true, pages: [{ blob: new Blob([file], { type: 'application/pdf' }), w: 0, h: 0 }] }); }
    else {
      try {
        const open = await openSheet(file, ref.kind === 'pdf' ? 'pdf' : 'image'), pages = [];
        for (let n = 0; n < open.pages.length; n += 1) {
          signal.throwIfAborted();
          step(ref.title, n + 1, open.pages.length);
          const p = await open.picture(n, signal);
          bytes += p.blob.size;
          if (bytes > MOST_MB * 1024 * 1024) break;
          pages.push(p);
          await new Promise((r) => window.setTimeout(r));
        }
        sheets.push({ ...name, raw: false, pages });
      } catch (e) { if (!(e instanceof Error) || e.name !== 'PdfUnsupported') throw e; cannot.push(ref); }
    }
    if (bytes > MOST_MB * 1024 * 1024) throw new Error(t('liturgy.share.tooLarge', { most: MOST_MB }));
  }
  return { sheets, cannot, bytes };
}

/* -- My open links ---------------------------------------------------------------------------------------- */

export interface MyLink { readonly sessionId: string; readonly title: string; /** null: this device cannot work it out (the key of the area is not open here). */ readonly link: string | null; readonly own: boolean; readonly until: Date | null; readonly bytes: number }
export async function myLinks(me: Me): Promise<MyLink[]> {
  const { links } = await loadMyLinks();
  return Promise.all(links.map(async ({ session, bytes }): Promise<MyLink> => {
    const areaKey = await areaKeysFor(me.ring, session.areaId, [session.epoch]).then((k) => k.get(session.epoch), () => undefined), key = areaKey === undefined ? null : await sessionKeyOf(areaKey, session.sessionId, session.epoch);
    const secret = key === null ? null : await joinSecretFor(session, key);
    return { sessionId: session.sessionId, title: (key === null ? null : await openTitle(key, session)) ?? t('liturgy.together.name'), link: key === null || secret === null ? null : joinLink(TOGETHER, session.sessionId, secret, key, session.epoch), own: session.endsAt !== null, until: session.joinUntil == null ? null : new Date(session.joinUntil), bytes };
  }));
}
