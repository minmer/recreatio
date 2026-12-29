/**
 * Der Schlüsselbund, EINMAL gebaut.
 *
 * <b>Zwei Ansichten brauchen ihn.</b> Der Rollengraph öffnet damit Namen, und
 * das Seitenformular unterschreibt damit Zertifikate. Ihn an beiden Stellen zu
 * bauen hiesse: zweimal durch die Zuteilungen laufen, zweimal RSA auspacken —
 * und zwei Meinungen darüber, welche AAD wohin gehört.
 *
 * <b>Der Zwischenspeicher hält, bis sich etwas ändert.</b> Wer eine Rolle
 * anlegt oder zurücknimmt, ruft <see cref="forgetKeys"/>: der nächste Zugriff
 * läuft neu. Ohne das zeigte der Graph eine Rolle, deren Schlüssel der Bund
 * nicht kennt — sichtbar, aber verschlossen, ohne Grund.
 *
 * Er liegt im Speicher dieses Tabs und geht beim Neuladen verloren, wie der
 * Schlüssel des Kontos selbst (`session.ts`).
 *
 * 0154 — was der Lauf an zweiten Hüllen der Zuteilungen versiegelt hat, geht danach hinaus (`heldGrants.ts`).
 */

import { forgetOnLeaving } from './leaving';
import { NotKept, openCopies, wasCopy, type From } from './copies';
import { writeHeld } from './heldGrants';
import { Ring } from './keys';
import { loadRoles, type RoleGraphData } from '../roles/roles';
import { heldKeyFor, openMasterWith, type Who } from './session';

export interface Keys {
  /** `null` heisst: dieser Tab hat den Schlüssel des Kontos nicht (mehr). */
  readonly ring: Ring | null;
  readonly graph: RoleGraphData;
}

/** `print`: die Rollen, aus denen der Bund lief — sagt der Dienst dasselbe, bleibt es derselbe Bund (2026-12-20). */
let cached: { readonly accountId: string; readonly keys: Keys; readonly print: string; readonly from: From } | null = null;
/* Wer zugleich fragt, läuft zusammen: die Zuteilungen auszupacken ist auf einem Telefon der teure Teil. */
const walking = new Map<string, Promise<Keys>>();
let era = 0;

/**
 * `from` (2026-12-20): `'kept'` — aus der Abschrift dieses Geräts, gleich (wirft `NotKept`, wenn es keine hat); `'service'` — was
 * der Dienst sagt. Ein Bund aus der Abschrift steht nur für den Anfang da: wer ihn will, fragt den Dienst im selben Augenblick.
 */
export function keysFor(who: Who, from: From = 'service'): Promise<Keys> {
  if (cached !== null && cached.accountId === who.accountId && (from === 'kept' || cached.from === 'service')) return Promise.resolve(cached.keys);
  const slot = `${who.accountId}|${from}`;
  const running = walking.get(slot);
  if (running !== undefined) return running;
  const mine = walk(who, from, era).finally(() => { if (walking.get(slot) === mine) walking.delete(slot); });
  walking.set(slot, mine);
  return mine;
}

async function walk(who: Who, from: From, mine: number): Promise<Keys> {
  /*
   * Notfalls von einem anderen Tab — der Schlüssel liegt nur im Speicher, aber
   * nicht nur in DIESEM. Hat keiner einen, kommt `null`, und die Ansicht fragt
   * nach dem Passwort wie bisher. 2026-12-20 — zugleich mit den Rollen gefragt, und mit ihm gehen die Abschriften auf.
   */
  const key = heldKeyFor(who);
  const copies = key.then((found) => (found === null ? false : openCopies(who))).catch(() => false);
  if (from === 'kept') await copies;

  const [graph, passwordKey] = await Promise.all([loadRoles(from), key]);

  /* Aus der Abschrift nur ein offener Bund — sonst wartet die Ansicht auf den Dienst, statt „zu" zu zeigen. */
  if (from === 'kept' && (passwordKey === null || graph.personRoleId === null)) throw new NotKept('/workspace/roles');
  if (passwordKey === null || graph.personRoleId === null) {
    // Der Graph steht trotzdem: eine Rolle ohne lesbaren Namen ist besser als
    // eine leere Seite, und der Unterschied ist sichtbar.
    return { ring: null, graph };
  }

  /* Dieselben Rollen wie zuletzt: derselbe Bund — was an ihm hängt (jede Ansicht), bleibt stehen. */
  const print = JSON.stringify([graph.personRoleId, graph.roles, graph.grants, graph.edges]);
  /* Ohne Netz antwortete auch „der Dienst" mit der Abschrift: dann wird beim nächsten Mal wieder gefragt. */
  const said: From = from === 'service' && !wasCopy('/workspace/roles') ? 'service' : 'kept';
  const same = (): Keys | null => {
    if (mine !== era || cached === null || cached.accountId !== who.accountId || cached.print !== print) return null;
    if (said === 'service') cached = { ...cached, from: 'service' };
    return cached.keys;
  };
  const had = same();
  if (had !== null) return had;

  try {
    const master = await openMasterWith(who, passwordKey);
    const ring = await Ring.walk(graph.personRoleId, master, graph.roles, graph.grants);
    master.fill(0);
    if (said === 'service') void writeHeld(who, ring.heldToWrite());

    /* Beide Wege liefen zugleich mit denselben Rollen: der erste Bund bleibt. */
    const first = same();
    if (first !== null) return first;
    const keys: Keys = { ring, graph };
    /* Was die Abschrift ergab, verdrängt nie, was der Dienst inzwischen sagte. */
    if (mine === era && (said === 'service' || cached === null || cached.accountId !== who.accountId || cached.from === 'kept')) {
      cached = { accountId: who.accountId, keys, print, from: said };
    }
    return keys;
  } catch {
    if (from === 'kept') throw new NotKept('/workspace/roles');
    // Eine Hülle ging nicht auf: fast immer ein PasswordKey aus einer anderen
    // Anmeldung. Kein Grund, den Graphen zu verstecken.
    return { ring: null, graph };
  }
}

/** 2026-12-20 — der Bund, der in diesem Tab schon offen ist (gefragt wird niemand). */
export const ringHere = (): Ring | null => cached?.keys.ring ?? null;

/** Nach jeder Änderung an Rollen oder Zuteilungen. */
export const forgetKeys = (): void => { cached = null; era += 1; walking.clear(); };

/* Leaving the account (core/leaving.ts). */
forgetOnLeaving(() => {
  forgetKeys();
});
