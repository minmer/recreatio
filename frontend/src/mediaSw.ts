/**
 * 2026-12-11 — DER SERVICE WORKER DER MEDIEN (`media-sw.js`, documentation/cogita-layers/DESIGN.md §5, D6).
 *
 * `<audio>` und `<video>` holen eine Datei in Bereichen (`Range`). Die Datei liegt beim Dienst versiegelt in Stücken
 * (`cogita/media/mediaSeal.ts`). Dieser Worker beantwortet die Bereichsanfragen der Seite auf `./media-stream/<strom>`:
 * er holt NUR die Stücke, die den Bereich decken (selbst mit `Range` beim Dienst, oder aus dem Cache des Geräts, wenn die
 * Baza ohne Netz gehalten wird), öffnet sie und schneidet heraus — nie die ganze Datei im Speicher.
 *
 * Den Schlüssel bekommt er von der Seite, die spielt (`mediaStore.ts`, Nachricht `media-register`): den Schlüssel EINER Datei,
 * nie den des Bereichs. Er hält ihn nur im Speicher; wird der Worker schlafen gelegt und wieder geweckt, fragt er die Seite
 * noch einmal (`media-need`) — auf die Platte kommt kein Schlüssel.
 *
 * Gebaut wird er mit esbuild zu EINER Datei ohne Importe (`vite.config.ts`, `mediaWorker`): ein Service Worker als Modul geht
 * nicht in jedem Browser. Die Sprachen der App braucht er nicht (`core/i18n` wird dabei durch einen Platzhalter ersetzt).
 */

import { mediaCacheUrl, openMediaPiece, pieceSpan, rangePieces, readRange, type MediaLayout } from './app/cogita/media/mediaSeal';

/* Die Typen des Workers stehen nicht in der DOM-Bibliothek des Projekts — nur, was hier gebraucht wird. */
interface ExtendableEventLike extends Event { waitUntil(p: Promise<unknown>): void }
interface FetchEventLike extends ExtendableEventLike { readonly request: Request; readonly clientId: string; respondWith(r: Promise<Response> | Response): void }
interface MessageEventLike extends ExtendableEventLike { readonly data: unknown; readonly ports: readonly MessagePort[] }
interface ClientLike { readonly id: string; postMessage(message: unknown, transfer: Transferable[]): void }
interface WorkerScope {
  readonly registration: { readonly scope: string };
  readonly clients: { get(id: string): Promise<ClientLike | undefined>; matchAll(o?: { type?: string; includeUncontrolled?: boolean }): Promise<readonly ClientLike[]>; claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', fn: (e: ExtendableEventLike) => void): void;
  addEventListener(type: 'fetch', fn: (e: FetchEventLike) => void): void;
  addEventListener(type: 'message', fn: (e: MessageEventLike) => void): void;
}
const sw = self as unknown as WorkerScope;

/** Was die Seite über einen Strom sagt. */
interface Registration {
  readonly url: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly credentials: RequestCredentials;
  readonly fileId: string;
  readonly key: Uint8Array;
  readonly layout: MediaLayout;
  /** Der Cache des Geräts (`rc-media-<baza>`), wenn die Baza ohne Netz gehalten wird. */
  readonly cache?: string;
}

const streams = new Map<string, Registration>();
/* Die zuletzt geöffneten Stücke — der Browser fragt oft dieselbe Stelle zweimal (Anfang, Ende, wieder Anfang). */
const recent: { key: string; plain: Uint8Array }[] = [];
const RECENT = 3;

sw.addEventListener('install', () => { void sw.skipWaiting(); });
sw.addEventListener('activate', (e) => e.waitUntil(sw.clients.claim()));

const readRegistration = (raw: unknown): Registration | null => {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Partial<Registration>;
  if (typeof r.url !== 'string' || typeof r.fileId !== 'string' || !(r.key instanceof Uint8Array) || typeof r.layout !== 'object' || r.layout === null) return null;
  return {
    url: r.url, headers: r.headers ?? {}, credentials: r.credentials ?? 'include', fileId: r.fileId, key: r.key, layout: r.layout,
    ...(typeof r.cache === 'string' ? { cache: r.cache } : {})
  };
};

sw.addEventListener('message', (e) => {
  const data = e.data as { type?: unknown; stream?: unknown; reg?: unknown } | null;
  if (data === null || typeof data !== 'object' || typeof data.stream !== 'string') return;
  if (data.type === 'media-register') {
    const reg = readRegistration(data.reg);
    if (reg !== null) streams.set(data.stream, reg);
    e.ports[0]?.postMessage({ ok: reg !== null });
  } else if (data.type === 'media-release') {
    streams.delete(data.stream);
    e.ports[0]?.postMessage({ ok: true });
  }
});

/** Ein geweckter Worker kennt den Strom nicht mehr: die Seite fragen (erst die anfragende, dann alle). */
async function askPages(stream: string, clientId: string): Promise<Registration | null> {
  const ask = (client: ClientLike) => new Promise<Registration | null>((resolve) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 3000);
    channel.port1.onmessage = (m) => { clearTimeout(timer); channel.port1.close(); resolve(readRegistration((m.data as { reg?: unknown } | null)?.reg)); };
    client.postMessage({ type: 'media-need', stream }, [channel.port2]);
  });
  const first = clientId === '' ? undefined : await sw.clients.get(clientId);
  const all = [...(first === undefined ? [] : [first]), ...(await sw.clients.matchAll({ type: 'window' })).filter((c) => c.id !== first?.id)];
  for (const client of all) {
    const reg = await ask(client);
    if (reg !== null) { streams.set(stream, reg); return reg; }
  }
  return null;
}

/** Ein Stück, versiegelt: aus dem Cache des Geräts, sonst vom Dienst (nur seine Bytes, mit `Range`). */
async function sealedPiece(reg: Registration, i: number): Promise<Uint8Array> {
  if (reg.cache !== undefined) {
    const hit = await caches.open(reg.cache).then((c) => c.match(mediaCacheUrl(reg.fileId, i))).catch(() => undefined);
    if (hit !== undefined) return new Uint8Array(await hit.arrayBuffer());
  }
  const span = pieceSpan(reg.layout, i);
  const response = await fetch(reg.url, {
    credentials: reg.credentials,
    headers: { ...reg.headers, Range: `bytes=${span.from}-${span.from + span.length - 1}` }
  });
  if (!response.ok) throw new Error(`media piece ${i}: ${response.status}`);
  const bytes = new Uint8Array(await response.arrayBuffer());
  /* Ein Dienst ohne `Range` schickt alles (200): dann das Stück herausschneiden. */
  const piece = response.status === 206 ? bytes : bytes.subarray(span.from, span.from + span.length);
  if (piece.length !== span.length) throw new Error(`media piece ${i}: length`);
  return piece;
}

async function plainPiece(reg: Registration, stream: string, i: number): Promise<Uint8Array> {
  const key = `${stream}:${i}`;
  const had = recent.find((r) => r.key === key);
  if (had !== undefined) return had.plain;
  const plain = await openMediaPiece({ fileId: reg.fileId, key: reg.key }, i, reg.layout.pieces, await sealedPiece(reg, i));
  recent.push({ key, plain });
  if (recent.length > RECENT) recent.shift();
  return plain;
}

async function answer(e: FetchEventLike, stream: string): Promise<Response> {
  const reg = streams.get(stream) ?? await askPages(stream, e.clientId);
  if (reg === null) return new Response(null, { status: 404 });
  const size = reg.layout.head.size;
  const asked = e.request.headers.get('Range');
  const range = readRange(asked, size);
  if (asked !== null && asked !== '' && range === null && size > 0) {
    return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${size}` } });
  }
  const from = range?.from ?? 0;
  const to = range?.to ?? size - 1;
  const cuts = rangePieces(reg.layout, from, to);
  let next = 0;
  /* Gezogen, nicht geschoben: ein Stück wird erst geholt, wenn der Spieler es liest — bricht er ab, endet auch das Holen. */
  const body = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const cut = cuts[next];
      if (cut === undefined) { controller.close(); return; }
      next += 1;
      try {
        controller.enqueue((await plainPiece(reg, stream, cut.i)).slice(cut.from, cut.to));
      } catch (error) {
        controller.error(error);
      }
    }
  });
  const headers: Record<string, string> = {
    'Content-Type': reg.layout.head.type,
    'Content-Length': String(size === 0 ? 0 : to - from + 1),
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-store'
  };
  if (range === null) return new Response(body, { status: 200, headers });
  return new Response(body, { status: 206, headers: { ...headers, 'Content-Range': `bytes ${from}-${to}/${size}` } });
}

sw.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const at = url.pathname.lastIndexOf('/media-stream/');
  if (at < 0 || url.origin !== new URL(sw.registration.scope).origin) return;
  const stream = url.pathname.slice(at + '/media-stream/'.length);
  if (!/^[A-Za-z0-9_-]{8,80}$/.test(stream)) return;
  e.respondWith(answer(e, stream).catch(() => new Response(null, { status: 502 })));
});
