/** Pages of websites that do not exist, in the shapes that websites have; every word invented. For `app-fetch-check.mjs` and `app-fetch-view-check.mjs`. `T`: the templates of `fetch-sources.json`, read. */
export const words = (c, v) => `Rzeka numer ${'abcdefghijklmnopqrstuvwxyz'[c % 26]} niesie ${'alfa beta gamma delta epsilon zeta eta theta jota kappa'.split(' ')[v % 10]} i liść ${'ąćęłńóśźż'[v % 9]}.`;
export const wiki = (title, c, count, { from = 1, skip = [], swap = false, inside = (v) => words(c, v), before = '', after = '', cls = 'prp-pages-output' } = {}) => {
  let list = Array.from({ length: count }, (_, i) => i + from).filter((v) => !skip.includes(v));
  if (swap) list = [list[1], list[0], ...list.slice(2)];
  const row = (v) => `<p><span style="color:#000;" id="${c}:${v}"><sup>${v}&#160;</sup></span>${v === 1 ? `<span style="font-size:130%"><b>R</b></span>${inside(v).slice(1)}` : inside(v)}</p>`;
  return JSON.stringify({ parse: { title, pageid: 1, text: `<div class="mw-parser-output"><div class="nav"><a href="/wiki/x">Poprzedni</a></div><div class="${cls}" lang="pl"><span class="ws-pagenum ws-noexport" id="Page_1">[538]</span><div class="center">ROZDZIAŁ</div><div style="font-size:85%;">Streszczenie rozdziału 1:2</div>${before}${list.map(row).join('\n')}${after}<div class="refsection"><ol class="references"><li>Uwaga wydawcy</li></ol></div></div><div>stopka</div></div>` } });
};
export const house = (book, c, count, { skip = [], from = 1, chapter = c, selected = `https://house.example.com/read/${book}/${c}`, end = '<div class="prev-next"></div>', extra = () => '', head = '' } = {}) => {
  const list = Array.from({ length: count }, (_, i) => i + from).filter((v) => !skip.includes(v));
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>Dom 1</title><script>var a="<span class=num>1</span>";</script>${head}</head><body><select><option value="https://house.example.com/read/${book}/${c + 1}">x</optiom><option value="${selected}" selected>${c}</optiom></select><div class="prev-next">dalej</div>
<p class="initial"><span class="num">${c}</span></p><p data-chapter="${chapter}" class="A4srodtytul2">Śródtytuł</p>
${list.map((v, i) => `${i % 3 === 0 ? `<p data-chapter="${chapter}" class="A4tekst">` : ''}<span class="num">${v}</span> ${words(c, v).replace('niesie', 'niesie<span class="footnote-trigger"> *<span class="footnote"><span class="num">9</span> przypis</span></span>')}${extra(v)} ${i % 3 === 2 ? '</p>' : ''}`).join('')}
${end}<p data-chapter="${chapter}">stopka <span class="num">1</span></p></body></html>`;
};
export const COUNT = { Gen: { 1: 31, 2: 25 }, Luke: { 1: 80, 2: 52, 10: 42 }, Matt: { 5: 48, 6: 34 }, Ps: { 22: 6, 23: 6, 50: 21, 51: 21, 21: 32 }, '1Cor': { 13: 13 }, '2John': { 1: 13 } };
const spelled = (t, name) => Object.entries(t.books).find(([, s]) => s === name)?.[0];
const enc = new TextEncoder();
/** Made-up websites: they answer what the addresses ask for. */
export const world = (T, asked, options = {}) => async (url) => {
  asked.push(url);
  const u = new URL(url);
  if (u.hostname === 'shelf.example.org') {
    const page = u.searchParams.get('page').replace(/_/g, ' '), [, name, c] = /^(.*) (\d+)$/.exec(page), id = spelled(T['old-bible'], name), n = COUNT[id]?.[c];
    /* what the Hebrew text calls a verse of its own (the heading of a psalm) is one here as well */
    return n === undefined ? { status: 404, type: 'application/json', bytes: enc.encode('{}') } : { status: 200, type: 'application/json; charset=utf-8', bytes: enc.encode(wiki(page, Number(c), n, options)) };
  }
  const [, , book, c] = u.pathname.split('/'), n = COUNT[spelled(T['own-bible'], book)]?.[c];
  return n === undefined ? { status: 404, type: 'text/html', bytes: enc.encode('') } : { status: 200, type: 'text/html; charset=UTF-8', bytes: enc.encode(house(book, Number(c), n, options)) };
};
