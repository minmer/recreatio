/**
 * 2026-12-11 — DIE HILFE DER BASIS (die Datei heisst nicht `BaseHelp.tsx`: unter Windows wäre das `baseHelp.ts`) nach einer falschen Antwort in einer Schicht (`baseHelp.ts`): die Erklärung, dann die Folien zum
 * Nachlesen (die erste aufgeklappt). Mit `onSlide` öffnet ein Klick die Folie dort, wo der Aufrufer will (statt sie hier zu zeigen).
 */

import { useContext } from 'react';
import { useT } from '../../core/i18n';
import { EntityView } from '../FlowPlayer';
import { publicEntity } from '../publish';
import type { CogitaLibrary } from '../store';
import { CogitaContext, Markup } from '../ui';
import type { BaseHelp as Help } from './baseHelp';

export interface BaseHelpProps {
  readonly help: Help;
  /** Eine Folie öffnen (sonst steht sie hier, aufklappbar). */
  readonly onSlide?: (id: string) => void;
  /** Die Baza (sonst die des Kontexts). */
  readonly lib?: CogitaLibrary;
}

export function BaseHelp({ help, onSlide, lib: given }: BaseHelpProps) {
  const t = useT();
  const ctx = useContext(CogitaContext);
  const lib = given ?? ctx?.lib;
  if (lib === undefined) return null;
  const empty = help.explanation === undefined && help.slides.length === 0;
  return (
    <section className="cg-card cg-base-help" data-base-help={help.from} aria-label={t('cogitaLayers.help.title')}>
      <strong>{t('cogitaLayers.help.title')}</strong>
      {empty && <p className="cg-muted">{t('cogitaLayers.help.none')}</p>}
      {help.explanation !== undefined && <Markup text={help.explanation} lib={lib} />}
      {help.slides.length > 0 && <p className="cg-muted">{help.from === 'tag' ? t('cogitaLayers.help.forMistake') : t('cogitaLayers.help.slides')}</p>}
      {help.slides.map((id, i) => {
        const e = lib.entity(id);
        if (e === undefined) return null;
        const title = lib.label(e);
        if (onSlide !== undefined) return <button key={id} type="button" className="wk-link-btn" data-base-help-slide={id} onClick={() => onSlide(id)}>{title}</button>;
        return (
          <details key={id} open={i === 0} data-base-help-slide={id}>
            <summary>{title}</summary>
            <EntityView entity={publicEntity(lib, e)} />
          </details>
        );
      })}
    </section>
  );
}
