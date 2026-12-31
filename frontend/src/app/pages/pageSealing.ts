/**
 * 0121 — EINE SEITE VERSIEGELN ODER WIEDER ÖFFNEN, als Ganzes.
 *
 * Der Browser holt die Seite (geöffnet, falls sie schon versiegelt ist) und ihr
 * eigenes Menü, macht einen NEUEN Schlüssel (Fassung + 1), verpackt ihn für die
 * Bereiche der Seite und die Rolle, die sie führt, versiegelt jedes Stück unter
 * ihm — und schickt alles in einem Zug (`PUT /workspace/page-seal/{path}`).
 * Wieder öffnen geht denselben Weg mit offenen Stücken.
 *
 * <b>Derselbe Zug erneuert den Schlüssel</b>, wenn sich die Bereiche der Seite
 * ändern: wer aus ihnen fällt, hatte den alten — der neue geht nur noch an die,
 * die bleiben und dazukommen.
 *
 * <b>0155 — die Dateien gehen mit</b> (`pageFileSeal.ts`): versiegeln versiegelt
 * die offenen daneben (die offene Abschrift bleibt, bis der Eigentümer sie
 * löscht), ein neuer Schlüssel verpackt die Hüllen der versiegelten neu, wieder
 * öffnen öffnet sie zuerst.
 */

import { forgetLoadedPageKeys, loadPage, pageKeyOf, type PageContent } from './page';
import { filesIn } from './fileNames';
import { loadMenu } from './menu';
import { encodePath } from './pageImages';
import { newPageKey, openAreasAmong, sealAad, sealPiece, type PageKey, type SealWrap } from './pageSeal';
import type { Ring } from '../core/keys';
import { WorkspaceError } from '../core/session';
import { changeCall, changeThing } from '../roles/change';
import { t } from '../core/i18n';
import { openSealedFiles, rewrapMeta, sealOpenFiles } from './pageFileSeal';

export interface SealOutcome {
  /** Versiegelt (mit dieser Fassung) — oder wieder offen. */
  readonly sealed: boolean;
  readonly version: number | null;
  /** Bereiche der Seite, für die dieser Browser den Schlüssel nicht verpacken konnte. */
  readonly missing: readonly string[];
  /** 0155 — die offenen Dateien, die dabei versiegelt wurden, und die, bei denen es nicht ging. */
  readonly files?: { readonly sealed: number; readonly failed: number };
}

/** Die Seite, wie sie jetzt ist — offen. Ohne Schlüssel einer versiegelten Seite geht es nicht weiter. */
async function current(path: string): Promise<{ page: PageContent; menu: string | null }> {
  const page = await loadPage(path);
  if (page.locked === true) throw new WorkspaceError(t('pages.sealed.noKey'));
  if (page.id === undefined) throw new WorkspaceError(t('pages.sealed.oldServer'));

  const state = await loadMenu(path);
  return { page, menu: state.items === null ? null : JSON.stringify(state.items) };
}

/**
 * VERSIEGELN (auch: den Schlüssel erneuern). `areas` — die Bereiche der Seite,
 * `ownerRoleId` — die Rolle, die sie führt (bekommt den Schlüssel auch).
 */
export async function sealPage(path: string, areas: readonly string[], ownerRoleId: string | null, ring: Ring): Promise<SealOutcome> {
  if (areas.length === 0) throw new WorkspaceError(t('pages.sealed.needAreas'));

  const { page, menu } = await current(path);
  const version = (page.seal?.v ?? 0) + 1;
  const made = await newPageKey(page.id!, version, areas, ownerRoleId, ring);
  if (made.wraps.length === 0) throw new WorkspaceError(t('pages.sealed.noAreaKey'));

  const key: PageKey = made.key;

  /* 0155 — die versiegelten Dateien bleiben, wie sie sind; nur ihre Hüllen kommen unter den neuen Schlüssel. */
  const old = pageKeyOf(path);
  const files = page.seal == null ? [] : await Promise.all((page.files ?? []).map(async (one) => ({
    id: one.id,
    meta: old === null ? null : await rewrapMeta(old, key, one.id, one.m)
  })));
  if (files.some((one) => one.meta === null)) throw new WorkspaceError(t('pages.sealedFiles.cannotOpen'));

  const piece = (label: ReturnType<typeof sealAad.title>, text: string | null | undefined) =>
    text == null ? Promise.resolve(null) : sealPiece(key, label, text);

  const body = {
    seal: { v: version, w: made.wraps as readonly SealWrap[] },
    title: await piece(sealAad.title(key.id, version), page.title),
    lead: await piece(sealAad.lead(key.id, version), page.lead),
    theme: await piece(sealAad.look(key.id, version), page.theme),
    logic: await piece(sealAad.logic(key.id, version), page.logic),
    subject: await piece(sealAad.subject(key.id, version), page.subject),
    parts: await Promise.all(page.parts.map(async (part) => ({
      id: part.id,
      layout: await sealPiece(key, sealAad.layout(part.id, version), part.layout),
      config: part.kind === 'form' ? null : await piece(sealAad.config(part, version), part.config)
    }))),
    menu: await piece(sealAad.menu(key.id, version), menu),
    files,
    /* From now on the service cannot read which files stand where. */
    names: {
      parts: Object.fromEntries(page.parts.map((part) => [part.id, filesIn(part.layout, part.config ?? '')])),
      look: filesIn(page.theme ?? ''), logic: filesIn(page.logic ?? ''), subject: filesIn(page.subject ?? ''), menu: filesIn(menu ?? '')
    }
  };

  await changeCall(changeThing.page(path), 'page-seal', `/workspace/page-seal/${encodePath(path)}`, { method: 'PUT', body: JSON.stringify(body) });
  forgetLoadedPageKeys({ keepFiles: true });
  /* Die offenen Dateien gleich daneben versiegeln — unter dem neuen Schlüssel (die Seite wird dafür neu geöffnet). */
  return { sealed: true, version, missing: made.missing, files: await sealOpenFiles(path) };
}

/** WIEDER ÖFFNEN: alles offen zurück, der Schlüssel geht. */
export async function unsealPage(path: string): Promise<SealOutcome> {
  const { page, menu } = await current(path);
  if (pageKeyOf(path) === null && page.seal != null) throw new WorkspaceError(t('pages.sealed.noKey'));

  /* 0155 — erst die Dateien: der Dienst öffnet keine Seite, deren Dateien noch versiegelt sind. */
  await openSealedFiles(path);

  const body = {
    seal: null,
    title: page.title,
    lead: page.lead,
    theme: page.theme ?? null,
    logic: page.logic ?? null,
    subject: page.subject ?? null,
    parts: page.parts.map((part) => ({ id: part.id, layout: part.layout, config: part.kind === 'form' ? null : part.config })),
    menu
  };

  await changeCall(changeThing.page(path), 'page-seal', `/workspace/page-seal/${encodePath(path)}`, { method: 'PUT', body: JSON.stringify(body) });
  forgetLoadedPageKeys({ keepFiles: true });
  return { sealed: false, version: null, missing: [] };
}

/**
 * WIE ES UM DIE SEITE STEHT — für die Einstellungen: versiegelt oder nicht,
 * welche ihrer Bereiche keinen Schlüssel haben (die Hülle fehlt, oder sie liegt
 * unter einer alten Epoche), und welche jawny sind (dort versiegelt es nichts).
 */
export async function sealState(page: { readonly seal?: { readonly v: number; readonly w: readonly SealWrap[] } | null; readonly accessAreaIds?: readonly string[] }): Promise<{
  readonly sealed: boolean;
  readonly unwrapped: readonly string[];
  readonly open: readonly string[];
}> {
  const areas = page.accessAreaIds ?? [];
  const wrapped = new Set((page.seal?.w ?? []).flatMap((one) => (one.a === undefined ? [] : [one.a])));
  return {
    sealed: page.seal != null,
    unwrapped: page.seal == null ? [] : areas.filter((id) => !wrapped.has(id)),
    open: await openAreasAmong(areas).catch(() => [])
  };
}
