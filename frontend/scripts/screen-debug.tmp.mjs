export async function debug({ open, ev, tap, drag, takeTool, settle, key, state, shot }) {
  await open({ lang: 'pl', sheet: 'circuit' }, [390, 844]);
  await key('Escape');
  await shot('dbg-circuit');
  console.log(await ev(`return h.qa('[data-part], [data-so-part], g[data-id]').slice(0, 20).map((e) => e.tagName + ' ' + [...e.attributes].map((a) => a.name + '=' + a.value).join(' ').slice(0, 120));`));
  await tap(`h.q('[data-bn-toolc]')`);
  console.log(await ev(`return h.qa('[data-bn-entry]').map((e) => e.dataset.bnEntry + ':' + e.textContent.trim().slice(0, 30));`));
  await key('Escape');
  await key('Escape');
  await takeTool('Czynność');
  await tap(`h.word('piekarz')`);
  await key('Escape');
}
