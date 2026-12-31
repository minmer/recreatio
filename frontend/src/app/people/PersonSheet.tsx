/**
 * PEOPLE-AND-GROUPS.md §9 — DAS FENSTER EINER PERSON (und, Teil 3, einer Gruppe): ein Blatt am Rand, auf dem Telefon
 * über die ganze Breite. Oben der beste Name, den der Betrachter öffnen kann, und die Einträge, aus denen er besteht;
 * darunter die Abschnitte der Module in fester Reihenfolge. Was der Betrachter nicht öffnen kann, ist eine leise Zeile
 * „hier ist etwas — nicht für Dich geöffnet", nie ein Fehler.
 *
 * Das Fenster kennt keinen Abschnitt (`sections.ts`); `sectionsAll.ts` bringt sie mit.
 */

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

import { useT } from '../core/i18n';
import { keysFor } from '../core/ringOf';
import { whoNow } from '../core/session';
import { usePortal } from '../ui/Modal';
import { Icon, type IconName } from '../ui/icons';
import { namesFor } from './names';
import { closeSheet, sheetBack, sheetNow, subscribeSheet, type OpenGroup, type OpenPerson } from './personStore';
import { personPagePath } from './peoplePaths';
import { refKey, type PersonRef } from './refs';
import {
  foldedAtFirst, groupSections, loadSection, personSections,
  type GroupInput, type PersonInput, type Section, type SectionLoaded
} from './sections';
import './sectionsAll';
import { whereOfAll } from './where';
import { notesNow, subscribeNotes } from './notes';
import { connectedRefs } from './notesDoc';
import { GroupHead } from './GroupHead';
import { GroupSettings } from './GroupSettings';
import { GroupRoles } from './GroupRoles';
import { PersonActions } from '../chat/ContactRuleParts';

const ICON: Record<PersonRef['kind'], IconName> = { person: 'user', seat: 'link', link: 'key', contact: 'phone', household: 'home' };

/*
 * 2026-12-25 — DAS FENSTER ÜBER DEM, WAS ES ÖFFNETE. Ein Name steht oft in einem Dialog (die Teilnehmer einer Rozmowa).
 * Dialog und Blatt liegen auf derselben Ebene (`.wk-portal`), also entscheidet die Reihenfolge im Dokument: das zuletzt
 * Geöffnete liegt oben, und nur das Oberste schliesst mit Esc. Eine Ebene ist, was ein `aria-modal` trägt (eine Meldung
 * unten nicht).
 */
const isLayer = (one: Element) => one.matches('[aria-modal="true"]') || one.querySelector('[aria-modal="true"]') !== null;

function onTop(host: HTMLElement): boolean {
  let top: Element | null = null;
  for (const one of Array.from(document.body.children)) {
    if (!isLayer(one)) continue;
    if (top === null || !top.classList.contains('is-top') || one.classList.contains('is-top')) top = one;
  }
  return top === host;
}

function layerAfter(host: HTMLElement): boolean {
  for (let next = host.nextElementSibling; next !== null; next = next.nextElementSibling) if (isLayer(next)) return true;
  return false;
}

export function PersonSheet() {
  const t = useT();
  const host = usePortal();
  const state = useSyncExternalStore(subscribeSheet, sheetNow, sheetNow);
  const box = useRef<HTMLDivElement | null>(null);

  /* Zu, und der Fokus steht wieder auf dem Namen, der das Fenster öffnete. */
  useEffect(() => {
    const before = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    return () => { if (before !== null && before.isConnected) before.focus({ preventScroll: true }); };
  }, []);

  /* Auf dem body, nicht auf dem Dokument: ein Dialog darunter hört auf dem Dokument (`ui/Modal.tsx`) und bleibt offen. Was
     im Blatt selbst Esc braucht (eine Suche, eine Liste), hat es vorher; liegt ein Dialog über dem Blatt, gehört Esc ihm. */
  useEffect(() => {
    if (host === null) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || sheetNow().open === null || !onTop(host)) return;
      e.stopPropagation();
      closeSheet();
    };
    document.body.addEventListener('keydown', onKey);
    return () => { document.body.removeEventListener('keydown', onKey); };
  }, [host]);

  /* Öffnet ein Name in einem Dialog, der nach dem Blatt aufging, eine andere Person, rückt das Blatt über ihn. */
  useLayoutEffect(() => {
    if (host === null || state.open === null || !host.isConnected) return;
    if (layerAfter(host)) document.body.appendChild(host);
  }, [host, state.open]);

  useEffect(() => { box.current?.focus(); }, [state.open]);

  const open = state.open;
  if (host === null || open === null) return null;

  return createPortal(
    <div className="wk-side-back" onMouseDown={(e) => { if (e.target === e.currentTarget) closeSheet(); }}>
      <aside ref={box} className="wk-person-sheet" role="dialog" aria-modal="true" tabIndex={-1} data-person-sheet={open.kind}>
        <div className="wk-side-bar">
          {state.back.length > 0 && (
            <button type="button" className="wk-side-btn" aria-label={t('common.back')} onClick={sheetBack}><Icon name="back" /></button>
          )}
          <span className="wk-side-fill" />
          <button type="button" className="wk-side-btn" aria-label={t('common.close')} onClick={closeSheet}>×</button>
        </div>
        {open.kind === 'person' && <PersonBody key={open.refs.map(refKey).join(',')} open={open} />}
        {open.kind === 'group' && <GroupBody key={open.areaId} open={open} />}
        {open.kind === 'settings' && <GroupSettings key={open.areaId} open={open} />}
        {open.kind === 'roles' && <GroupRoles key={open.areaId} open={open} />}
      </aside>
    </div>,
    host
  );
}

/* -- Person ---------------------------------------------------------------------------------------------- */

/** Was das Fenster und die ganze Seite einer Person brauchen: der Name, die verbundenen Einträge, wo sie vorkommen. */
export function usePersonInput(open: OpenPerson): { name: string | null; input: PersonInput | null; own: boolean } {
  const [name, setName] = useState<string | null>(open.hint.name ?? null);
  const [input, setInput] = useState<PersonInput | null>(null);

  useEffect(() => {
    if (open.hint.name) return;
    let live = true;
    const ids = open.refs.filter((r) => r.kind === 'person' || r.kind === 'link').map((r) => r.id);
    if (ids.length === 0) return;
    void namesFor(ids, open.hint.areaId ? [open.hint.areaId] : []).then((names) => {
      if (!live) return;
      const found = ids.map((id) => names.get(id)).find((n) => n !== undefined && n !== '');
      if (found !== undefined) setName(found);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [open]);

  /* 0170 — one of my own persons: nothing to report, no rule. Until that is known, `true`: the choice comes a moment later. */
  const [own, setOwn] = useState(true);
  useEffect(() => {
    let live = true;
    const who = whoNow();
    if (who === null) return undefined;
    void keysFor(who).then(({ graph }) => { if (live) setOwn(open.refs.some((r) => r.kind === 'person' && graph.roles.some((role) => role.id === r.id))); }).catch(() => undefined);
    return () => { live = false; };
  }, [open]);

  /* Teil 4 — die eigenen Notizen: was ich als „derselbe Mensch" verbunden habe, zeigt das Fenster zusammen (die
     Einträge bleiben getrennt, je einer ein Aufruf, R7). Nach jeder Änderung der Notizen neu. */
  const [notesTick, setNotesTick] = useState(0);
  useEffect(() => subscribeNotes(() => setNotesTick((n) => n + 1)), []);

  useEffect(() => {
    const abort = new AbortController();
    void (async () => {
      const notes = await notesNow().catch(() => null);
      const refs = notes === null ? open.refs : connectedRefs(notes.doc, open.refs);
      const where = await whereOfAll(refs, abort.signal);
      if (!abort.signal.aborted) setInput({ refs, where, hint: open.hint });
    })();
    return () => abort.abort();
  }, [open, notesTick]);

  return { name, input, own };
}

function PersonBody({ open }: { open: OpenPerson }) {
  const t = useT();
  const { name, input, own } = usePersonInput(open);
  const shownRefs = input?.refs ?? open.refs;
  const clicked = new Set(open.refs.map(refKey));

  return (
    <>
      <header className="wk-side-head">
        <h2 className="wk-h2">{name ?? t('people.person.unknownName')}</h2>
        <ul className="wk-side-entries" aria-label={t('people.person.entries')}>
          {shownRefs.map((ref) => (
            <li key={refKey(ref)}>
              <Icon name={ICON[ref.kind]} /> {t(`people.person.entry.${ref.kind}`)}
              {!clicked.has(refKey(ref)) && <span className="wk-side-quiet"> · {t('people.notes.byYou')}</span>}
            </li>
          ))}
        </ul>
        <a className="wk-link" href={personPagePath(open.refs)} onClick={closeSheet} data-person-whole="">{t('peopleGroup.whole')}</a>
      </header>
      {input === null
        ? <p className="wk-side-quiet">{t('people.person.loading')}</p>
        : <Sections sections={personSections()} input={input} folded={(section) => foldedAtFirst(section, input.hint)} />}
      <PersonActions refs={open.refs} name={name} own={own} from={open.hint.from} />
    </>
  );
}

/* -- Gruppe (Teil 3) ------------------------------------------------------------------------------------- */

function GroupBody({ open }: { open: OpenGroup }) {
  const input = useMemo<GroupInput>(() => ({ areaId: open.areaId, name: open.name }), [open]);
  return (
    <>
      <GroupHead input={input} />
      <Sections sections={groupSections()} input={input} />
    </>
  );
}

/* -- Die Abschnitte -------------------------------------------------------------------------------------- */

/**
 * `folded` — Fuge 6: aus einer Klasse, einer Live-Stunde oder einer Präsentation bleiben die eigenen Plätze zu, bis
 * man sie antippt; dann bleiben sie offen, solange dieses Fenster steht.
 */
export function Sections<I>({ sections, input, folded, className = 'wk-side-sections' }: { sections: Section<I, unknown>[]; input: I; className?: string; folded?: (section: Section<I, unknown>) => boolean }) {
  const t = useT();
  const [loaded, setLoaded] = useState<Record<string, SectionLoaded<unknown>>>({});
  const [unfolded, setUnfolded] = useState<ReadonlySet<string>>(() => new Set());

  useEffect(() => {
    const abort = new AbortController();
    setLoaded({});
    for (const section of sections) {
      void loadSection(section, input, abort.signal).then((result) => {
        if (!abort.signal.aborted) setLoaded((was) => ({ ...was, [section.id]: result }));
      });
    }
    return () => abort.abort();
  }, [sections, input]);

  const waiting = sections.some((s) => loaded[s.id] === undefined);
  const shown = sections.filter((s) => loaded[s.id] !== undefined && loaded[s.id]!.state !== 'none');

  return (
    <div className={className}>
      {shown.map((section) => (
        <SectionBox key={section.id} id={section.id} title={t(section.title)}
          folded={folded !== undefined && folded(section) && !unfolded.has(section.id)}
          onUnfold={() => setUnfolded((was) => new Set([...was, section.id]))}>
          <SectionContent section={section} result={loaded[section.id]!} input={input} />
        </SectionBox>
      ))}
      {waiting && <p className="wk-side-quiet">{t('people.person.loading')}</p>}
      {!waiting && shown.length === 0 && <p className="wk-side-quiet">{t('people.person.nothing')}</p>}
    </div>
  );
}

function SectionBox({ id, title, folded = false, onUnfold, children }: { id: string; title: string; folded?: boolean; onUnfold?: () => void; children: ReactNode }) {
  const t = useT();
  return (
    <section className="wk-side-section" data-section={id} data-folded={folded ? '' : undefined}>
      <h3 className="wk-h3">{title}</h3>
      {folded
        ? (
          <p className="wk-side-quiet">
            {t('people.person.folded')}{' '}
            <button type="button" className="wk-link-btn" aria-expanded={false} onClick={onUnfold}>{t('people.person.unfold')}</button>
          </p>
        )
        : children}
    </section>
  );
}

function SectionContent<I>({ section, result, input }: { section: Section<I, unknown>; result: SectionLoaded<unknown>; input: I }) {
  const t = useT();
  if (result.state === 'failed') return <p className="wk-side-locked">{t('people.person.failed')}</p>;
  if (result.state === 'locked') return <Locked />;
  if (result.state !== 'shown') return null;
  const View = section.View;
  return (
    <>
      <View data={result.data} input={input} />
      {result.locked && <Locked />}
    </>
  );
}

/** §9 — „hier ist etwas — nicht für Dich geöffnet". Ohne Zahl (R5). */
export function Locked() {
  const t = useT();
  return <p className="wk-side-locked" data-locked="">{t('people.person.locked')}</p>;
}
