/**
 * LEXICON — WHAT ITS ENTRIES SHOW AND ASK FOR BEYOND THE FIELDS OF ANY KIND (2026-12-29): the other languages of a name, a definition, a
 * statement; the quiet hint at a long definition; what other layers added to an entry, with the sources of a thought by role; the way to add
 * something; what does not fit any more; the ready-made kinds to begin with. The rules stand in `languages.ts`, `layers.ts`, `scheme.ts`.
 */

import { useMemo, useState } from 'react';

import { useT } from '../../core/i18n';
import { toast } from '../../ui/dialogs';
import { TexText } from '../../ui/tex/Tex';
import { contentLangOf, sureLang } from '../lang';
import { placeText, type Entity, type FieldDef } from '../schema';
import { EntityPicker, Markup, useBusy, useCtx } from '../ui';
import { isLangCode, languageKey, languagesOf, mayHaveLanguages, plainLanguage, readLanguageKey, UNKNOWN_LANG, withLanguage } from './languages';
import { additionsOf, layeredOf, lexiconProblems, type LayerOrigin, type LexiconProblem } from './layers';
import { DEFINITION_LENGTH, isLongDefinition, kindIdOf, lexiconKindIn, missingKinds, SOURCE_ROLES, type SourceRole } from './scheme';
import { addLexiconKinds } from './start';

/** The name of a language in the language of the app; the code, if the browser does not know it. */
function languageName(code: string, locale: string): string {
  try { return new Intl.DisplayNames([locale], { type: 'language' }).of(code) ?? code; } catch { return code; }
}
const OFFERED = ['en', 'de', 'pl'] as const;
const WITH_LANGUAGES: ReadonlySet<string> = new Set(['name', 'definition', 'statement', 'text']);

/** Under a field: its other languages, and the hint at a definition that has become long. */
export function LexiconField({ field, kinds, data, writes, onPatch }: {
  field: FieldDef; kinds: readonly string[]; data: Readonly<Record<string, unknown>>; writes: boolean;
  onPatch: (patch: Readonly<Record<string, string | undefined>>) => void;
}) {
  const t = useT();
  const { lib } = useCtx();
  const [opened, setOpened] = useState<readonly string[]>([]);
  const [code, setCode] = useState('');
  if (!mayHaveLanguages(field)) return null;
  const lexicon = lexiconKindIn(lib, kinds) !== null;
  const own = (key: string): boolean => kinds.some((k) => lib.kind(k)?.fields.some((f) => f.key === key) === true);
  const some = Object.keys(data).some((k) => readLanguageKey(k, own)?.field === field.key);
  const offered = lexicon && WITH_LANGUAGES.has(field.key);
  if (!some && !offered) return null;
  const text = typeof data[field.key] === 'string' ? data[field.key] as string : '';
  /* What this base has said, else only what the words leave no doubt about: a guess would be stored as if somebody had said it. */
  const base = lib.settings().language ?? sureLang(text) ?? UNKNOWN_LANG;
  const said = languagesOf(data, field.key, base, own);
  const plain = plainLanguage(data, field.key) ?? base;
  const long = lexicon && field.key === 'definition' && isLongDefinition(text);
  const shown = [...new Set([...said.keys(), ...OFFERED, ...opened])].filter((l) => l !== plain);
  const could = plain === UNKNOWN_LANG && text.trim() !== '' ? [...new Set([...OFFERED, ...opened])].filter((l) => !said.has(l)) : [];
  const wrong = code !== '' && !isLangCode(code);
  return (
    <>
      {long && <p className="cg-muted" data-lexicon-long="">{t('lexicon.longDefinition', { length: text.trim().length, max: DEFINITION_LENGTH })}</p>}
      <details className="wk-fold" data-lexicon-languages={field.key} open={said.size > 1 || undefined}>
        <summary>{t('lexicon.languages.title')}{said.size > 1 ? ` (${[...said.keys()].filter((l) => l !== plain).join(', ')})` : ''}</summary>
        <p className="cg-muted">{plain === UNKNOWN_LANG ? text.trim() !== '' && t('lexicon.languages.unknown') : t('lexicon.languages.plain', { lang: languageName(plain, t.locale) })}</p>
        {writes && could.length > 0 && (
          <p className="cg-row">{could.map((l) => (
            <button key={l} type="button" className="wk-link-btn" data-lexicon-is={l} onClick={() => onPatch({ [languageKey(field.key, 'in')]: l })}>{t('lexicon.languages.itIs', { lang: languageName(l, t.locale) })}</button>
          ))}</p>
        )}
        {shown.map((lang) => {
          const label = t('lexicon.languages.one', { field: field.label, lang: languageName(lang, t.locale) });
          const change = (value: string) => onPatch(withLanguage(data, field.key, lang, value, base, own));
          return (
            <label key={lang} className="wk-field" lang={lang}><span>{label}</span>
              {field.type === 'line'
                ? <input value={said.get(lang) ?? ''} disabled={!writes} onChange={(e) => change(e.target.value)} data-lexicon-lang={lang} />
                : <textarea rows={3} value={said.get(lang) ?? ''} disabled={!writes} onChange={(e) => change(e.target.value)} data-lexicon-lang={lang} />}
            </label>
          );
        })}
        {writes && (
          <div className="cg-row">
            <input value={code} maxLength={3} aria-label={t('lexicon.languages.code')} placeholder={t('lexicon.languages.code')} aria-invalid={wrong} onChange={(e) => setCode(e.target.value.trim().toLowerCase())} />
            <button type="button" className="wk-link-btn" disabled={code === '' || wrong} onClick={() => { setOpened([...opened, code]); setCode(''); }}>{t('lexicon.languages.add')}</button>
            {wrong && <span className="cg-muted">{t('lexicon.languages.badCode')}</span>}
          </div>
        )}
      </details>
    </>
  );
}

/** Beside an entry: what the layers added to it, the sources of a thought with place and role, and the way to add something here. */
export function LayersBox({ entity, onOpen }: { entity: Entity; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib } = useCtx();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layered = useMemo(() => layeredOf(lib, entity.id), [lib, lib.revision, entity.id]);
  const kind = lexiconKindIn(lib, entity.kinds);
  if (layered === null || kind === null) return null; /* only the ready-made kinds: what others look like is theirs */
  const from = (o: LayerOrigin) => (o.own ? t('lexicon.additions.here') : t('lexicon.additions.from', { name: o.name }));
  const mayAdd = lib.writes && !lib.isOwn(entity.id) && kind !== 'addition';
  if (layered.additions.length === 0 && layered.sources.length === 0 && !mayAdd) return null;
  return (
    <section className="cg-card" data-lexicon-layers={entity.id}>
      {layered.sources.length > 0 && <h3>{t('lexicon.sourcesTitle')}</h3>}
      {SOURCE_ROLES.map((role) => {
        const mine = layered.sources.filter((s) => s.role === role);
        return mine.length === 0 ? null : (
          <div key={role} data-lexicon-role={role}>
            <strong>{t(`lexicon.role.${role}`)}</strong>
            <ul className="wk-list">
              {mine.map((s, i) => {
                const target = lib.entity(s.target);
                const name = target === undefined ? '…' : lib.labelTex(target);
                return (
                  <li key={i}>
                    <button type="button" className="cg-ref" disabled={target === undefined} onClick={() => onOpen(s.target)}><TexText text={s.place === '' ? name : placeText(target, s.place, name)} /></button>
                    {s.by !== entity.id && <span className="cg-muted"> · {from(s.from)}</span>}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
      {layered.additions.length > 0 && (
        <>
          <h3>{t('lexicon.additions.title')}</h3>
          {layered.additions.map((a) => {
            const text = lib.spoken(a.entity).data.text;
            return (
              <div key={a.entity.id} data-lexicon-addition={a.entity.id}>
                {typeof text === 'string' && text.trim() !== '' && <Markup text={text} />}
                <p className="cg-muted">{from(a.from)} · <button type="button" className="wk-link-btn" onClick={() => onOpen(a.entity.id)}>{t('lexicon.additions.open')}</button></p>
              </div>
            );
          })}
        </>
      )}
      {mayAdd && <AddHere entity={entity} />}
    </section>
  );
}

function AddHere({ entity }: { entity: Entity }) {
  const t = useT();
  const { lib } = useCtx();
  const { busy, failed, run } = useBusy();
  const [text, setText] = useState('');
  const [source, setSource] = useState<string | null>(null);
  const [place, setPlace] = useState('');
  const [role, setRole] = useState<SourceRole>('explains');
  const name = lib.origin(entity.id)?.name ?? '';
  const save = () => run(async () => {
    if (text.trim() === '' && source === null) throw new Error(t('lexicon.additions.nothing'));
    await addLexiconKinds(lib, ['addition']);
    const kind = kindIdOf(lib, 'addition');
    if (kind === undefined) throw new Error(t('lexicon.additions.nothing'));
    await lib.saveEntity({
      kinds: [kind],
      data: { of: entity.id, ...(text.trim() === '' ? {} : { text: text.trim() }), ...(source === null ? {} : { [role]: [place.trim() === '' ? source : { value: source, locator: place.trim() }] }) }
    });
    setText(''); setSource(null); setPlace('');
    toast(t('lexicon.additions.saved'));
  });
  return (
    <details className="wk-fold" data-lexicon-add="">
      <summary>{t('lexicon.additions.add')}</summary>
      <p className="cg-muted">{t('lexicon.additions.addHint', { name })}</p>
      <label className="wk-field"><span>{t('lexicon.additions.text')}</span><textarea rows={3} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <div className="wk-field"><span>{t('lexicon.additions.source')}</span><EntityPicker lib={lib} kinds={['work', 'quote']} refs value={source} onPick={setSource} /></div>
      {source !== null && (
        <div className="cg-row">
          <input value={place} aria-label={t('lexicon.place')} placeholder={t('lexicon.place')} onChange={(e) => setPlace(e.target.value)} />
          <select value={role} aria-label={t('lexicon.additions.role')} onChange={(e) => setRole(e.target.value as SourceRole)}>
            {SOURCE_ROLES.map((r) => <option key={r} value={r}>{t(`lexicon.role.${r}`)}</option>)}
          </select>
        </div>
      )}
      {failed !== null && <p className="wk-error">{failed}</p>}
      <button type="button" className="wk-btn" disabled={busy} onClick={() => void save()} data-lexicon-add-save="">{t('lexicon.additions.save')}</button>
    </details>
  );
}

/** One finding in words. */
export function problemText(t: ReturnType<typeof useT>, p: LexiconProblem, nameOf: (id: string) => string): string {
  return t(`lexicon.problem.${p.code}`, { at: p.at === '' ? '' : nameOf(p.at), of: p.of ?? '', target: p.target === undefined ? '' : nameOf(p.target), length: p.length ?? 0 });
}

/** What the author of this Lexicon should look at; nothing at all when everything fits. `only`: the findings of one entry. */
export function LexiconProblems({ only, onOpen }: { only?: string; onOpen: (id: string) => void }) {
  const t = useT();
  const { lib, sources } = useCtx();
  const { busy, failed, run } = useBusy();
  const loading = sources?.loading === true;
  const found = useMemo(() => {
    if (loading || !lib.writes || missingKinds(lib).length > 5) return [];
    const missing = (sources?.missing ?? []).filter((s) => s.kind === 'knowledge');
    /* A Lexicon that cannot be opened only matters where something here was added to it. */
    const all = lexiconProblems(lib, sources?.missing ?? [], contentLangOf(lib)).filter((p) => p.code !== 'base-missing' || (missing.some((m) => m.id === p.target) && additionsOf(lib).some((a) => a.from.own)));
    return only === undefined ? all : all.filter((p) => p.at === only);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lib, lib.revision, sources, only, loading]);
  if (found.length === 0) return null;
  const nameOf = (id: string) => { const e = lib.entity(id); return e === undefined ? '…' : lib.label(e); };
  return (
    <details className="cg-card" data-lexicon-problems={found.length} open={only !== undefined || undefined}>
      <summary>{t('lexicon.problem.title', { count: found.length })}</summary>
      <ul className="wk-list">
        {found.slice(0, 50).map((p, i) => (
          <li key={i} data-lexicon-problem={p.code}>
            {problemText(t, p, nameOf)}{' '}
            {p.at !== '' && only === undefined && <button type="button" className="wk-link-btn" onClick={() => onOpen(p.at)}>{t('lexicon.problem.open')}</button>}
            {p.code === 'base-changed' && <button type="button" className="wk-link-btn" disabled={busy} onClick={() => void run(() => lib.markChecked(p.at))}>{t('lexicon.problem.fits')}</button>}
          </li>
        ))}
      </ul>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </details>
  );
}

/** Among the kinds: the ready-made ones, as long as this base has none of them. */
export function ReadyKinds() {
  const t = useT();
  const { lib, writes } = useCtx();
  const { busy, failed, run } = useBusy();
  if (!writes || kindIdOf(lib, 'term') !== undefined) return null;
  return (
    <section className="cg-card" data-lexicon-start="">
      <h3>{t('lexicon.start.title')}</h3>
      <p className="cg-muted">{t('lexicon.start.what')}</p>
      <button type="button" className="wk-btn wk-btn-line" disabled={busy} onClick={() => void run(async () => { await addLexiconKinds(lib); toast(t('lexicon.start.added')); })}>{t('lexicon.start.add')}</button>
      {failed !== null && <p className="wk-error">{failed}</p>}
    </section>
  );
}
