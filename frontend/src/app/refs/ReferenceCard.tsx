/**
 * REFERENCES — ONE OPENED ENTRY, SHORT: its title, what it says, where that is from, and the way to it. Under a slide whose word was tapped,
 * and beside a tower that rests on it.
 */

import { useT } from '../core/i18n';
import { PlaceOpen } from '../library/fetch/PlaceOpen';
import type { OpenedReference } from './openReference';

export function ReferenceCard({ reference, note, onClose }: { readonly reference: OpenedReference; readonly note?: string; readonly onClose?: () => void }) {
  const t = useT();
  const { title, definition, origin, text, sources, href } = reference;
  return (
    <aside className="wk-note" aria-label={title} data-reference={reference.ref}>
      <strong>{title}</strong>{note !== undefined && note !== '' && <small> {note}</small>}
      {definition !== '' && <p>{definition}</p>}
      {text !== '' && <blockquote>{text}</blockquote>}
      {origin !== '' && <p><small>{origin}</small></p>}
      {reference.passage !== undefined && <div><PlaceOpen text={reference.passage.place} psalms={reference.passage.psalms} quoted={reference.passage.quoted} /></div>}
      {sources.length > 0 && <ul className="wk-list">{sources.slice(0, 5).map((s, i) => <li key={i}><small>{s.role === null ? '' : `${t(`refs.card.role.${s.role}`)}: `}{s.title}</small></li>)}</ul>}
      <div className="wk-actions">
        <a className="wk-btn wk-btn-line" href={href} target="_blank" rel="noopener noreferrer">{t('refs.card.open')}</a>
        {onClose !== undefined && <button type="button" className="wk-btn wk-btn-line" onClick={onClose}>{t('common.close')}</button>}
      </div>
    </aside>
  );
}
