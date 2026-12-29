/**
 * Which words a piece of code can ask for — the one rule shared by the build (`vite.words.ts`) and the check
 * (`app-i18n-check.mjs`). The answer holds `"<file>"` (any key of it) or `"<file>.<section>"` (the keys under one first name):
 *   a literal or a template that begins with "<file>.<section>" followed by a dot or its end   `t('chat.title')`, `t(\`chat.kind.${x}\`)`
 *   one that begins with "<file>." and goes on with something computed: the whole file           `t(\`chat.${x}\`)`, `'chat.' + k`
 *   a constant that is exactly a file's name, in code that asks with `${it}.…`: the whole file  const K = 'workTemplates'
 */
export function wordsOf(code, names) {
  const found = new Set();
  for (const m of code.matchAll(/(['"`])([a-z][A-Za-z0-9]*)\.(?!json\1|tsx?\1)(?=[A-Za-z0-9_$]|\1)/g)) {
    if (!names.has(m[2])) continue;
    const rest = /^([A-Za-z0-9_]+)(.?)/.exec(code.slice(m.index + m[0].length, m.index + m[0].length + 200));
    found.add(rest !== null && (rest[2] === '.' || rest[2] === m[1]) ? `${m[2]}.${rest[1]}` : m[2]);
  }
  if (code.includes('`${')) {
    for (const m of code.matchAll(/\b(?:const|let|var) ([A-Za-z_$][\w$]*)\s*=\s*(['"`])([a-z][A-Za-z0-9]*)\2/g)) {
      if (names.has(m[3]) && code.includes('`${' + m[1] + '}.')) found.add(m[3]);
    }
  }
  return found;
}
