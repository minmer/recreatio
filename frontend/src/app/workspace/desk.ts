/**
 * Was der Arbeitsplatz vom Dienst holt.
 *
 * EINE Adresse für alle Kacheln (`GET /workspace`). Vier Abfragen wären vier
 * Ladezustände auf einem Bild, und drei davon sähen nach Fehlern aus, solange
 * die vierte läuft.
 */

import { callFrom, type From } from '../core/copies';
import { call, WorkspaceError } from '../core/session';
import { addressAct, addressLeader, normalPath, ringForActs } from '../roles/actRing';
import { signAct } from '../roles/roleAct';
import type { PageSealInfo } from '../pages/pageSeal';

/** Eine Rolle dieses Kontos. Der Anzeigename ist versiegelt — hier steht die Art. */
export interface RoleCard {
  readonly id: string;
  readonly kind: 'account' | 'person' | 'role' | 'group';

  /** Das KONTO selbst (0040). Es hält nur Personen und bekommt nichts. */
  readonly isPersonal: boolean;

  /** Wie weit unter dem Konto: 1 sind die Personen, die es selbst hält. */
  readonly depth: number;
}

/**
 * Wer etwas übernehmen kann — eine Adresse, eine Seite. Alle meine Rollen
 * AUSSER dem Konto: der Dienst lehnt es ohnehin ab, und eine Auswahl, die
 * mit einer Absage endet, ist eine Falle.
 */
export const takers = (roles: readonly RoleCard[]): readonly RoleCard[] =>
  roles.filter((role) => !role.isPersonal);

/**
 * Die Art, solange der Name versiegelt ist. EINE Stelle — vorher stand
 * dieselbe Liste dreimal, und „Twoja rola osobista" hiess dort, was jetzt
 * das Konto ist.
 */
export const kindName = (role: RoleCard): string =>
  role.isPersonal ? 'Konto'
  : role.kind === 'role' ? 'Rola'
  : role.kind === 'group' ? 'Grupa'
  : role.depth === 1 ? 'Ty'
  : 'Osoba';

/**
 * Eine Adresse, die eine meiner Rollen führt.
 *
 * `aliasOf` und `host` sind die zweiten Wege hierher. Der Dienst schickt sie
 * als `null`, wenn es keinen gibt — dieser Dienst lässt Nullen stehen, anders
 * als der Altbestand, wo ein leeres Feld schlicht fehlt.
 */
export interface PageCard {
  readonly path: string;
  readonly roleId: string;
  readonly claimedAt: string;

  /** Worauf dieser Eintrag zeigt — `null`, wenn er selbst die Seite ist. */
  readonly aliasOf: string | null;

  /** Eine eigene Domain, die hierher zeigt, oder `null`. */
  readonly host: string | null;

  /** 0082 — „Wybór na stronie" (JSON, `pageSubject.tsx`) — oder `null`. */
  readonly subject?: string | null;

  /** NUR MIT ZUGANG (0051): die Bereiche, an die die Seite gebunden ist. Leer heisst öffentlich. */
  readonly accessAreaIds?: readonly string[];

  /** 0106 — der Titel der Seite (`null`: noch keiner). */
  readonly title: string | null;

  /** 0121 — versiegelt: die Hüllen ihres Schlüssels. Titel und Wybór sind hier schon geöffnet (oder `null`). */
  readonly seal?: PageSealInfo | null;
}

/**
 * 0106 — EINE SEITE, AUF DER DIESES KONTO ARBEITET, OHNE SIE ZU FÜHREN:
 * `area` — nur mit Zugang, für einen Bereich, den es liest (die Seite der
 * Animatoren); `seat` — die Seite seines eigenen Links (der Kandydat mit Konto).
 */
interface OpenPageCard {
  readonly path: string;
  readonly title: string | null;
  readonly why: 'area' | 'seat';
  /** 0121 — versiegelt (der Titel ist schon geöffnet, oder `null`). */
  readonly seal?: PageSealInfo | null;
}

/** 0169 — a page in the bin (`pages/pageBin.ts`). */
export interface BinCard {
  readonly path: string;
  readonly title: string | null;
  readonly seal?: PageSealInfo | null;
  readonly roleId: string;
  /** The day it is removed for good. */
  readonly until: string;
}

export interface Desk {
  readonly roles: readonly RoleCard[];
  readonly pages: readonly PageCard[];

  /** 0106 — die Seiten, auf denen dieses Konto arbeitet, ohne sie zu führen. */
  readonly open: readonly OpenPageCard[];

  /** 0169 — the pages in the bin; `null`, or missing: this service has no bin yet, and nothing of it is shown. */
  readonly bin?: readonly BinCard[] | null;
}

/** What a page is called: its title, else its address. */
export const pageName = (path: string, title: string | null | undefined): string =>
  title != null && title.trim() !== '' ? title.trim() : path === '' ? 'recreatio.pl' : path;

/**
 * 0106 — FÜHRT DIESES KONTO KEINE SEITE (ein Animator, ein Kandydat mit Konto),
 * arbeitet es auf vorbereiteten Seiten: der Warsztat zeigt zuerst sie, und
 * nicht das Anlegen von Seiten und Formularen, mit denen es nichts anfangen kann.
 */
export const leadsNoPage = (desk: Pick<Desk, 'pages'>): boolean => desk.pages.every((one) => one.aliasOf !== null);

/**
 * 0121 — VERSIEGELTE SEITEN kommen mit versiegeltem Titel und Wybór: hier
 * geöffnet, mit dem Schlüssel, den dieser Browser hat. Wer keinen hat, sieht
 * die Adresse (Titel `null`).
 */
export async function loadDesk(from: From = 'service'): Promise<Desk> {
  const desk = await callFrom<Desk>(from, '/workspace');
  if (![...desk.pages, ...desk.open, ...(desk.bin ?? [])].some((one) => one.seal != null)) return desk;

  const { openSealedTitle, openSealedSubject } = await import('../pages/pageSeal');
  return {
    ...desk,
    pages: await Promise.all(desk.pages.map(async (one) => (one.seal == null ? one : {
      ...one,
      title: await openSealedTitle(one.title, one.seal).catch(() => null),
      subject: await openSealedSubject(one.subject, one.seal).catch(() => null)
    }))),
    open: await Promise.all(desk.open.map(async (one) => (one.seal == null ? one : {
      ...one,
      title: await openSealedTitle(one.title, one.seal).catch(() => null)
    }))),
    bin: desk.bin == null ? null : await Promise.all(desk.bin.map(async (one) => (one.seal == null ? one : {
      ...one,
      title: await openSealedTitle(one.title, one.seal).catch(() => null)
    })))
  };
}

/**
 * Eine Adresse übernehmen.
 *
 * Drei Angaben, und die dritte ist die, die man leicht vergisst: NICHT ich
 * werde verantwortlich, sondern eine meiner Rollen. Ein Mensch geht, ein Amt
 * bleibt — und die Adresse wandert mit dem Amt.
 */
/**
 * Was der Dienst auf ein Übernehmen antwortet — und das ist NICHT die ganze
 * Karte.
 *
 * `host` steht hier absichtlich nicht, denn die Antwort enthält es nicht. Sie
 * als <see cref="PageCard"/> auszugeben hiesse, ein Feld zu versprechen, das
 * zur Laufzeit `undefined` ist: der Übersetzer liesse `page.host` durch, und
 * gefunden würde es erst auf dem Bild. Wer die ganze Zeile braucht, lädt den
 * Arbeitsplatz neu — dort kommt sie vollständig.
 */
interface Claimed {
  readonly path: string;
  readonly roleId: string;
  readonly claimedAt: string;
}

export const claimSlug = (path: string, code: string, roleId: string): Promise<Claimed> =>
  call<Claimed>('/workspace/slug/claim', {
    method: 'POST',
    body: JSON.stringify({ path, code, roleId })
  });

/**
 * Einen Alias erklären — einen zweiten Weg auf eine Seite, die ich führe.
 *
 * Kein Code, weil nichts zu vergeben ist: die Zeile ist von Anfang an vergeben,
 * an eine Rolle, die das Ziel schon führt.
 */
export async function declareAlias(
  path: string, target: string, roleId: string
): Promise<Claimed & { readonly aliasOf: string }> {
  /*
   * A5 (Phase 0) — unterschrieben für die Rolle, die das ZIEL führt, und für die des Elternpfads, wenn es eine
   * andere ist. Der Dienst prüft die zweite nur dann.
   */
  const subject = `alias:${normalPath(path)}:${normalPath(target)}:${roleId.toLowerCase()}`;
  const parent = normalPath(path).split('/').slice(0, -1).join('/');
  /* Auch die Startadresse ('') ist ein Elternpfad — der Dienst fragt sie genauso. */
  const [onTarget, onParent] = await Promise.all([addressLeader(target), addressLeader(parent)]);
  const ring = onTarget === null ? null : await ringForActs();
  const act = ring === null || onTarget === null ? undefined : await signAct(ring, 'address-alias', onTarget.roleId, subject);
  const parentAct = ring === null || onParent === null || onParent.roleId === onTarget?.roleId ? undefined
    : await signAct(ring, 'address-alias', onParent.roleId, subject);
  return call<Claimed & { readonly aliasOf: string }>('/workspace/alias', {
    method: 'POST',
    body: JSON.stringify({ path, target, roleId, act, parentAct })
  });
}

/**
 * Eine Unteradresse umhängen — mitsamt allem darunter.
 *
 * <b>Der Inhalt zieht nicht um.</b> Text, Bausteine und Formularfelder hängen
 * an der Kennung, nicht am Pfad; was sich ändert, ist die Adresse. Verweise
 * (`alias_of`) ziehen mit, sonst zeigten sie danach ins Leere.
 */
export const moveSlug = (
  path: string, newPath: string
): Promise<{ path: string; moved: number | false; /** 0169 — pages in the bin that moved along. */ binned?: number }> =>
  call('/workspace/slug/move', {
    method: 'POST',
    body: JSON.stringify({ path, newPath })
  });

/** WER EINE SEITE ÖFFNEN DARF — die Bereiche (0051). Leer macht sie öffentlich. */
export async function setPageAreas(path: string, areaIds: readonly string[]): Promise<{ path: string; areaIds: string[] }> {
  /*
   * A6 (Phase 0) — FÄLLT EIN BEREICH WEG, braucht es die Unterschrift der Rolle, die die Adresse führt. Wer sie nicht
   * führt, schickt keine: Hinzufügen darf jeder, der hier schreibt, und das Wegnehmen lehnt der Dienst mit Grund ab.
   */
  const ids = [...new Set(areaIds.map((id) => id.toLowerCase()))].sort();
  const act = await addressAct(path, 'address-audience', (l) => `audience:${l.path}:${ids.join(',')}`)
    .catch((e: unknown) => { if (e instanceof WorkspaceError) return undefined; throw e; });
  return call('/workspace/slug/areas', {
    method: 'POST',
    body: JSON.stringify({ path, areaIds, act })
  });
}

/** Eine eigene Domain anhängen — oder sie abnehmen (`host` = `null`). */
export async function bindDomain(path: string, host: string | null): Promise<{ path: string; host: string | null }> {
  /* A5 (Phase 0) — ein Name für die Adresse: unterschrieben für die Rolle, die sie führt. */
  const name = (host ?? '').trim().toLowerCase();
  const act = await addressAct(path, 'address-domain', (l) => `domain:${l.path}:${name === '' || name === '-' ? '-' : name}`);
  return call('/workspace/domain', {
    method: 'POST',
    body: JSON.stringify({ path, host, act })
  });
}
