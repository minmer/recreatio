/**
 * 2026-12-22 — A GROUP, CHANGED BY THE LEARNER (order §6.6, ledger G4 — the registry side): its name (at any time), its colour (the
 * kit's colours, `BenchDefaults.colors`) and its letter; or it goes, with its marks in every object. Each change is one entry of undo.
 */

import { useState } from 'react';

import { useT } from '../../../../core/i18n';
import { Icon } from '../../../../ui/icons';
import type { BenchController } from '../useBench';
import { Swatch, useColorRef } from './bits';

function ColorButton({ color, on, label, onPick }: { readonly color: string; readonly on: boolean; readonly label: string; readonly onPick: () => void }) {
  const ref = useColorRef<HTMLButtonElement>(color);
  return <button ref={ref} type="button" className={`bn-color${on ? ' is-on' : ''}`} aria-pressed={on} aria-label={label} title={label} onClick={onPick} data-bn-color={color} />;
}

export function GroupEdit({ bench, id }: { readonly bench: BenchController; readonly id: string }) {
  const t = useT();
  const g = bench.groups.find((x) => x.id === id);
  const [name, setName] = useState(g?.name ?? '');
  const [letter, setLetter] = useState(g?.letter ?? '');
  if (g === undefined) return null;
  const colors = bench.kits.defaults.colors;
  return (
    <section className="bn-group-edit" aria-label={t('bench.groups.edit', { name: g.name })} data-bn-group-panel={g.id}>
      <div className="bn-ask-head">
        <Swatch color={g.color} letter={g.letter} />
        <span className="bn-ask-title">{g.name}</span>
        <button type="button" className="bn-icon" onClick={() => bench.openPanel(null)} aria-label={t('bench.close')} title={t('bench.close')}><Icon name="down" /></button>
      </div>
      <div className="bn-ask-row">
        <input className="bn-text" value={name} onChange={(e) => setName(e.currentTarget.value)} aria-label={t('bench.groups.name')} placeholder={t('bench.groups.name')}
          onKeyDown={(e) => { if (e.key === 'Enter') bench.changeGroups((api) => api.rename(g.id, name)); }} data-bn-group-name="" />
        <input className="bn-letter" value={letter} maxLength={2} onChange={(e) => setLetter(e.currentTarget.value)} aria-label={t('bench.groups.letter')} title={t('bench.groups.letter')} data-bn-group-letter="" />
        <button type="button" className="bn-chip is-go" onClick={() => bench.changeGroups((api) => { api.rename(g.id, name); if (letter.trim() !== '' && letter !== g.letter) api.recolor(g.id, g.color, letter); })} data-bn-group-save="">
          <Icon name="check" /><span className="bn-chip-word">{t('bench.ask.ok')}</span>
        </button>
      </div>
      <div className="bn-ask-row" role="group" aria-label={t('bench.groups.color')}>
        {colors.map((c, i) => <ColorButton key={c} color={c} on={c === g.color} label={t('bench.groups.colorN', { n: i + 1 })} onPick={() => bench.changeGroups((api) => api.recolor(g.id, c))} />)}
        <button type="button" className="bn-chip is-danger" onClick={() => bench.changeGroups((api) => api.remove(g.id))} data-bn-group-remove="">
          <Icon name="trash" /><span className="bn-chip-word">{t('bench.groups.remove')}</span>
        </button>
      </div>
    </section>
  );
}
