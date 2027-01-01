/**
 * FETCHING — THE TEMPLATES OF THE SERVICE, in the memory of this tab. Asked when somebody opens a passage, never ahead. What everybody gets and what only
 * the operator gets is decided by the service (`Library/FetchSources.cs`); here every template is looked at once more before it is believed.
 */
import { forgetOnLeaving } from '../../core/leaving';
import { native } from '../../core/platform';
import { call } from '../../core/session';
import { browserWire, type Wire } from './request';
import { readTemplate, type Template } from './template';

export interface SourceRow {
  readonly raw: Readonly<Record<string, unknown>>;
  /** `null`: this app cannot read it (a newer one wrote it). */
  readonly template: Template | null;
  readonly version: number;
  readonly position: number;
  readonly says: readonly { readonly place: string; readonly state: string; readonly why?: string }[];
}
export interface Sources { readonly served: boolean; readonly me: boolean; readonly rows: readonly SourceRow[]; readonly templates: readonly Template[] }

interface Answer { readonly served: boolean; readonly operator: boolean; readonly sources: readonly { readonly body: Record<string, unknown>; readonly version?: number; readonly position?: number; readonly says?: SourceRow['says'] | null }[] }
let asked: Promise<Sources> | null = null;

/** Rejects when the service cannot be reached; it is asked again the next time. */
export function loadSources(again = false): Promise<Sources> {
  if (asked === null || again) {
    /* an own question, so that no copy of it is kept on the device */
    const mine = call<Answer>('/library/fetch-sources', { cache: 'no-store' }).then((a): Sources => {
      const rows = a.sources.map((s): SourceRow => ({ raw: s.body, template: readTemplate(s.body).template, version: s.version ?? 0, position: s.position ?? 0, says: s.says ?? [] }));
      return { served: a.served, me: a.operator, rows, templates: rows.flatMap((r) => r.template ?? []) };
    });
    asked = mine;
    mine.catch(() => { if (asked === mine) asked = null; });
  }
  return asked;
}
export const forgetSources = (): void => { asked = null; };
forgetOnLeaving(() => {
  asked = null;
});

export const deviceHere: 'app' | 'browser' = native ? 'app' : 'browser';
/** The way to a website; the one of the app is only fetched where it is used. */
export const wireOf = async (t: Template): Promise<Wire> => (t.read?.way === 'app' ? (await import('./appWire')).appWire : browserWire);
