/**
 * Was die drei Seiten des Dostęp dla AI (`AiAccessPanel`, `AiConnect`, `AiConnections`) gemeinsam anzeigen:
 * den Tag eines Links, den Fehlertext und den Hinweis auf die Seite der Verbindungen.
 */

import type { ReactNode } from 'react';

import { appLang, localeOf, t as tApp } from '../core/i18n';
import { WorkspaceError } from '../core/session';
import { viewPath } from '../routes';

export const day = (iso: string): string => new Date(iso).toLocaleDateString(localeOf(appLang()), { day: 'numeric', month: 'short', year: 'numeric' });

export const said = (e: unknown): string => (e instanceof WorkspaceError || e instanceof Error) && e.message !== '' ? e.message : tApp('common.failed');

/** 0138 — zur Seite der MCP-Verbindungen (im Konto), wo Bereiche ohne neue Anmeldung dazukommen; der Satz davor kommt vom Aufrufer. */
export function ManageLink({ hint, manage }: { hint: ReactNode; manage: string }) {
  return <p className="wk-hint">{hint} <a href={viewPath('account', 'dostep-ai')}>{manage}</a></p>;
}
