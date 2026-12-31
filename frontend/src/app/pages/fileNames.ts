/**
 * 2026-12-30 — WHICH FILES STAND WHERE ON A SEALED PAGE. The service cannot read such a page, so the browser that saves it tells: for the
 * parts, the look, the map, the subject and the menu the ids of the files there (`Pages/PageFiles.Places.cs`). Then a file that only a part
 * for one group shows goes to this group only, as on an open page. Only ids go out, no word of the content.
 */

/** A kind that is missing was not told: this browser could not read it. */
export interface FileNames {
  readonly parts?: Readonly<Record<string, readonly string[]>>;
  readonly look?: readonly string[];
  readonly logic?: readonly string[];
  readonly subject?: readonly string[];
  readonly menu?: readonly string[];
}

/** The files a piece of content names, also by an address that was copied into it. */
export function filesIn(...content: readonly unknown[]): string[] {
  const found = new Set<string>();
  for (const one of content)
    for (const match of (typeof one === 'string' ? one : JSON.stringify(one) ?? '').matchAll(/page-image(?::|\\*\/)([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})/gi)) found.add(match[1].toLowerCase());
  return [...found];
}

interface Readable { readonly path: string; readonly aliasOf?: string | null; readonly theme?: string | null; readonly logic?: string | null; readonly subject?: string | null; readonly menu?: { readonly from: string; readonly items: unknown } | null }

/**
 * What a sealed page shows besides its parts. `raw`: as it came, `open`: opened. What did not open is not told; a menu taken from another page
 * lies open there, so the service reads it itself.
 */
export function namesAround(raw: Readable, open: Readable): FileNames {
  const piece = (was: string | null | undefined, now: string | null | undefined): string[] | undefined => (was != null && now == null ? undefined : filesIn(now ?? ''));
  const own = raw.menu != null && raw.menu.from === (raw.aliasOf ?? raw.path) ? open.menu?.items : [];
  return {
    look: piece(raw.theme, open.theme), logic: piece(raw.logic, open.logic), subject: piece(raw.subject, open.subject),
    menu: raw.menu != null && typeof raw.menu.items === 'string' && (!Array.isArray(own) || own.length === 0) ? undefined : filesIn(own ?? [])
  };
}
