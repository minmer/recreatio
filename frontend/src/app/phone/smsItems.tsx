/**
 * EINE NACHRICHT DES TELEFONS FÜR DEN VERLAUF (aus `SmsApp.tsx`) — die Blase mit Karte, Bildern und
 * Werkzeugen (`itemOf`), ein Teil einer MMS (`MediaPart`, mit „Zapisz"; ein Bild öffnet die Ansicht des Gesprächs,
 * `MediaViewer` — 2026-12-06: durch alle Bilder und Filme wischen) und die Zeile unter einer
 * Gruppen-MMS (`GroupNote`).
 */

import { useContext, useEffect, useRef, useState } from 'react';

import { Icon } from '../chat/ChatKit';
import { blobOfData, GalleryContext, type ShelfFile } from '../chat/sharedMedia';
import { MediaViewer } from '../chat/MediaViewer';
import { t, useT } from '../core/i18n';
import { saveBlob } from '../core/platform';
import { toast } from '../ui/dialogs';
import { lineText } from './lines';
import { Phone, type Line, type NativeMessage, type NativePart } from './native';
import { phoneShown, samePhone } from './numbers';
import type { SmsItem } from './smsChat';
import { giveUp, notSent, sendAgain } from './unsent';
import './phone.css';

/** Wie die Nummern im Adressbuch des Telefons heissen: der Name, sonst die Nummer. */
export const nameOf = (names: ReadonlyMap<string, string>, address: string): string => names.get(address) ?? phoneShown(address);

/**
 * Mit zwei Karten: das kleine Zeichen an einer Nachricht — die Nummer des Steckplatzes (1, 2);
 * dazu, über welche eigene Nummer sie hinausging oder ankam.
 */
function simOf(m: NativeMessage, lines: readonly Line[]): { sim?: string; simTitle?: string } {
  if (lines.length < 2 || m.subId === null) return {};
  const line = lines.find((l) => l.subId === m.subId);
  if (line === undefined) return {};
  return { sim: String(line.slot + 1), simTitle: t(m.box === 'in' ? 'phoneSms.sim.in' : 'phoneSms.sim.out', { line: lineText(line) }) };
}

/** Unter einer nicht gesendeten: noch einmal, der Text zurück ins Feld, nicht mehr senden (2026-12-26). */
function UnsentTools({ m, onEdit, onChanged }: { m: NativeMessage; onEdit: (m: NativeMessage) => void; onChanged: () => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const act = (todo: () => Promise<unknown>) => { setBusy(true); void todo().finally(() => { setBusy(false); onChanged(); }); };
  const sms = m.kind === 'sms';
  return (
    <span className="ph-unsent-tools" onClick={(e) => e.stopPropagation()}>
      {sms && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => act(() => sendAgain(m))}>{t('phoneSms.mms.resend')}</button>}
      {sms && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => onEdit(m)}>{t('common.edit')}</button>}
      <button type="button" className="wk-link-btn wk-danger-link" disabled={busy} onClick={() => act(() => giveUp(m))}>{t('phoneSend.unsent.drop')}</button>
    </span>
  );
}

/** Eine Nachricht des Telefons für den Verlauf. `onEdit`: ihr Text soll zurück ins Schreibfeld. */
export function itemOf(m: NativeMessage, names: ReadonlyMap<string, string>, group: boolean, lines: readonly Line[], onChanged: () => void, onEdit: (m: NativeMessage) => void): SmsItem {
  const failed = m.box === 'failed' || m.status === 'failed';
  const sending = m.box === 'outbox' || m.box === 'queued' || m.status === 'pending';
  /* Eine Gruppen-MMS: wer sie noch bekam — ohne die eigenen Nummern der Karten. */
  const also = m.box === 'in' ? (m.also ?? []).filter((a) => !lines.some((l) => l.number !== null && l.number !== '' && samePhone(l.number, a))) : [];
  return {
    ...simOf(m, lines),
    key: m.id,
    mine: m.box !== 'in',
    at: m.date,
    body: m.pending ? '' : m.body,
    subject: m.subject,
    author: group && m.box === 'in' && m.address !== null ? nameOf(names, m.address) : null,
    authorSeed: m.address ?? undefined,
    state: failed ? 'failed' : sending ? 'sending' : null,
    media: !m.pending && m.parts.length > 0 ? m.parts.map((p) => <MediaPart key={p.partId} part={p} />) : undefined,
    files: m.pending ? undefined : m.parts.map(shelfFileOf),
    note: m.pending ? (
      <div className="ph-note">
        {t('phoneSms.mms.pending')}{' '}
        <button type="button" className="wk-link-btn" onClick={(e) => { e.stopPropagation(); void Phone.retryMms({ id: m.id }).then(() => toast(t('phoneSms.mms.downloading'))); }}>{t('common.download')}</button>
      </div>
    ) : undefined,
    tools: m.box !== 'in' && notSent(m)
      ? <UnsentTools m={m} onEdit={onEdit} onChanged={onChanged} />
      : also.length > 0 ? <GroupNote also={also} names={names} /> : undefined
  };
}

const parts = new Map<string, Promise<string | null>>();

/** Der Inhalt eines MMS-Teils als data:-Adresse — einmal je Teil geholt (`null`: nicht lesbar). */
function partData(partId: string): Promise<string | null> {
  let found = parts.get(partId);
  if (found === undefined) {
    found = Phone.part({ partId, maxBytes: 25 * 1024 * 1024 })
      .then((r) => `data:${r.type};base64,${r.data}`)
      .catch(() => null);
    parts.set(partId, found);
  }
  return found;
}

/** Ein MMS-Teil auf das Gerät — gespeichert, sagt es ein Hinweis. */
async function savePart(part: NativePart): Promise<void> {
  const blob = await blobOfData(await partData(part.partId));
  if (blob === null) throw new Error('unreadable');
  const said = await saveBlob(blob, mediaName(part));
  if (said === 'saved') toast(t('phoneSms.mms.saved'));
}

/** 2026-12-06 — ein MMS-Teil für die Ansicht des Gesprächs und „Multimedia, pliki i linki". */
function shelfFileOf(part: NativePart): ShelfFile {
  const kind = part.type.startsWith('image/') ? 'image' : part.type.startsWith('video/') ? 'video' : part.type.startsWith('audio/') ? 'audio' : 'file';
  return {
    key: part.partId,
    kind,
    name: part.name ?? (kind === 'image' ? t('phoneSms.mms.photo') : part.type),
    type: part.type,
    size: part.size > 0 ? part.size : null,
    auto: part.size <= 6 * 1024 * 1024,
    open: async () => blobOfData(await partData(part.partId)),
    save: () => savePart(part).catch(() => toast(t('phoneSms.mms.saveFailed')))
  };
}

/** Ein Bild (Film, Ton) einer MMS — erst, wenn es zu sehen ist. */
function MediaPart({ part }: { part: NativePart }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const visual = part.type.startsWith('image/') || part.type.startsWith('video/') || part.type.startsWith('audio/');
  useEffect(() => {
    if (!visual) return undefined;
    let alive = true;
    const el = box.current;
    const load = () => { void partData(part.partId).then((u) => { if (alive) setUrl(u); }); };
    if (el === null || typeof IntersectionObserver === 'undefined') { load(); return () => { alive = false; }; }
    const seen = new IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { seen.disconnect(); load(); } });
    seen.observe(el);
    return () => { alive = false; seen.disconnect(); };
  }, [part.partId, visual]);

  /* 2026-11-24 — ZAPISZ: das Bild (den Film, die Datei) einer MMS auf das Gerät. */
  const [saving, setSaving] = useState(false);
  const [big, setBig] = useState(false);
  const gallery = useContext(GalleryContext);
  const save = async () => {
    setSaving(true);
    try {
      await savePart(part);
    } catch {
      toast(t('phoneSms.mms.saveFailed'));
    } finally {
      setSaving(false);
    }
  };
  const saveButton = (
    <button type="button" className="wk-link-btn ph-media-save" disabled={saving}
      onClick={(e) => { e.stopPropagation(); void save(); }}>
      <Icon name="download" />{part.type.startsWith('image/') ? t('phoneSms.mms.savePhoto') : t('phoneSms.mms.save')}
    </button>
  );

  if (!visual) return <span className="ph-media-file">📎 {part.name ?? part.type} {saveButton}</span>;
  return (
    <div ref={box} className="ph-media">
      {url === null ? <span className="ph-media-file">{part.type.startsWith('image/') ? t('phoneSms.mms.photoLoading') : '🎞 …'}</span>
        : part.type.startsWith('image/') ? (
          /* 2026-12-04 — ein Tipp: gross (2026-12-06: die Ansicht des Gesprächs, `MediaViewer`); beim Markieren markiert er wie überall in der Zeile. */
          <button type="button" className="ph-media-open" aria-label={t('phoneSms.viewer.open')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') e.stopPropagation(); }}
            onClick={(e) => { if (e.currentTarget.closest('.is-picking') === null && gallery?.(part.partId) !== true) setBig(true); }}>
            <img src={url} alt={part.name ?? t('phoneSms.mms.photo')} loading="lazy" />
          </button>
        )
        : part.type.startsWith('video/') ? <video src={url} controls preload="metadata" />
        : <audio src={url} controls preload="metadata" />}
      {url !== null && saveButton}
      {big && <MediaViewer items={[{ ...shelfFileOf(part), messageKey: '', at: Date.now(), who: '' }]} start={0} onClose={() => setBig(false)} />}
    </div>
  );
}

/** Wie die gespeicherte Datei heisst: ihr Name aus der MMS, sonst „mms-<Datum>.<Endung>". */
function mediaName(part: NativePart): string {
  const named = (part.name ?? '').trim();
  if (named !== '' && /\.[a-z0-9]{2,5}$/i.test(named)) return named;
  const sub = part.type.split('/')[1]?.split(';')[0]?.trim() ?? '';
  const ext = sub === 'jpeg' ? 'jpg' : sub === 'quicktime' ? 'mov' : sub === '3gpp' ? '3gp' : /^[a-z0-9]{2,5}$/.test(sub) ? sub : 'bin';
  const stamp = new Date().toISOString().slice(0, 19).replace(/[-:]/g, '').replace('T', '-');
  return `${named !== '' ? named : `mms-${stamp}`}.${ext}`;
}

/**
 * 2026-11-24 — EINE GRUPPEN-MMS steht nur beim Absender; dass sie auch an andere ging, sagt
 * diese Zeile unter der Blase — aufgeklappt mit wem (Namen aus dem Adressbuch, wo es sie gibt).
 */
function GroupNote({ also, names }: { also: readonly string[]; names: ReadonlyMap<string, string> }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [found, setFound] = useState<Readonly<Record<string, string>>>({});
  useEffect(() => {
    if (!open) return undefined;
    let alive = true;
    void Phone.lookup({ numbers: also }).then((r) => { if (alive) setFound(r.names); }).catch(() => undefined);
    return () => { alive = false; };
  }, [open, also]);
  const who = also.map((a) => found[a] ?? names.get(a) ?? phoneShown(a)).join(', ');
  return (
    <div className="ph-group-note">
      <button type="button" className="wk-link-btn" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o); }}>
        <Icon name="users" />{t('phoneSms.mms.group')}
      </button>
      {open && <span className="ph-group-who">{t('phoneSms.mms.groupAlso', { who })}</span>}
    </div>
  );
}
