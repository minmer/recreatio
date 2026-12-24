/**
 * PEOPLE-AND-GROUPS.md, Phase 1 — WIE JEMAND HEISST, aus allem, was dieser Browser öffnen kann: der Name einer
 * eigenen Rolle (der Bund), die Angaben eigener Personen und was Menschen einem Bereich freigegeben haben
 * (`roles/called.ts`), die Namen, die Menschen in einem Bereich tragen (0052, unter seinem Schlüssel).
 *
 * <b>Was hier nicht steht, bleibt ohne Namen</b> — „nicht für dich" ist eine andere Aussage als „namenlos"; die
 * Oberfläche sagt dann „eine Person, deren Namen du nicht siehst" (§15.3). Nichts wird dafür beim Dienst gefragt, was
 * er nicht ohnehin jedem Mitglied gibt, und nichts geht offen an ihn zurück.
 */

import { areaKeys, loadAreaNames, openNames } from '../chat/chat';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { namesInArea } from '../roles/called';

/** Der Bund und der Graph dieses Tabs — `null`: niemand angemeldet oder kein offener Bund. */
async function keysNow() {
  const who = whoNow();
  if (who === null) return null;
  try {
    const keys = await keysFor(who);
    return keys.ring === null ? null : { ring: keys.ring, graph: keys.graph };
  } catch {
    return null;
  }
}

/**
 * Die Namen von `ids`, so viele dieser Browser lesen darf. `areaIds`: Bereiche, in denen nach freigegebenen und
 * getragenen Namen gesucht wird (die Bereiche, in denen das Ding liegt).
 */
export async function namesFor(ids: readonly string[], areaIds: readonly string[] = []): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const keys = await keysNow();
  if (keys === null || ids.length === 0) return out;
  const { ring, graph } = keys;

  for (const id of ids) {
    if (!ring.has(id) || id === graph.personRoleId) continue;
    const shown = await ring.name(id).catch(() => null);
    if (shown !== null) out.set(id, shown);
  }

  for (const areaId of new Set(areaIds)) {
    const missing = ids.filter((id) => !out.has(id));
    if (missing.length === 0) break;
    try {
      for (const [id, called] of await namesInArea(ring, graph, areaId, missing)) {
        if (!out.has(id) && id !== graph.personRoleId) out.set(id, called.name);
      }
    } catch { /* ohne Freigaben weiter */ }
    try {
      const sealed = (await loadAreaNames(areaId)).names.filter((one) => missing.includes(one.roleId));
      if (sealed.length === 0) continue;
      for (const [id, name] of await openNames(await areaKeys(ring, areaId), areaId, sealed)) {
        if (!out.has(id)) out.set(id, name);
      }
    } catch { /* ohne Schlüssel oder ohne Namen */ }
  }

  return out;
}
