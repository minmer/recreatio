/**
 * WHO ELSE READS THIS WORLD — a line shown until it is confirmed, once per area and device: a link that shares the WHOLE area takes in what comes
 * later, so a first layer of Orbis is read by the assistants of the area without anybody having chosen it. Nothing is shown when no such
 * link works. The names are those of my own connections; a link somebody else uses has none here.
 */

import { useEffect, useState } from 'react';

import { useT } from '../core/i18n';
import { loadAiAccess, loadMcpConnections } from './aiAccess';
import { ManageLink } from './aiView';

const KEY = 'recreatio:ai-reads-orbis';
const seen = (): readonly string[] => { try { const had: unknown = JSON.parse(window.localStorage.getItem(KEY) ?? '[]'); return Array.isArray(had) ? had.filter((x) => typeof x === 'string') : []; } catch { return []; } };
const remember = (areaId: string): void => { try { window.localStorage.setItem(KEY, JSON.stringify([...new Set([...seen(), areaId])])); } catch { /* then it is shown once more */ } };

/** The names of my assistants that read the whole area, and how many links there are that none of my connections uses. */
export async function readersOfArea(areaId: string): Promise<{ readonly names: readonly string[]; readonly links: number }> {
  const whole = (await loadAiAccess(areaId)).accesses.filter((a) => a.works && a.wholeArea === true);
  if (whole.length === 0) return { names: [], links: 0 };
  const mine = (await loadMcpConnections().catch(() => ({ connections: [] }))).connections
    .flatMap((c) => c.areas.filter((a) => a.status === 'ok').map((a) => ({ client: c.client, accessId: a.accessId }))).filter((c) => whole.some((a) => a.id === c.accessId));
  return { names: [...new Set(mine.map((c) => c.client))], links: whole.filter((a) => !mine.some((c) => c.accessId === a.id)).length };
}

export function AlsoReadsWorld({ areaId }: { readonly areaId: string }) {
  const t = useT();
  const [readers, setReaders] = useState<{ readonly names: readonly string[]; readonly links: number } | null>(null);
  useEffect(() => {
    setReaders(null);
    if (seen().includes(areaId)) return undefined;
    let alive = true;
    void readersOfArea(areaId).then((found) => { if (alive && found.names.length + found.links > 0) setReaders(found); }, () => undefined);
    return () => { alive = false; };
  }, [areaId]);
  if (readers === null) return null;
  const list = [...readers.names, ...(readers.links === 0 ? [] : [t('aiAccess.world.links', { count: readers.links })])].join(', ');
  return (
    <div className="wk-note" role="status" data-ai="also-reads">
      <ManageLink hint={t('aiAccess.world.alsoReads', { list })} manage={t('aiAccess.manage')} />
      <button type="button" className="wk-link-btn aut-tap" onClick={() => { remember(areaId); setReaders(null); }}>{t('aiAccess.world.known')}</button>
    </div>
  );
}

export default AlsoReadsWorld;
