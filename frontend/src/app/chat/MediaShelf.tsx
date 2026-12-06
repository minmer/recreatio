/**
 * 2026-12-06 — „MULTIMEDIA, PLIKI I LINKI" (Menü ⋮ eines Gesprächs; Chat und SMS): was im Gespräch
 * geteilt wurde, nach Art in Reitern, wie „Shared media" in Telegram und „Media, files and links"
 * in Messenger:
 *
 * <pre>
 *   Zdjęcia i filmy   ein Gitter, nach Monaten, das Neueste oben — ein Tipp öffnet die Ansicht
 *                     (`MediaViewer`), in der man durch alle wischt
 *   Pliki             Name, Grösse, von wem, wann — ein Tipp speichert
 *   Dźwięki           Töne und Sprachnachrichten — ein Tipp spielt (der eine Spieler der App)
 *   Linki             der Rechner gross, die Adresse darunter — ein Tipp öffnet
 * </pre>
 *
 * Jede Zeile hat „Pokaż w czacie": die Übersicht geht zu, der Verlauf springt zur Nachricht.
 * Gezeigt wird, was vom Gespräch geladen ist; „Wczytaj wcześniejsze" holt Früheres nach.
 */

import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { fmtDate, useT } from '../core/i18n';
import { Modal } from '../ui/Modal';
import { Segment } from '../ui/Segment';
import { useBackStep } from './backStep';
import { Icon, cls, sizeOf } from './ChatKit';
import { MediaViewer } from './MediaViewer';
import { play as playSound, toggle as toggleSound, useNowPlaying } from './mediaPlayer';
import { hostOf, monthKey, type Shelf, type ShelfEntry, type ShelfLink } from './sharedMedia';

type Tab = 'media' | 'files' | 'sounds' | 'links';

export function MediaShelf({ shelf, more, onEarlier, loaded, onShow, onClose }: {
  shelf: Shelf;
  /** Gibt es frühere Nachrichten, die noch nicht geladen sind? */
  more: boolean;
  onEarlier: () => void;
  /** Wie viele Nachrichten geladen sind — ändert es sich, ist das Nachladen fertig. */
  loaded: number;
  /** Zur Nachricht im Verlauf (die Übersicht ist dann schon zu). */
  onShow: (messageKey: string) => void;
  onClose: () => void;
}) {
  const t = useT();
  const counts: Record<Tab, number> = { media: shelf.media.length, files: shelf.files.length, sounds: shelf.sounds.length, links: shelf.links.length };
  /* Zuerst der erste Reiter, in dem etwas liegt. */
  const [tab, setTab] = useState<Tab>(() => (['media', 'files', 'sounds', 'links'] as const).find((k) => counts[k] > 0) ?? 'media');
  const [viewing, setViewing] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  useBackStep(onClose);

  useEffect(() => { setAsking(false); }, [loaded]);
  useEffect(() => {
    if (!asking) return undefined;
    const timer = window.setTimeout(() => setAsking(false), 8000);
    return () => window.clearTimeout(timer);
  }, [asking]);

  const show = (messageKey: string) => {
    setViewing(null);
    onClose();
    onShow(messageKey);
  };

  const options = (['media', 'files', 'sounds', 'links'] as const).map((value) => ({ value, label: t(`chat.shelf.tab.${value}`, { n: counts[value] }) }));

  let body: ReactNode;
  if (counts[tab] === 0) {
    body = <p className="ch-shelf-empty">{t(`chat.shelf.empty.${tab}`)}</p>;
  } else if (tab === 'media') {
    body = <MediaGrid media={shelf.media} onOpen={setViewing} />;
  } else if (tab === 'links') {
    body = <ul className="ch-shelf-list">{[...shelf.links].reverse().map((link) => <LinkRow key={link.key} link={link} onShow={show} />)}</ul>;
  } else {
    const list = tab === 'files' ? shelf.files : shelf.sounds;
    body = <ul className="ch-shelf-list">{[...list].reverse().map((entry) => <FileRow key={entry.key} entry={entry} onShow={show} />)}</ul>;
  }

  return (
    <Modal title={t('chat.shelf.title')} wide onClose={onClose}>
      <div className="ch-shelf">
        <div className="ch-shelf-tabs">
          <Segment now={tab} options={options} busy={false} onPick={setTab} />
        </div>
        {body}
        {more && (
          <div className="ch-shelf-more">
            <span className="wk-hint">{t('chat.shelf.partial')}</span>
            <button type="button" className="wk-btn wk-btn-quiet" disabled={asking} onClick={() => { setAsking(true); onEarlier(); }}>
              {asking ? t('common.loading') : t('chat.shelf.earlier')}
            </button>
          </div>
        )}
      </div>
      {viewing !== null && (
        <MediaViewer items={shelf.media} start={viewing} onClose={() => setViewing(null)} onShow={(entry) => show(entry.messageKey)} />
      )}
    </Modal>
  );
}

/** Das Gitter: nach Monaten, das Neueste oben. */
function MediaGrid({ media, onOpen }: { media: readonly ShelfEntry[]; onOpen: (index: number) => void }) {
  const t = useT();
  const months = useMemo(() => {
    const out: { key: string; label: string; items: { entry: ShelfEntry; index: number }[] }[] = [];
    for (let i = media.length - 1; i >= 0; i--) {
      const entry = media[i];
      const key = monthKey(entry.at);
      let month = out[out.length - 1];
      if (month === undefined || month.key !== key) {
        const label = fmtDate(entry.at, { month: 'long', year: 'numeric' }, t.lang);
        month = { key, label: label.charAt(0).toLocaleUpperCase(t.locale) + label.slice(1), items: [] };
        out.push(month);
      }
      month.items.push({ entry, index: i });
    }
    return out;
  }, [media, t]);
  return (
    <div className="ch-shelf-months">
      {months.map((month) => (
        <section key={month.key} className="ch-shelf-month">
          <h3 className="ch-shelf-month-head">{month.label}</h3>
          <div className="ch-shelf-grid">
            {month.items.map(({ entry, index }) => <Tile key={entry.key} entry={entry} onOpen={() => onOpen(index)} />)}
          </div>
        </section>
      ))}
    </div>
  );
}

/** Ein Feld des Gitters — das Bild erst, wenn es zu sehen ist (und nicht zu gross). */
function Tile({ entry, onOpen }: { entry: ShelfEntry; onOpen: () => void }) {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const spot = useRef<HTMLButtonElement | null>(null);
  const thumb = entry.kind === 'image' && entry.auto;
  const open = useRef(entry.open);
  open.current = entry.open;
  useEffect(() => {
    const el = spot.current;
    if (!thumb || el === null) return undefined;
    let alive = true;
    let made: string | null = null;
    const load = () => {
      void open.current().catch(() => null).then((blob) => {
        if (!alive || blob === null) return;
        made = URL.createObjectURL(blob);
        setUrl(made);
      });
    };
    if (typeof IntersectionObserver === 'undefined') load();
    const watch = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver((seen) => {
      if (seen.some((s) => s.isIntersecting)) { watch?.disconnect(); load(); }
    }, { rootMargin: '200px' });
    watch?.observe(el);
    return () => { alive = false; watch?.disconnect(); if (made !== null) URL.revokeObjectURL(made); };
  }, [entry.key, thumb]);
  const label = t(entry.kind === 'video' ? 'chat.shelf.openVideo' : 'chat.shelf.openPhoto', { name: entry.name, who: entry.who });
  return (
    <button ref={spot} type="button" className={cls('ch-shelf-tile', entry.kind === 'video' && 'is-video')} onClick={onOpen} aria-label={label} title={label}>
      {url !== null ? <img src={url} alt="" loading="lazy" /> : <Icon name={entry.kind === 'video' ? 'play' : 'image'} />}
      {entry.kind === 'video' && url === null && entry.size !== null && <small>{sizeOf(entry.size)}</small>}
      {entry.kind === 'video' && <span className="ch-shelf-badge"><Icon name="play" /></span>}
    </button>
  );
}

/** Von wem und wann — unter jedem Eintrag einer Liste. */
function whoWhen(who: string, at: number, lang: Parameters<typeof fmtDate>[2]): string {
  return `${who} · ${fmtDate(at, { day: 'numeric', month: 'short', year: 'numeric' }, lang)}`;
}

function ShowButton({ messageKey, onShow }: { messageKey: string; onShow: (key: string) => void }) {
  const t = useT();
  return (
    <button type="button" className="ch-icon-btn ch-shelf-show" onClick={() => onShow(messageKey)} aria-label={t('chat.viewer.show')} title={t('chat.viewer.show')}>
      <Icon name="chat" />
    </button>
  );
}

/** Eine Datei oder ein Ton: ein Tipp speichert (Datei) oder spielt (Ton). */
function FileRow({ entry, onShow }: { entry: ShelfEntry; onShow: (key: string) => void }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const now = useNowPlaying();
  const sound = entry.kind === 'audio' || entry.kind === 'voice';
  const playing = now?.key === entry.key && now.playing;
  const title = entry.kind === 'voice' ? t('chat.file.voice') : entry.name;
  const act = async () => {
    setBusy(true);
    setFailed(false);
    try {
      if (!sound) { await entry.save(); return; }
      if (now?.key === entry.key) { toggleSound(); return; }
      const blob = await entry.open();
      if (blob === null) throw new Error('unreadable');
      playSound({ key: entry.key, title, blob });
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li className="ch-shelf-row">
      <button type="button" className="ch-shelf-main" disabled={busy} onClick={() => void act()}
        title={sound ? (playing ? t('chat.player.pause') : t('chat.player.play')) : t('chat.file.downloadName', { name: entry.name })}>
        <span className="ch-file-ic"><Icon name={busy ? 'clock' : sound ? (playing ? 'pause' : entry.kind === 'voice' ? 'mic' : 'play') : 'download'} /></span>
        <span className="ch-file-text">
          <span className="ch-file-name">{title}</span>
          <small>{failed ? t('chat.shelf.failed') : [entry.size === null ? null : sizeOf(entry.size), whoWhen(entry.who, entry.at, t.lang)].filter(Boolean).join(' · ')}</small>
        </span>
      </button>
      <ShowButton messageKey={entry.messageKey} onShow={onShow} />
    </li>
  );
}

function LinkRow({ link, onShow }: { link: ShelfLink; onShow: (key: string) => void }) {
  const t = useT();
  const own = link.href.startsWith('#');
  const host = hostOf(link.href);
  return (
    <li className="ch-shelf-row">
      <a className="ch-shelf-main" href={link.href} {...(own ? {} : { target: '_blank', rel: 'noopener noreferrer' })}>
        <span className="ch-file-ic ch-shelf-link-ic"><Icon name={own ? 'home' : 'link'} /></span>
        <span className="ch-file-text">
          <span className="ch-file-name">{own ? t('chat.shelf.ownLink') : host || link.text}</span>
          <span className="ch-shelf-href">{link.text}</span>
          <small>{whoWhen(link.who, link.at, t.lang)}</small>
        </span>
      </a>
      <ShowButton messageKey={link.messageKey} onShow={onShow} />
    </li>
  );
}
