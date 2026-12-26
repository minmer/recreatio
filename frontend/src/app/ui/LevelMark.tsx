/**
 * 2026-12-26 — A LEVEL REACHED, as small steps that fill from the left (one of three, two of three …): how a task of a laboratory was done,
 * the laboratory itself. Never by colour alone: the number of filled steps says it, the words stand beside it or are read out.
 */

export function LevelMark({ level, of = 3, label, shown = false }: { readonly level: number; readonly of?: number; readonly label: string; /** The words stand beside the steps (else they are only read out). */ readonly shown?: boolean }) {
  return (
    <span className="wk-level" data-wk-level={level}>
      <span className="wk-level-steps" {...(shown ? { 'aria-hidden': true } : { role: 'img', 'aria-label': label, title: label })}>
        {Array.from({ length: of }, (_, i) => <span key={i} className={`wk-level-step${i < level ? ' is-on' : ''}`} />)}
      </span>
      {shown && <span className="wk-level-word">{label}</span>}
    </span>
  );
}
