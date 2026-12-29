/**
 * 2026-12-29 — THE TRAIL KIT (documentation/recreatio/DECISIONS.md R4): the shapes of a way, each with one meaning; quieter since
 * 2026-12-30 (R15): a mark is a narrow line, a path a thin one, and only the next step has a point.
 *
 *   Mark      a narrow line in the colour of a group: "this belongs to that group". The colour comes from the group (`hueOf`), everywhere the same.
 *   Post      a line of a list: what comes next, and how far it is. One thing to press.
 *   Way/Stop  a path with stops: whatever has an order in time. `here` is where one stands now.
 *   Road      the same lying down, for the few large steps of a year or a course.
 *   Field     the head of a place: its name on a light wash of its colour, over the contour lines of a hill that only this place has.
 *   Tick      something to do, that can be done.
 *
 * The kit draws with the tokens (`--wk-*`), so it stands in both looks; the quiet frame around it is `ui/look/trail.css`.
 * No movement of its own.
 */

import { useMemo, type CSSProperties, type ReactNode } from 'react';

import { Icon } from '../icons';
import './trail-kit.css';

const tone = (hue: number | undefined): CSSProperties | undefined => (hue === undefined ? undefined : { '--tr-h': hue } as CSSProperties);

/** The trail mark. Beside a name, so it says nothing to a screen reader. */
export function Mark({ hue, small = false }: { readonly hue?: number; readonly small?: boolean }) {
  return <span className={small ? 'tr-mark is-small' : 'tr-mark'} style={tone(hue)} aria-hidden="true" />;
}

/** A signpost. `far` is the distance ("in 8 days"), `main` the one that matters most here. */
export function Post({ href, onClick, hue, title, sub, far, main = false, plain = false, current, outside = false }: {
  readonly href?: string;
  readonly onClick?: () => void;
  readonly hue?: number;
  readonly title: ReactNode;
  readonly sub?: ReactNode;
  readonly far?: ReactNode;
  readonly main?: boolean;
  /** Without a mark: the thing belongs to no group. */
  readonly plain?: boolean;
  readonly current?: boolean;
  /** Leads out of the app: opens beside it. */
  readonly outside?: boolean;
}) {
  const inside = (
    <>
      {!plain && <Mark hue={hue} />}
      <span className="tr-post-text">
        <span className="tr-post-title">{title}</span>
        {sub !== undefined && sub !== null && sub !== '' && <span className="tr-post-sub">{sub}</span>}
      </span>
      {far !== undefined && far !== null && far !== '' && <span className="tr-post-far">{far}</span>}
    </>
  );
  const className = main ? 'tr-post is-main' : 'tr-post';
  if (href !== undefined) return <a className={className} href={href} style={tone(hue)} onClick={onClick} aria-current={current === true ? 'page' : undefined} {...(outside ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>{inside}</a>;
  if (onClick !== undefined) return <button type="button" className={className} style={tone(hue)} onClick={onClick}>{inside}</button>;
  return <div className={`${className} is-still`} style={tone(hue)}>{inside}</div>;
}

export const Posts = ({ children }: { readonly children: ReactNode }) => <div className="tr-posts">{children}</div>;

/** A path from top to bottom. The colour of the line is that of the place; every stop may carry its own. */
export function Way({ hue, label, children }: { readonly hue?: number; readonly label?: string; readonly children: ReactNode }) {
  return <ol className="tr-way" style={tone(hue)} aria-label={label}>{children}</ol>;
}

export function Stop({ at, title, sub, hue, href, state, end }: {
  /** The time, set large: "18:45". */
  readonly at?: ReactNode;
  readonly title: ReactNode;
  readonly sub?: ReactNode;
  readonly hue?: number;
  readonly href?: string;
  readonly state?: 'here' | 'past' | 'gone';
  /** Something at the right: a button, an answer. */
  readonly end?: ReactNode;
}) {
  const head = <>{at !== undefined && <span className="tr-stop-at">{at}</span>} <span className="tr-stop-title">{title}</span></>;
  return (
    <li className={state === undefined ? 'tr-stop' : `tr-stop is-${state}`} style={tone(hue)} aria-current={state === 'here' ? 'time' : undefined}>
      <div className="tr-stop-text">
        {href === undefined ? <div className="tr-stop-head">{head}</div> : <a className="tr-stop-head" href={href}>{head}</a>}
        {sub !== undefined && sub !== null && sub !== '' && <div className="tr-stop-sub">{sub}</div>}
      </div>
      {end !== undefined && end !== null && <div className="tr-stop-end">{end}</div>}
    </li>
  );
}

export interface RoadStep { readonly key: string; readonly label: string; readonly note?: string; readonly state: 'done' | 'now' | 'ahead' }

/** The few large steps, lying down. On a narrow screen only the present one and the last keep their words; all stay readable to a screen reader. */
export function Road({ steps, label }: { readonly steps: readonly RoadStep[]; readonly label: string }) {
  return (
    <ol className="tr-road" aria-label={label}>
      {steps.map((s) => (
        <li key={s.key} className={`is-${s.state}`} aria-current={s.state === 'now' ? 'step' : undefined}>
          <span className="tr-road-label">{s.label}{s.note !== undefined && <span className="tr-road-note">{s.note}</span>}</span>
        </li>
      ))}
    </ol>
  );
}

/* -- The hill ----------------------------------------------------------------------------------- */

const seedOf = (text: string): number => {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { hash ^= text.charCodeAt(i); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) / 4294967296;
};

/** One contour line: a closed soft curve round (x, y). */
function ring(x: number, y: number, r: number, turn: number): string {
  const n = 14;
  const at = (i: number): readonly [number, number] => {
    const a = (i / n) * Math.PI * 2;
    const w = r * (1 + 0.16 * Math.sin(a * 3 + turn) + 0.08 * Math.sin(a * 5 + turn * 2));
    return [x + Math.cos(a) * w * 1.5, y + Math.sin(a) * w];
  };
  const mid = (a: readonly [number, number], b: readonly [number, number]) => `${((a[0] + b[0]) / 2).toFixed(0)} ${((a[1] + b[1]) / 2).toFixed(0)}`;
  let d = `M${mid(at(0), at(1))}`;
  for (let i = 1; i <= n; i++) { const p = at(i); d += `Q${p[0].toFixed(0)} ${p[1].toFixed(0)} ${mid(p, at(i + 1))}`; }
  return `${d}Z`;
}

/** The contour lines of the hill of this place: from its id, so always the same ones. */
export function Contours({ seed }: { readonly seed: string }) {
  const d = useMemo(() => {
    const s = seedOf(seed);
    const top = [820 + s * 260, 70 + ((s * 7) % 1) * 130] as const;
    const side = [120 + ((s * 13) % 1) * 260, 380 + ((s * 29) % 1) * 90] as const;
    return [
      ...Array.from({ length: 11 }, (_, i) => ring(top[0], top[1], 16 + i * 32, s * 6 + i * 0.13)),
      ...Array.from({ length: 5 }, (_, i) => ring(side[0], side[1], 16 + i * 32, s * 11 + i * 0.13))
    ].join('');
  }, [seed]);
  return <svg className="tr-hill" viewBox="0 0 1200 460" preserveAspectRatio="xMaxYMid slice" aria-hidden="true" focusable="false"><path d={d} /></svg>;
}

/** The head of a place: name and one line on its colour, the next thing beside it. */
export function Field({ seed, hue, title, lede, actions, level = 1, children }: {
  readonly seed: string;
  readonly hue?: number;
  readonly title: ReactNode;
  readonly lede?: ReactNode;
  readonly actions?: ReactNode;
  readonly level?: 1 | 2;
  readonly children?: ReactNode;
}) {
  const Title = level === 1 ? 'h1' : 'h2';
  return (
    <header className="tr-field" style={tone(hue)}>
      <Contours seed={seed} />
      <div className="tr-field-in">
        <div className="tr-field-text">
          <Title className="tr-field-title">{title}</Title>
          {lede !== undefined && lede !== null && lede !== '' && <p className="tr-field-lede">{lede}</p>}
          {actions !== undefined && actions !== null && <div className="tr-field-actions">{actions}</div>}
        </div>
        {children !== undefined && children !== null && <div className="tr-field-side">{children}</div>}
      </div>
    </header>
  );
}

/** Something to do. Without `onChange` it only shows how it stands. */
export function Tick({ done, title, sub, onChange, href, busy = false }: {
  readonly done: boolean;
  readonly title: ReactNode;
  readonly sub?: ReactNode;
  readonly onChange?: (done: boolean) => void;
  readonly href?: string;
  readonly busy?: boolean;
}) {
  const box = <span className="tr-tick-box" aria-hidden="true">{done && <Icon name="check" />}</span>;
  const text = (
    <span className="tr-tick-text">
      <span className="tr-tick-title">{title}</span>
      {sub !== undefined && sub !== null && sub !== '' && <span className="tr-tick-sub">{sub}</span>}
    </span>
  );
  const className = done ? 'tr-tick is-done' : 'tr-tick';
  if (href !== undefined) return <a className={className} href={href}>{box}{text}</a>;
  if (onChange === undefined) return <div className={className}>{box}{text}</div>;
  return <button type="button" role="checkbox" aria-checked={done} disabled={busy} className={className} onClick={() => onChange(!done)}>{box}{text}</button>;
}

/** A part of a page without a box around it: a clear heading, and what belongs to it. */
export function Part({ title, more, children, id }: {
  readonly title: string;
  readonly more?: { readonly label: string; readonly href: string };
  readonly children: ReactNode;
  readonly id?: string;
}) {
  return (
    <section className="tr-part" aria-label={title} id={id}>
      <header className="tr-part-head">
        <h2 className="tr-part-title">{title}</h2>
        {more !== undefined && <a className="tr-part-more" href={more.href}>{more.label}<Icon name="next" /></a>}
      </header>
      {children}
    </section>
  );
}

/** An empty place says what belongs here and offers the first step. */
export function Quiet({ children, action }: { readonly children: ReactNode; readonly action?: ReactNode }) {
  return <div className="tr-quiet"><p>{children}</p>{action}</div>;
}
