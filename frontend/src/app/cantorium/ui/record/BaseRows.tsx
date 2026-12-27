/**
 * 2026-12-27 — VOICES THAT ARE THERE ALREADY (documentation/CANTORIUM.md "A song of a wider circle"): finished voices of the base as quiet rows
 * with the name of their circle. Each is heard in my headphones or not; from here nothing about them can be changed.
 */
import { useId } from 'react';
import { useT } from '../../../core/i18n';
import { Icon } from '../../../ui/icons';
import { useBase, type BaseVoice } from '../session/baseVoices';
import { whereWords } from '../rowNames';

/** „Anna · an octave lower" of a voice of the base. */
export const baseWho = (t: ReturnType<typeof useT>, v: BaseVoice): string =>
  [v.line.singer, v.line.transpose === 0 ? '' : whereWords(t, v.line.transpose)].filter((x) => x !== '').join(' · ');

export function BaseRows({ playing, onPlay, busy }: { playing: string | null; onPlay: (v: BaseVoice) => void; busy: boolean }) {
  const t = useT(), base = useBase(), titleId = useId();
  if (base.voices.length === 0) return null;
  return (
    <section className="ct-base" aria-labelledby={titleId} data-ct="base-voices">
      <h2 className="wk-h3" id={titleId}>{t('cantorium.base.title')}</h2>
      <p className="ct-lede">{t('cantorium.base.lede')}</p>
      <ul className="ct-base-list">
        {base.voices.map((v) => {
          const on = base.heard.has(v.id), who = baseWho(t, v), name = [v.name, who].filter((x) => x !== '').join(' · ');
          return (
            <li key={v.id} className="ct-base-row" data-ct-base={v.line.id}>
              <button type="button" className="wk-icon-btn" aria-label={t('cantorium.base.play', { name })} title={t('cantorium.base.play', { name })} disabled={busy} onClick={() => onPlay(v)}><Icon name={playing === v.id ? 'pause' : 'play'} /></button>
              <span className="ct-base-name"><b>{v.name}</b>{who !== '' && ` ${who}`}<span className="wk-tag">{v.circle}</span></span>
              <button type="button" className={`wk-btn wk-btn-quiet${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={t('cantorium.base.hear', { name })} disabled={busy} onClick={() => base.hear(v.id, !on)} data-ct-base-hear="">
                <Icon name="layers" /> {t(on ? 'cantorium.base.heard' : 'cantorium.base.silent')}
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
