/* The steps of scripts/app-screen-check.mjs (SCREEN §12), kept apart so the page and the browser stay in one place. */
export async function steps({ open, ev, shot, ok, SIZES, page }) {
  const center = async (expr) => ev(`const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); await h.frame(); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`);
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
  const tap = async (expr) => {
    const c = await center(expr);
    if (c === null) throw new Error(`nothing to tap: ${expr}`);
    await mouse('mouseMoved', c[0], c[1]); await mouse('mousePressed', c[0], c[1]); await mouse('mouseReleased', c[0], c[1]);
    await ev('await h.frame(); await h.frame();');
  };
  const drag = async (from, to) => {
    const a = await center(from), b = await center(to);
    await mouse('mouseMoved', a[0], a[1]); await mouse('mousePressed', a[0], a[1]);
    for (let i = 1; i <= 6; i += 1) await mouse('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6);
    await mouse('mouseReleased', b[0], b[1]);
    await ev('await h.frame(); await h.frame();');
  };
  const state = () => ev(`return { mode: h.mode(), done: h.ws().wsbDone ?? '', open: h.ws().wsbOpen ?? '', own: h.ws().wsbOwn ?? '', ring: h.ring(), line: h.line(), box: h.q('.bn-box')?.dataset.bnBox ?? null };`);

  if (process.env.ONLY === 'explore') {
    await open({ lang: 'pl', sheet: 'screen' }, [390, 844]);
    await ev(`await h.key('Escape');`);
    await tap(`h.q('[data-bn-toolc]')`);
    await tap(`h.tile('Czynność')`);
    console.log('after tile', await state());
    await tap(`h.word('piekarz')`);
    console.log('after piekarz', await state());
    await tap(`h.word('Potem')`);
    await tap(`h.word('chleb')`);
    console.log('after chleb', await state());
    await shot('x-b-done');
    console.log(await ev(`return h.qa('[data-tx] [data-w]').slice(0, 12).map((e) => e.className + '|' + e.textContent);`));
    await tap(`h.word('chleb')`);
    console.log('tap marked chleb in hand', await state());
    await shot('x-pick');
    console.log(await ev(`return { box: h.q('.bn-box')?.innerText.slice(0, 400) };`));
    return;
  }
}
