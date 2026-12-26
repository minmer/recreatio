/**
 * MEHRERE NACHRICHTEN AUF EINMAL (2026-10-18) — lange drücken wählt eine, dann
 * wählt jeder kurze Tipp weitere; „Wyświetl" zeigt sie gross (A− / A+, am Konto
 * gemerkt), „Kopiuj" nimmt ihren Text mit. Im Gespräch auf dem Telefon und im
 * Archiv, auch im Browser. Die Leiste darüber ist die des Chats (`SmsLog`).
 */

import { useEffect, useRef, type CSSProperties, type MouseEvent, type PointerEvent } from 'react';

import { fmtDate, t, useT } from '../core/i18n';
import { useRemembered } from '../core/prefs';
import { toast } from '../ui/dialogs';
import { Icon } from '../ui/icons';
import { Fullscreen } from '../ui/Modal';

/** Was der Leser zeigt: wer, wann, was. */
export interface Readable {
  readonly key: string;
  readonly who: string;
  readonly at: number;
  readonly body: string;
}

const LONG_MS = 450;

/**
 * Ein langer Druck hat ausgelöst, und der Finger liegt noch: was danach kommt (der Klick beim Loslassen, das Menü des
 * Systems), gehört zu diesem Druck und tut nichts mehr. Für das ganze Fenster, nicht nur für die Zeile — sie kann
 * inzwischen woanders stehen, und unter dem Finger liegt eine andere. Der nächste Druck beginnt von vorn.
 */
let held = false;
function holdPress(): void {
  if (held) return;
  held = true;
  let timer: number | null = null;
  const end = () => {
    held = false;
    if (timer !== null) window.clearTimeout(timer);
    window.removeEventListener('click', eat, true);
    window.removeEventListener('pointerdown', end, true);
    window.removeEventListener('pointerup', up, true);
  };
  const up = () => { timer ??= window.setTimeout(end, 400); };
  const eat = (e: Event) => {
    /* Mit der Tastatur (Enter auf einem Verweis) hat niemand lange gedrückt. */
    if ((e as globalThis.MouseEvent).detail === 0) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    end();
  };
  window.addEventListener('click', eat, true);
  window.addEventListener('pointerdown', end, true);
  window.addEventListener('pointerup', up, true);
}

/**
 * Lange drücken (oder die rechte Maustaste): `onLong`; ein kurzer Tipp: `onTap`.
 * Wer beim Drücken rollt, hat nicht gedrückt.
 *
 * 2026-12-26 — auch AUF einem Verweis, einer Nummer oder einer Adresse in der Nachricht: der lange Druck markiert
 * die Nachricht, und der Klick danach öffnet nichts mehr (`holdPress`).
 */
export function usePress(onLong: () => void, onTap: () => void) {
  const timer = useRef<number | null>(null);
  const start = useRef<{ x: number; y: number } | null>(null);
  const stop = () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
    timer.current = null;
  };
  const long = () => { stop(); if (held) return; holdPress(); onLong(); };
  /* Verschwindet die Zeile während des Drückens, löst es nichts mehr aus. */
  useEffect(() => stop, []);
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button !== 0) return;
      start.current = { x: e.clientX, y: e.clientY };
      stop();
      timer.current = window.setTimeout(long, LONG_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      if (start.current !== null && Math.hypot(e.clientX - start.current.x, e.clientY - start.current.y) > 10) stop();
    },
    onPointerUp: stop,
    onPointerCancel: stop,
    onPointerLeave: stop,
    onContextMenu: (e: MouseEvent) => {
      e.preventDefault();
      long();
    },
    onClick: () => onTap()
  };
}

const stamp = (at: number) => fmtDate(new Date(at), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/** Was kopiert wird: mit „wer und wann" über jeder Nachricht, oder nur die Texte. */
const readableText = (items: readonly Readable[], withWho: boolean): string =>
  items.map((m) => (withWho ? `${m.who} (${stamp(m.at)}):\n${m.body}` : m.body)).join('\n\n');

/** Der Text der gewählten Nachrichten — zum Einfügen anderswo. */
export function copyReadable(items: readonly Readable[], withWho = true): void {
  const text = readableText(items, withWho);
  void navigator.clipboard?.writeText(text).then(() => toast(items.length === 1 ? t('phone.reading.copiedOne') : t('phone.reading.copiedMany', { count: items.length })))
    .catch(() => toast(t('phone.reading.copyFailed')));
}

const SIZES = { min: 0.8, max: 4, step: 0.2 };
const readerStyle = (scale: number) => ({ '--ph-reader-scale': String(scale) } as CSSProperties);

/** DIE GEWÄHLTEN GROSS — zum Lesen, zum Vorzeigen; die Grösse bleibt gemerkt. */
export function MessageReader({ title, items, onClose, withWho = true }: { title: string; items: readonly Readable[]; onClose: () => void; withWho?: boolean }) {
  const t = useT();
  const [scaleText, setScale] = useRemembered('sms.reader', '1.6');
  const scale = Math.min(SIZES.max, Math.max(SIZES.min, Number(scaleText) || 1.6));
  const change = (by: number) => setScale(String(Math.round(Math.min(SIZES.max, Math.max(SIZES.min, scale + by)) * 10) / 10));
  return (
    <Fullscreen title={title} onClose={onClose}>
      <div className="ph-reader-tools" role="group" aria-label={t('phone.reading.size')}>
        <button type="button" className="wk-btn wk-btn-quiet" aria-label={t('phone.reading.smaller')} disabled={scale <= SIZES.min} onClick={() => change(-SIZES.step)}>A−</button>
        <span className="ph-reader-size">{Math.round(scale * 100)}%</span>
        <button type="button" className="wk-btn wk-btn-quiet" aria-label={t('phone.reading.larger')} disabled={scale >= SIZES.max} onClick={() => change(SIZES.step)}>A+</button>
        <button type="button" className="wk-btn wk-btn-quiet" onClick={() => copyReadable(items, withWho)}><Icon name="copy" />{t('common.copy')}</button>
      </div>
      <div className="ph-reader" style={readerStyle(scale)}>
        {items.map((m) => (
          <article key={m.key} className="ph-reader-msg">
            <header>{m.who} · {stamp(m.at)}</header>
            <p>{m.body}</p>
          </article>
        ))}
      </div>
    </Fullscreen>
  );
}
