/**
 * THE WORDS OF A BUILD, IN PARTS. In a build no language is one bundle: the locale files are cut into groups by who uses
 * them (by the first name inside a file, `chat.kind`), each group is a small JSON file per language. Every `import()` of the build is written so that the words of the
 * chunk it opens (and of everything that chunk imports) are fetched BEFORE the chunk is evaluated
 * (`globalThis.__recreatioImport`, `core/i18n.tsx`); a chunk loaded at the start says at its first line which groups it
 * needs (`globalThis.__recreatioWords`), and `startI18n` fetches them before the first picture. So a text is never
 * asked for without its words, not even while a module is evaluated — as when a language was one bundle.
 *
 * In `vite dev`, in the node checks and in the check scripts' esbuild bundles nothing of this runs: the whole language is
 * one bundle, as before.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import type { Plugin } from 'vite';
// @ts-ignore a plain module shared with the node checks
import { wordsOf } from './scripts/lib/words-scan.mjs';

const LOCALES = fileURLToPath(new URL('./src/locales/', import.meta.url));
const LANGS = ['en', 'de', 'pl'] as const;
/* A group smaller than this (gzip bytes of its Polish words) joins the group it shares the most users with. */
const SMALL = 5000;
/* A word that nobody asked for weighs this much more when it would come with the first picture. */
const AT_START = 25;

interface Group { names: string[]; users: Set<string>; bytes: number }

/**
 * `first`: which chunks come together with a first picture, by its name (the program itself, a public page, the workspace). They are fetched at the same time, so they
 * count as ONE user: two groups of the same picture may join for nothing, a word that this picture does not need is dear.
 */
function merged(groups: Group[], first: ReadonlyMap<string, string>): Group[] {
  const own = groups.map((g) => g.users);
  const list = groups.map((g, i) => ({ names: g.names, bytes: g.bytes, at: [i], users: new Set([...g.users].map((u) => first.get(u) ?? u)) }));
  const pictures = new Set(first.values());
  const cost = (u: string): number => (pictures.has(u) ? AT_START : 1);
  const out = (): Group[] => list.map((g) => ({ names: g.names, bytes: g.bytes, users: new Set(g.at.flatMap((i) => [...own[i]!])) }));
  for (;;) {
    let at = -1;
    for (let i = 0; i < list.length; i += 1) if (list[i]!.bytes < SMALL && (at < 0 || list[i]!.bytes < list[at]!.bytes)) at = i;
    if (at < 0 || list.length < 2) return out();
    const small = list.splice(at, 1)[0]!;
    let best = 0;
    let least = Infinity;
    list.forEach((other, i) => {
      let extra = 0;
      for (const u of other.users) if (!small.users.has(u)) extra += small.bytes * cost(u);
      for (const u of small.users) if (!other.users.has(u)) extra += other.bytes * cost(u);
      /* Between equals, the smaller one. */
      extra += other.bytes / 1e6;
      if (extra < least) { least = extra; best = i; }
    });
    const into = list[best]!;
    list[best] = { names: [...into.names, ...small.names], users: new Set([...into.users, ...small.users]), bytes: into.bytes + small.bytes, at: [...into.at, ...small.at] };
  }
}

export function words(): Plugin {
  const found = new Map<string, Set<string>>();
  let names = new Set<string>();
  let wrapped = 0;
  let plan: Map<string, string[]> | null = null;

  return {
    name: 'recreatio-words',
    apply: 'build',
    enforce: 'post',
    config: () => ({ define: { __WORDS_SPLIT__: 'true' } }),
    buildStart() {
      names = new Set(readdirSync(join(LOCALES, 'en')).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)));
      found.clear();
      plan = null;
      wrapped = 0;
    },
    transform(code, id) {
      const path = id.replace(/\\/g, '/');
      if (path.includes('/node_modules/') || path.includes('/src/locales/')) return null;
      const got = wordsOf(code, names);
      if (got.size > 0) found.set(id, got);
      else found.delete(id);
      return null;
    },
    renderStart() { plan = null; },
    generateBundle() {
      if (wrapped === 0) this.error('no import() was seen: lazy chunks would come without their words (vite.words.ts)');
    },
    renderChunk(code, chunk, _options, meta) {
      if (plan === null) {
        plan = new Map();
        /* What the chunks ask for: whole files and single first names ("file.section"). */
        const asks = new Map<string, Set<string>>();
        let entry = '';
        for (const [file, one] of Object.entries(meta.chunks)) {
          if (one.isEntry && one.name === 'main') entry = file;
          for (const [id, mod] of Object.entries(one.modules)) {
            if (mod.renderedLength === 0) continue;
            for (const what of found.get(id) ?? []) (asks.get(what) ?? asks.set(what, new Set()).get(what)!).add(file);
          }
        }

        const read = new Map(LANGS.map((lang) => [lang, new Map([...names].map((n) => [n, JSON.parse(readFileSync(join(LOCALES, lang, `${n}.json`), 'utf8')) as Record<string, unknown>]))]));
        /* The pieces that are moved around: every first name of every file, with who needs it. */
        const same = new Map<string, Group>();
        for (const name of [...names].sort()) {
          const whole = asks.get(name) ?? new Set<string>();
          const sections = Object.keys(read.get('en')!.get(name)!);
          const any = new Set(whole);
          for (const section of sections) for (const u of asks.get(`${name}.${section}`) ?? []) any.add(u);
          for (const section of sections) {
            const by = new Set([...whole, ...(asks.get(`${name}.${section}`) ?? [])]);
            /* What no chunk asks for in a way the rule sees goes with whoever uses the file, else with the start: better loaded than missing. */
            if (by.size === 0) for (const u of any.size > 0 ? any : [entry]) by.add(u);
            const sig = [...by].sort().join('|');
            const group = same.get(sig) ?? same.set(sig, { names: [], users: by, bytes: 0 }).get(sig)!;
            group.names.push(`${name}.${section}`);
            group.bytes += gzipSync(JSON.stringify(read.get('pl')!.get(name)![section] ?? '')).length;
          }
        }
        /* What the program brings before anything is opened. */
        const first = new Map<string, string>();
        const follow = (file: string, picture = 'start:'): void => { if (first.has(file)) return; first.set(file, picture); for (const one of meta.chunks[file]?.imports ?? []) follow(one, picture); };
        if (entry !== '') { follow(entry); for (const one of meta.chunks[entry]?.dynamicImports ?? []) if (/(^|\/)mount-/.test(one)) follow(one); }
        /* … and what a public page brings: the first picture of most visitors. */
        for (const [file, one] of Object.entries(meta.chunks)) if (Object.keys(one.modules).some((id) => /[\\/]pages[\\/](PublicPage|PageParts)\.tsx$/.test(id))) follow(file, 'page:');
        /* … and what whoever is signed in sees first: the frame of the workspace and its start. */
        for (const [file, one] of Object.entries(meta.chunks)) if (Object.keys(one.modules).some((id) => /[\\/](shell[\\/]Workspace(Shell|Frame)|workspace[\\/]Workspace)\.tsx$/.test(id))) follow(file, 'work:');
        for (const group of merged([...same.values()], first)) {
          const sources = LANGS.map((lang) => {
            const out: Record<string, Record<string, unknown>> = {};
            for (const piece of group.names.sort()) {
              const [name, section] = piece.split('.') as [string, string];
              (out[name] ??= {})[section] = read.get(lang)!.get(name)![section];
            }
            return JSON.stringify(out);
          });
          /* Hex, so no two names differ only in case. */
          const id = createHash('sha256').update(sources.join('\n')).digest('hex').slice(0, 12);
          LANGS.forEach((lang, i) => this.emitFile({ type: 'asset', fileName: `assets/words-${lang}-${id}.json`, source: sources[i]! }));
          for (const file of group.users) (plan.get(file) ?? plan.set(file, []).get(file)!).push(id);
        }
      }
      /* Which groups a chunk needs with all it imports. */
      const needs = (file: string, seen = new Set<string>()): string[] => {
        if (seen.has(file)) return [];
        seen.add(file);
        return [...(plan!.get(file) ?? []), ...(meta.chunks[file]?.imports ?? []).flatMap((one) => needs(one, seen))];
      };
      let out = code.replace(/\bimport\(\s*(["'`])(\.[^"'`]*\.js)\1\s*\)/g, (all, _quote: string, path: string) => {
        const target = posix.join(posix.dirname(chunk.fileName), path);
        if (meta.chunks[target] === undefined) this.error(`${chunk.fileName}: import of ${path} names no chunk (vite.words.ts)`);
        const ids = [...new Set(needs(target))].sort();
        wrapped += 1;
        return ids.length === 0 ? all : `(globalThis.__recreatioImport||((_,f)=>f()))(${JSON.stringify(ids)},()=>${all})`;
      });
      const own = plan.get(chunk.fileName);
      if (own !== undefined) out = `(globalThis.__recreatioWords=globalThis.__recreatioWords||[]).push(${[...own].sort().map((i) => JSON.stringify(i)).join(',')});\n${out}`;
      return out === code ? null : { code: out, map: null };
    }
  };
}
