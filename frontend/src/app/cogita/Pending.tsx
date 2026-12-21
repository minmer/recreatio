/**
 * COGITA — DO ZROBIENIA, gemeinsam für alle Autoren (COGITA.md §3, [C5–C7,
 * D12, K4]): offene Fragen, Aussagen ohne gute Teza, Aussagen, deren Ziele
 * sich seither geändert haben, Karten, die Lernende gemeldet haben, und Zahlen
 * ohne Namen („tu wielu się myli"). Dazu die parallelen Fragen: ein Muster für
 * jeden Eintrag einer Menge, je einzeln bestätigt.
 *
 * 2026-10-23 (Schritt 5) — ohne Themen: „Tematy do rozwinięcia" ist fort (offene
 * Fragen sind Aussagen, deren Teza mit „?" endet — „Pytania bez odpowiedzi");
 * eine parallele Frage wird eine solche Aussage, kein Thema.
 *
 * 2026-10-31 — die Meldungen der Lernenden mit der Frage, ihrer Antwort und der richtigen.
 */

import { useMemo, useState } from 'react';

import { loadIntake, openIntakeKey } from '../forms/intake';
import { loadReports, type Report } from './learn';
import { linkedOf } from './store';
import { EntityPicker, entityNameTex, originPath, useAsync, useBusy, useCtx } from './ui';
import { clipTex } from './texClip';
import { TexText } from '../ui/tex/Tex';
import { isQuestion, thesisProblem, THESIS_LIMIT } from '../library/blocks';
import { blocksField, entityBlocks, isStatementKind } from './statements';
import { Loading } from '../ui/Loading';
import { later } from '../ui/later';
import { useBrokenWorldLinks } from './WorldLinks';
import { worldWords } from './worldWords';
import { baseLang } from './lang';
import { cogitaPath } from './parts';
import { useT } from '../core/i18n';
import { WorldChecksPanel } from './WorldChecksPanel';
import { isObject } from '../core/jsonKit';

/* 2026-12-21 — it draws scenes: only when a learner offered one */
const OfferedBenches = later(() => import('./worksheet/run/OfferedBenches').then((m) => m.OfferedBenches));

export function Pending({ onOpen }: { onOpen: (id: string) => void }) {
  const { lib, me, writes } = useCtx();
  const t = useT();
  const look = lib.look;

  /*
    0110 — was offen ist, in DIESER Baza wiedzy; was eine Quelle offen hat, ist dort zu tun.
    2026-10-23 — zu prüfen: eigene Aussagen, deren Ziele (Zellen, Zapis, Verweisfelder) sich geändert haben, seit ein Autor nachsah.
  */
  const stale = lib.entities().filter((e) => lib.isOwn(e.id) && blocksField(e, look) !== undefined).filter((e) => {
    const entry = lib.entry(e.id);
    const checked = isObject(entry?.data._checked) ? entry!.data._checked as Record<string, string> : {};
    return linkedOf(e, look).some((token) => {
      const id = lib.resolve(token);
      const at = id === undefined ? undefined : lib.entry(id)?.updatedAt;
      return id !== undefined && at !== undefined && entry !== undefined && at > (checked[id] ?? entry.updatedAt);
    });
  });

  /*
    2026-10-22 — AUSSAGEN: eine Teza, die fehlt oder zu lang ist
    (Entscheidung 1), und Fragen, auf die noch keine Aussage zeigt
    (Entscheidung 2). 2026-10-23 — jeder Eintrag dieser Baza (und ihrer
    Quellen), dessen Rodzaj ein Feld `blocks` hat.
  */
  const statements = lib.entities().filter((e) => blocksField(e, look) !== undefined);
  const thesisTodo = statements.filter((e) => thesisProblem(entityBlocks(e, look)) !== null);
  /* 2026-10-25 — dieselbe Rechnung wie die Marke an der Aussage (`CogitaLibrary.answeredIds`), auch über eine Struktur. */
  const answered = lib.answeredIds();
  const openQuestions = statements.filter((e) => isQuestion(entityBlocks(e, look)) && !answered.has(e.id));
  const pathOf = (id: string) => { const from = lib.origin(id); return from === undefined ? '#' : originPath(from, id, 'wpisy'); };
  /* 2026-10-27 — Kreise in der Reihenfolge des Lernens: eine Kante, die einen schlösse, wirkt nicht. */
  const circles = lib.prerequisites().circles;

  const reports = useAsync(me === null || !writes ? null : async () => {
    const intake = await openIntakeKey(await loadIntake(lib.areaId), me.ring);
    return loadReports(lib.libraryId, intake);
  }, [me, lib.libraryId, writes]);

  const flags = (reports ?? []).filter((r): r is Report => r.kind === 'flags');
  const counts = useMemo(() => {
    const out = new Map<string, { asked: number; wrong: number }>();
    for (const r of reports ?? []) {
      if (r.kind !== 'counts' || !isObject(r.body) || !isObject(r.body.cards)) continue;
      for (const [key, v] of Object.entries(r.body.cards)) {
        if (!isObject(v)) continue;
        const had = out.get(key) ?? { asked: 0, wrong: 0 };
        out.set(key, { asked: had.asked + (typeof v.asked === 'number' ? v.asked : 0), wrong: had.wrong + (typeof v.wrong === 'number' ? v.wrong : 0) });
      }
    }
    return [...out.entries()].filter(([, v]) => v.asked >= 5 && v.wrong / v.asked >= 0.5).sort((a, b) => b[1].wrong / b[1].asked - a[1].wrong / a[1].asked).slice(0, 30);
  }, [reports]);

  return (
    <div className="cg">
      <BrokenWorldLinks pathOf={pathOf} />
      {/* 2026-11-22 (I2) — die Kontrolle der Welt nach dem Leitfaden („guide-good-world"), dieselbe wie MCP get_world_checks. */}
      {writes && <WorldChecksPanel onOpen={onOpen} />}
      <section className="cg-card">
        <h3>{t('cogitaLearnPath.pending.open', { n: openQuestions.length })}</h3>
        {openQuestions.length === 0 ? <span className="cg-muted">{t('cogitaLearnPath.pending.openNone')}</span>
          : <ul>{openQuestions.slice(0, 60).map((e) => <li key={e.id}><a className="cg-ref" href={pathOf(e.id)}><TexText text={clipTex(lib.labelTex(e), 160)} /></a></li>)}</ul>}
      </section>
      <section className="cg-card">
        <h3>{t('cogitaLearnPath.pending.thesis', { n: thesisTodo.length })}</h3>
        {thesisTodo.length === 0 ? <span className="cg-muted">{t('cogitaLearnPath.pending.thesisNone')}</span>
          : <ul>{thesisTodo.slice(0, 60).map((e) => (
            <li key={e.id}>
              <a className="cg-ref" href={pathOf(e.id)}><TexText text={clipTex(lib.labelTex(e), 120)} /></a>
              <span className="cg-muted"> — {thesisProblem(entityBlocks(e, look)) === 'missing' ? t('cogitaLearnPath.pending.noSentence') : t('cogitaLearnPath.pending.tooLong', { n: THESIS_LIMIT })}</span>
            </li>
          ))}</ul>}
      </section>
      {circles.length > 0 && (
        <section className="cg-card" data-pending-circles={circles.length}>
          <h3>{t('cogitaLearnPath.pending.circles', { n: circles.length })}</h3>
          <span className="cg-muted">{t('cogitaLearnPath.pending.circlesText')}</span>
          <ul>{circles.slice(0, 60).map((d) => (
            <li key={`${d.parent}>${d.child}`}>
              <button type="button" className="cg-ref" onClick={() => onOpen(d.child)}><TexText text={entityNameTex(lib, d.child)} /></button>{t('cogitaLearnPath.pending.requires')}<button type="button" className="cg-ref" onClick={() => onOpen(d.parent)}><TexText text={entityNameTex(lib, d.parent)} /></button>
            </li>
          ))}</ul>
        </section>
      )}
      <section className="cg-card">
        <h3>{t('cogitaLearnPath.pending.stale', { n: stale.length })}</h3>
        {stale.length === 0 ? <span className="wk-hint">{t('cogitaLearnPath.pending.staleNone')}</span> : <ul>{stale.slice(0, 60).map((e) => <li key={e.id}><button type="button" className="cg-ref" onClick={() => onOpen(e.id)}><TexText text={clipTex(lib.labelTex(e), 120)} /></button></li>)}</ul>}
      </section>
      {writes && (
        <section className="cg-card">
          <h3>{t('cogitaLearnPath.pending.flags', { n: flags.length })}</h3>
          {reports === undefined ? <Loading lines={2} />
            : reports === null ? <span className="wk-hint">{t('cogitaLearnPath.pending.flagsKey')}</span>
            : flags.length === 0 ? <span className="wk-hint">{t('cogitaLearnPath.pending.flagsNone')}</span>
            : <ul>{flags.slice(-60).reverse().map((f, i) => {
                const body = isObject(f.body) ? f.body : {};
                const question = typeof body.question === 'string' ? body.question : '';
                /* Ein Szablon: „szablon:wpis"; ein Pytanie: der Eintrag selbst — oder (2026-10-27) „pytanie:p<para>". */
                const parts = question.split(':');
                const entity = lib.entity(parts[1] ?? '') !== undefined ? parts[1] : parts[0];
                /* 2026-10-31 — die Meldung trägt die Frage, die Antwort des Lernenden und die richtige: der Autor sieht, was geschah. */
                /* 2026-11-01 — Frage und richtige Antwort mit ihren Wzory (gekürzt, ohne einen Wzór zu zerschneiden); die Antwort, wie getippt. */
                const said = (key: string) => (typeof body[key] === 'string' && (body[key] as string).trim() !== '' ? (body[key] as string).trim() : null);
                const share = typeof body.correctness === 'number' ? ` (${Math.round(body.correctness * 100)} %)` : '';
                const prompt = said('prompt');
                const given = said('given');
                const expected = said('expected');
                return (
                  <li key={i} data-report-flag>
                    {new Date(f.createdAt).toLocaleDateString(t.locale)} · {lib.entity(entity) !== undefined ? <button type="button" className="cg-ref" onClick={() => onOpen(entity)}><TexText text={entityNameTex(lib, entity)} /></button> : <code>{question.slice(0, 30)}</code>} — {String(body.text ?? '')}
                    {prompt !== null && <div className="cg-muted">{t('cogitaLearnPath.pending.question')}<TexText text={clipTex(prompt, 300)} /></div>}
                    {given !== null && <div className="cg-muted">{t('cogitaLearnPath.pending.answer')}{given.slice(0, 300)}{share}</div>}
                    {expected !== null && <div className="cg-muted">{t('cogitaLearnRun.card.correctIs')}<TexText text={clipTex(expected, 300)} /></div>}
                  </li>
                );
              })}</ul>}
          {counts.length > 0 && (
            <>
              <h4>{t('cogitaLearnPath.pending.hard')}</h4>
              <ul>{counts.map(([key, v]) => <li key={key}><code>{key.slice(0, 50)}</code> — {t('cogitaLearnPath.pending.hardLine', { pct: Math.round((v.wrong / v.asked) * 100), n: v.asked })}</li>)}</ul>
            </>
          )}
        </section>
      )}
      {reports != null && reports.some((r) => r.kind === 'bench') && <OfferedBenches reports={reports} />}
      {writes && <Parallel />}
    </div>
  );
}

/**
 * Parallele Fragen [C5]: „Jak Dawid jest pokazany w rozdziale 16, 17, 19?" — je
 * Eintrag eine, der Autor bestätigt. 2026-10-23: jede wird eine Aussage eines
 * Rodzaj mit Feld `blocks` (ihre Teza ist die Frage), die über ihr erstes
 * Verweisfeld auf den Eintrag (und „{t}") zeigt.
 */
function Parallel() {
  const { lib } = useCtx();
  const t = useT();
  const statementKinds = lib.kinds.filter(isStatementKind);
  const [into, setInto] = useState(statementKinds[0]?.id ?? '');
  const statementKind = statementKinds.find((k) => k.id === into) ?? statementKinds[0];
  const [pattern, setPattern] = useState(() => t('cogitaLearnPath.pending.pattern'));
  const [kind, setKind] = useState(lib.kinds.find((k) => lib.ofKind(k.id).length > 0)?.id ?? 'person');
  const [about, setAbout] = useState<string | null>(null);
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const { busy, failed, run } = useBusy();
  const target = about === null ? undefined : lib.entity(about);
  /* 2026-11-01 — die Namen mit ihren Wzory (`$…$`): so stehen sie auch in der Teza der neuen Wypowiedź. Ersetzt wird mit einer Funktion — ein `$` im Namen bleibt so, wie er ist. */
  const proposals = lib.ofKind(kind).slice(0, 40).map((e) => ({ id: e.id, text: pattern.replace('{e}', () => lib.labelTex(e)).replace('{t}', () => (target === undefined ? '…' : lib.labelTex(target))) }));
  return (
    <section className="cg-card">
      <h3>{t('cogitaLearnPath.pending.parallel')}</h3>
      <p className="wk-hint">{t('cogitaLearnPath.pending.parallelText')}</p>
      {statementKind === undefined
        ? <p className="wk-warn">{t('cogitaLearnPath.pending.needKind')}</p>
        : statementKinds.length > 1 && (
          <label className="wk-field"><span>{t('cogitaLearnPath.pending.as')}</span>
            <select value={statementKind.id} onChange={(e) => setInto(e.target.value)}>{statementKinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
          </label>
        )}
      <div className="cg-row">
        <input value={pattern} onChange={(e) => setPattern(e.target.value)} aria-label={t('cogitaLearnPath.pending.patternLabel')} />
        <select value={kind} onChange={(e) => setKind(e.target.value)}>{lib.kinds.map((k) => <option key={k.id} value={k.id}>{k.name}</option>)}</select>
        <EntityPicker lib={lib} value={about} onPick={setAbout} placeholder={t('cogitaLearnPath.pending.where')} />
      </div>
      <ul className="cg-options">
        {proposals.map((p) => (
          <li key={p.id}><label className="pe-check"><input type="checkbox" checked={chosen.has(p.id)} onChange={(e) => setChosen((was) => { const n = new Set(was); if (e.target.checked) n.add(p.id); else n.delete(p.id); return n; })} /><span><TexText text={p.text} /></span></label></li>
        ))}
      </ul>
      <button type="button" className="wk-btn" disabled={busy || chosen.size === 0 || statementKind === undefined} onClick={() => void run(async () => {
        if (statementKind === undefined) return;
        const blocks = statementKind.fields.find((f) => f.type === 'blocks');
        const refField = statementKind.fields.find((f) => f.type === 'ref');
        for (const p of proposals.filter((x) => chosen.has(x.id))) {
          const about = [p.id, ...(target === undefined ? [] : [target.id])];
          await lib.saveEntity({ kinds: [statementKind.id], data: {
            ...(blocks === undefined ? {} : { [blocks.key]: [{ type: 'paragraph', text: p.text }] }),
            ...(refField === undefined ? {} : { [refField.key]: refField.multi ? about : about[0] })
          } });
        }
        setChosen(new Set());
      })}>{t('cogitaLearnPath.pending.create')}</button>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}

/**
 * 2026-11-05 (Prompt 24) — LINKS IN ANDERE WELTEN, DIE NICHT AUFGEHEN: das Ziel gibt es dort nicht mehr (gelöscht, umbenannt),
 * die Welt ist für dieses Konto nicht lesbar, oder ihr Name ist hier nicht bekannt. Lernende sehen sie nicht; hier stehen sie,
 * bis sie repariert sind. Nichts, solange es keine gibt.
 */
function BrokenWorldLinks({ pathOf }: { pathOf: (id: string) => string }) {
  const { lib } = useCtx();
  const broken = useBrokenWorldLinks();
  const W = worldWords(baseLang(lib));
  if (broken === null) return <p className="cg-muted" data-world-todo="checking">{W.todoChecking}</p>;
  if (broken.length === 0) return null;
  const isFlow = (id: string) => lib.docs('flow').some((d) => d.id === id);
  return (
    <section className="cg-card" data-world-todo={broken.length}>
      <h3>{W.todoTitle(broken.length)}</h3>
      <ul>
        {broken.map((b) => (
          <li key={`${b.from}|${b.ref.handle}:${b.ref.ref}`} data-world-todo-item={b.why}>
            <code>@@{b.ref.handle}:{b.ref.ref}</code>
            {' '}<span className="cg-muted">{W.todoIn} </span>
            <a className="cg-ref" href={isFlow(b.from) ? cogitaPath(lib.libraryId, 'przebiegi', b.from) : pathOf(b.from)}><TexText text={b.fromTitle} /></a>
            <span className="cg-muted"> — {b.why === 'broken' ? `${W.broken}: ${W.brokenNote(b.ref.ref, b.world)}` : b.why === 'unreadable' ? W.todoUnreadable(b.world) : W.unknownWorld(b.ref.handle)}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
