export async function debug({ open, ev, tap, tapAt, takeTool, settle, key, state, shot }) {
  await open({ lang: 'pl', sheet: 'circuit' }, [390, 844]);
  await key('Escape');
  await takeTool('Opornik');
  console.log(await state());
  await tapAt(200, 560);
  console.log(await state());
  await shot('dbg-res');
  console.log(await ev(`return h.q('.bn-box')?.innerText.slice(0, 800);`));
  console.log(await ev(`return h.qa('.bn-box [data-bn-value]').map((e) => e.dataset.bnValue + (e.getAttribute('aria-pressed') === 'true' ? '*' : ''));`));
}
