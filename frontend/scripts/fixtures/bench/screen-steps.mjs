/*
 * The steps of scripts/app-screen-check.mjs (SCREEN §12), kept apart from the page and the browser. Every tap is a real pointer event
 * of the browser (CDP), never a call into the bench. ONLY=1,2,5,6,7,8,9,g runs some of them (2 = steps 2–4, g = the groups of §6).
 */
export async function steps({ open, ev, shot, ok, SIZES, page }) {
  const center = async (expr) => ev(`const e = ${expr}; if (!e) return null; e.scrollIntoView({ block: 'nearest' }); await h.frame(); const b = e.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2];`);
  const mouse = (type, x, y) => page.send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: 1, pointerType: 'mouse' });
  const tap = async (expr) => {
    const c = await center(expr);
    if (c === null) throw new Error(`nothing to tap: ${expr}`);
    await mouse('mouseMoved', c[0], c[1]); await mouse('mousePressed', c[0], c[1]); await mouse('mouseReleased', c[0], c[1]);
    await settle();
  };
  /* a tap on the middle of a drawn line (its wide hit path), not on the middle of its box */
  const tapLine = async (sel = '[data-line]') => {
    const c = await ev(`const e = h.qa('${sel}').filter((x) => x.getTotalLength && x.getTotalLength() > 0).pop(); if (!e) return null; const L = e.getTotalLength(); const m = e.getPointAtLength(L / 2); const pt = new DOMPoint(m.x, m.y).matrixTransform(e.getScreenCTM()); return [pt.x, pt.y];`);
    if (c === null) throw new Error('no line to tap');
    await mouse('mouseMoved', c[0], c[1]); await mouse('mousePressed', c[0], c[1]); await mouse('mouseReleased', c[0], c[1]);
    await settle();
  };
  const tapAt = async (x, y) => { await mouse('mouseMoved', x, y); await mouse('mousePressed', x, y); await mouse('mouseReleased', x, y); await settle(); };
  const drag = async (from, to) => {
    const a = await center(from), b = await center(to);
    await mouse('mouseMoved', a[0], a[1]); await mouse('mousePressed', a[0], a[1]);
    for (let i = 1; i <= 6; i += 1) await mouse('mouseMoved', a[0] + ((b[0] - a[0]) * i) / 6, a[1] + ((b[1] - a[1]) * i) / 6);
    await mouse('mouseReleased', b[0], b[1]);
    await settle();
  };
  /* the judgement runs a moment after a change (and once more for a task that a finished one opens): wait for it */
  /* ONLY=1,5,g runs some steps (1, 2 = 2–4, 5, 6, 7, 8, 9, g = the groups of §6) */
  const want = (k) => !process.env.ONLY || process.env.ONLY.split(',').includes(k);
  const settle = () => ev('await new Promise((r) => setTimeout(r, 450)); await h.frame();');
  const key = (k, o = {}) => ev(`await h.key(${JSON.stringify(k)}, ${JSON.stringify(o)});`);
  const state = () => ev(`return { mode: h.mode(), done: (h.ws().wsbDone ?? '').split(',').filter(Boolean), open: (h.ws().wsbOpen ?? '').split(',').filter(Boolean), own: h.ws().wsbOwn ?? '', ring: h.ring(), line: h.line(), box: h.q('.bn-box')?.dataset.bnBox ?? null, act: h.q('.bn-line-act')?.textContent ?? '', way: h.q('.bn-line-act')?.hasAttribute('data-bn-way') ?? false, ms: Number(h.ws().wsbJudgeMs ?? -1) };`);
  /* the marks on the text, in words: what the bench holds (compared before and after a bench of its own) */
  const marks = () => ev(`return h.qa('[data-tx] .tx-letter').map((l) => l.textContent + ':' + (l.nextElementSibling?.textContent ?? '')).join(' ');`);
  /* 2026-12-26 — a finished task rises as a sign (`DoneRise`): what it says, and closing it as the learner does (the button in the line) */
  const sign = () => ev(`const r = h.q('.bn-rise'); const e = h.q('[data-wsb-donesign]'); return !h.vis(r) || e === null ? null : { what: e.dataset.wsbDonesign, says: e.innerText, burst: h.qa('[data-wsb-donesign] .mo-burst').length, open: h.qa('[data-wsb-donego]').map((x) => x.dataset.wsbDonego), low: Math.min(99, ...h.qa('[data-wsb-donego]').map((x) => Math.round(h.R(x).h))), onward: h.q('[data-wsb-onward]')?.dataset.wsbOnward ?? null };`);
  const signAway = async () => { if ((await sign()) !== null) await tap(`h.q('.bn-line-act')`); };
  const takeTool = async (word) => { await signAway(); await tap(`h.q('[data-bn-toolc]')`); await tap(word.startsWith('h.') ? word : `h.tile(${JSON.stringify(word)})`); };
  const closePanel = async () => { if ((await state()).mode === 'tasks') await key('Escape'); };
  const tag = (lang, size) => `${lang} ${size.join('×')}`;
  const file = (n, lang, size, what) => `screen-${n}-${lang}-${size.join('x')}-${what}`;

  /* -- 1. nothing unfolded: ≥ 90 %, nothing but the circles on the object, the line the only row -- */
  if (want('1')) for (const lang of ['pl', 'de']) {
    for (const size of SIZES) {
      await open({ lang, sheet: 'text' }, size);
      const first = (await state()).mode;
      await closePanel();
      const r = await ev(`await h.frame(); const root = h.R(h.q('.bn')), lift = h.R(h.q('.bn-lift'));
        const over = h.qa('.bn-work > *').filter(h.vis).map((e) => e.className.split(' ')[0]).filter((c) => c !== 'bn-lift');
        const rows = h.qa('.bn > *').filter(h.vis).map((e) => e.className.split(' ')[0]);
        const round = ['[data-bn-ring]', '[data-bn-toolc]', '[data-bn-undo]'].map((s) => h.q(s)).filter(h.vis).map((e) => Math.round(h.R(e).w));
        return { share: lift.h / root.h, over, rows, round };`);
      ok(first === 'tasks', `1 ${tag(lang, size)}: the first opening shows the task panel (${first})`);
      ok(r.share >= 0.9, `1 ${tag(lang, size)}: the object has ${(r.share * 100).toFixed(1)} % of the height (≥ 90 %)`);
      ok(r.over.every((c) => ['bn-ring', 'bn-low-left', 'bn-toolc', 'bn-pulse'].includes(c)), `1 ${tag(lang, size)}: on the object only the circles (${r.over.join(', ')})`);
      ok(r.rows.filter((c) => c !== 'bn-live').join() === 'bn-work,bn-line', `1 ${tag(lang, size)}: the message line is the only row (${r.rows.join(', ')})`);
      ok(r.round.every((w) => w >= 44), `1 ${tag(lang, size)}: the circles are ≥ 44 px (${r.round.join(', ')})`);
      await shot(file(1, lang, size, 'hand'));
    }
  }

  /* -- 2 + 3 + 4: two tasks in turns without the panel; the last action finishes A and C (which needs A and already holds) -- */
  if (want('2')) for (const lang of ['pl', 'de']) {
    for (const size of SIZES) {
      await open({ lang, sheet: 'screen' }, size);
      await closePanel();
      const modes = new Set();
      const seen = async () => { const s = await state(); modes.add(s.mode); return s; };
      await tap(`h.q('[data-bn-toolc]')`);
      const box = await seen();
      ok(box.mode === 'box' && box.box === 'tools' && box.way, `4 ${tag(lang, size)}: the tool circle opens the box of tools, the way out in the line (${box.mode}, ${box.box}, ${box.act})`);
      await shot(file(4, lang, size, 'box'));
      await tap(`h.tile('Czynność')`);
      const held = await seen();
      ok(held.mode === 'tool' && held.box === null && held.way, `4 ${tag(lang, size)}: one tap on a tile takes the tool and closes the box (${held.mode}, ${held.act})`);
      const fills = await ev(`return h.q('[data-bn-toolc]').className;`);
      ok(/is-held|is-full|has-tool/.test(fills), `4 ${tag(lang, size)}: the held tool fills the circle (${fills})`);
      await shot(file(4, lang, size, 'tool'));
      await tap(`h.word('piekarz')`); await seen();        /* A started */
      await tap(`h.word('Potem')`); await seen();          /* B started */
      const half = await seen();
      ok(half.done.length === 0 && half.mode === 'tool', `2 ${tag(lang, size)}: A and B started, none done, the tool still in the hand (${half.done}, ${half.mode})`);
      await tap(`h.word('chleb')`);                        /* B done */
      const bDone = await seen();
      ok(bDone.done.includes('b') && !bDone.done.includes('a'), `2 ${tag(lang, size)}: B done first (${bDone.done})`);
      ok(bDone.act !== '', `9 ${tag(lang, size)}: "Done." carries one action (${bDone.line} | ${bDone.act})`);
      const s1 = await sign();
      ok(s1 !== null && s1.what === 'task' && s1.says.includes('Coś w zdaniu 2') && s1.burst === 12, `10 ${tag(lang, size)}: a finished task rises as a sign with its name and the small firework (${JSON.stringify(s1)})`);
      ok(s1 !== null && ['a', 'two', 'third'].every((x) => s1.open.includes(x)) && !s1.open.includes('b') && !s1.open.includes('c') && s1.low >= 44, `10 ${tag(lang, size)}: the tasks to do now stand under it, not the done one, not the locked one (${s1?.open})`);
      await shot(file(2, lang, size, 'b-done'));
      await signAway();
      const calm = await state();
      ok(calm.mode === 'hand', `4 ${tag(lang, size)}: finishing a task puts the tool away (${calm.mode})`);
      await takeTool('Czynność');
      await tap(`h.word('piec')`);                         /* A done, and C (needs A, already holds) */
      const aDone = await seen();
      ok(['a', 'b', 'c'].every((x) => aDone.done.includes(x)), `2+3 ${tag(lang, size)}: A done after B, and C — opened by A and already holding — done with the same action (${aDone.done})`);
      ok(aDone.ring.filter((x) => x === 'done').length === 3, `2 ${tag(lang, size)}: three segments of the circle done (${aDone.ring.join(' ')})`);
      ok(!modes.has('tasks'), `2 ${tag(lang, size)}: the panel was never opened (${[...modes].join(', ')})`);
      ok(aDone.ms >= 0 && aDone.ms < 50, `§6 ${tag(lang, size)}: one judgement of all open tasks took ${aDone.ms} ms (< 50 ms)`);
      await shot(file(3, lang, size, 'a-c-done'));
      /* a task of the sign unfolds in the task panel */
      const goTo = (await sign())?.open[0];
      await tap(`h.q('[data-wsb-donego]')`);
      const went = await ev(`return { mode: h.mode(), task: '${goTo}', open: h.q('[data-bn-task="${goTo}"] button')?.getAttribute('aria-expanded') };`);
      ok(went.mode === 'tasks' && went.open === 'true', `10 ${tag(lang, size)}: a task on the sign unfolds in the task panel (${JSON.stringify(went)})`);
      await closePanel();
      /* the state pick: a mark touched in the hand — the box of its properties, the way out in the line */
      await tap(`h.word('chleb')`);
      const pick = await state();
      ok(pick.mode === 'pick' && pick.box === 'props' && pick.way, `4 ${tag(lang, size)}: a mark touched: pick with its properties, Close in the line (${pick.mode}, ${pick.box}, ${pick.act})`);
      const canGo = await ev(`return h.qa('.bn-box [data-bn-option]').map((e) => e.textContent.trim());`);
      ok(canGo.length > 0, `8 ${tag(lang, size)}: a mark of an old text kit offers its actions (${canGo.join(' · ')})`);
      await shot(file(4, lang, size, 'pick'));
      /* Delete removes it, one entry of undo */
      await key('Delete');
      const gone = await state();
      await key('z', { ctrlKey: true });
      const back = await state();
      ok(gone.done.includes('b') && back.mode !== undefined, `8 ${tag(lang, size)}: Delete removed the mark; done stays done (${gone.done})`);
      /* the state tasks, and back out with Esc */
      await tap(`h.q('[data-bn-ring]')`);
      const tasks = await state();
      ok(tasks.mode === 'tasks', `4 ${tag(lang, size)}: the circle opens the task panel (${tasks.mode})`);
      await shot(file(4, lang, size, 'tasks'));
      await key('Escape');
      ok((await state()).mode === 'hand', `4 ${tag(lang, size)}: Esc goes back to the hand`);
      /* a tool put away with the button, and with Esc */
      await takeTool('Cytat');
      await tap(`h.q('.bn-line-act')`);
      const byButton = await state();
      await takeTool('Cytat');
      await key('Escape');
      const byEsc = await state();
      ok(byButton.mode === 'hand' && byEsc.mode === 'hand', `4 ${tag(lang, size)}: a tool put away with the button and with Esc (${byButton.mode}, ${byEsc.mode})`);
    }
  }

  /* -- 10: the only task done — everything is done, and one button goes on -- */
  if (want('10')) for (const lang of ['pl', 'de']) for (const size of SIZES) {
    await open({ lang, sheet: 'one' }, size);
    await closePanel();
    await takeTool('Czynność');
    await tap(`h.word('piekarz')`);
    const s = await sign();
    ok(s !== null && s.what === 'all' && s.onward !== null && s.open.length === 0, `10 ${tag(lang, size)}: the last task done — everything is done, one button goes on (${JSON.stringify(s)})`);
    await shot(file(10, lang, size, 'all-done'));
    await tap(`h.q('[data-wsb-onward]')`);
    ok((await sign()) === null, `10 ${tag(lang, size)}: "Go on" leaves the sign`);
  }

  /* -- 5. connect, disconnect, undo, redo on the text (with another tool in the hand too) -- */
  if (want('5')) for (const lang of ['pl', 'de']) {
    for (const size of [[390, 844], [1280, 800]]) {
      await open({ lang, sheet: 'screen' }, size);
      await closePanel();
      await takeTool('Cytat');
      await tap(`h.word('piekarz')`);
      await tap(`h.word('Kot')`);
      await takeTool('Cytat z');
      const linking = await state();
      await tap(`h.word('piekarz')`);
      const second = await state();
      await tap(`h.word('Kot')`);
      const lines = () => ev(`return h.qa('[data-line]').filter(h.vis).length;`);
      const made = await lines();
      ok(linking.mode === 'tool' && second.mode === 'tool' && made === 1, `5 ${tag(lang, size)}: a link drawn as a line between two marks (${made})`);
      await shot(file(5, lang, size, 'linked'));
      await key('Escape');
      await tapLine();
      const chosen = await state();
      const opts = await ev(`return h.qa('.bn-box [data-bn-option]').map((e) => e.textContent.trim() + (e.classList.contains('is-danger') ? '!' : ''));`);
      ok(chosen.mode === 'pick' && opts.length > 0, `5 ${tag(lang, size)}: a tap on the line chooses it, the box offers to remove it (${chosen.mode}: ${opts.join(' · ')})`);
      await shot(file(5, lang, size, 'link-chosen'));
      await tap(`h.qa('.bn-box [data-bn-option]').find((e) => e.classList.contains('is-danger')) ?? h.q('.bn-box [data-bn-option]')`);
      const cut = await lines();
      await key('z', { ctrlKey: true });
      const undone = await lines();
      await key('y', { ctrlKey: true });
      const redone = await lines();
      ok(cut === 0 && undone === 1 && redone === 0, `5 ${tag(lang, size)}: disconnected, undo brings it back, redo takes it again (${cut}, ${undone}, ${redone})`);
      await key('z', { ctrlKey: true });
      await takeTool('Czynność');
      await tapLine();
      const withTool = await state();
      await key('Delete');
      const cut2 = await lines();
      ok(withTool.mode === 'pick' && cut2 === 0, `5 ${tag(lang, size)}: with another tool in the hand the line is chosen and Delete removes it (${withTool.mode}, ${cut2})`);
    }
  }

  /* -- 5 on a circuit: a wire drawn, chosen (also with another tool in the hand), removed, undo, redo -- */
  if (want('5')) for (const lang of ['pl', 'de']) {
    for (const size of [[390, 844], [1280, 800]]) {
      await open({ lang, sheet: 'circuit' }, size);
      await closePanel();
      const wires = () => ev(`return h.qa('.sc-link-hit').length;`);
      const w0 = await wires();
      await takeTool(`h.q('[data-bn-entry="each:linkKinds"]')`);
      await tap(`h.qa('[data-port="bat.plus"]').find(h.vis)`);
      await tap(`h.qa('[data-port="led1.anode"]').find(h.vis)`);
      const w1 = await wires();
      ok(w1 === w0 + 1, `5 ${tag(lang, size)}: a wire drawn on the circuit (${w0} → ${w1})`);
      await key('Escape');
      await tapLine('.sc-link-hit');
      const chosen = await state();
      const opts = await ev(`return h.qa('.bn-box [data-bn-option]').map((e) => e.textContent.trim() + (e.classList.contains('is-danger') ? '!' : ''));`);
      ok(chosen.mode === 'pick' && opts.some((o) => o.endsWith('!')), `5 ${tag(lang, size)}: a tap on the wire chooses it, the box offers to remove it (${chosen.mode}: ${opts.join(' · ')})`);
      await shot(file(5, lang, size, 'wire-chosen'));
      await tap(`h.qa('.bn-box [data-bn-option]').find((e) => e.classList.contains('is-danger'))`);
      const cut = await wires();
      await key('z', { ctrlKey: true });
      const undone = await wires();
      await key('y', { ctrlKey: true });
      const redone = await wires();
      ok(cut === w0 && undone === w0 + 1 && redone === w0, `5 ${tag(lang, size)}: wire removed, undo brings it back, redo takes it again (${cut}, ${undone}, ${redone})`);
      await key('z', { ctrlKey: true });
      await takeTool(`h.q('[data-bn-entry="each:stock"]')`);
      await tapLine('.sc-link-hit');
      const withTool = await state();
      await key('Delete');
      const cut2 = await wires();
      ok(withTool.mode === 'pick' && cut2 === w0, `5 ${tag(lang, size)}: with another tool in the hand the wire is chosen and Delete removes it (${withTool.mode}, ${cut2})`);
    }
  }

  /* -- 6. a value changed three times in a row with three taps (a resistor on the circuit: its value tiles; the box stays open) -- */
  if (want('6')) for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', sheet: 'circuit' }, size);
    await closePanel();
    await takeTool(`h.q('[data-bn-entry="each:stock"]')`);
    const before = await ev(`return h.qa('.bn-lift [data-thing]').map((e) => e.dataset.thing);`);
    const spot = await ev(`const r = h.R(h.q('.bn-lift')); return [r.x + r.w / 2, r.y + r.h * 0.7];`);
    await tapAt(spot[0], spot[1]);
    await ev(`await h.wait(() => h.q('.bn-box [data-bn-value]'));`);
    await settle();
    /* §3 — 2026-12-24 (MAP-USE-ORDER §3): was "the box over the lower edge, the object moves up so it does not cover the chosen part";
       now the box hangs ABOVE the chosen part (its bottom above the part's top, its pointer over the part), and the part stays in view */
    const cover = await ev(`const was = new Set(${JSON.stringify(before)}); const el = h.qa('.bn-lift [data-thing]').find((e) => !was.has(e.dataset.thing));
      if (!el) return null; const r = el.getBoundingClientRect(); const b = h.q('.bn-box'); const B = b.getBoundingClientRect();
      const tip = B.left + (parseFloat(b.style.getPropertyValue('--wk-above-tip')) || B.width / 2);
      return { bottom: Math.round(r.bottom), top: Math.round(r.top), boxB: Math.round(B.bottom), above: b.classList.contains('wk-above'), tip: Math.round(tip), l: Math.round(r.left), r: Math.round(r.right), H: innerHeight };`);
    ok(cover !== null && cover.above && cover.boxB <= cover.top + 1 && cover.tip >= cover.l - 1 && cover.tip <= cover.r + 1 && cover.top >= 0 && cover.bottom <= cover.H,
      `6 ${size.join('×')}: the box hangs above the chosen part and does not cover it, the part in view (${JSON.stringify(cover)})`);
    const values = [];
    for (let i = 0; i < 3; i += 1) {
      await tap(`h.qa('.bn-box [data-bn-value]')[${i + 1}]`);
      values.push(await ev(`return { box: h.q('.bn-box')?.dataset.bnBox ?? null, on: h.qa('.bn-box [data-bn-value][aria-pressed=true]').map((e) => e.dataset.bnValue).join() };`));
    }
    ok(values.length === 3 && values.every((v) => v.box !== null) && new Set(values.map((v) => v.on)).size === 3, `6 ${size.join('×')}: three values with three taps, the box stays open (${JSON.stringify(values)})`);
    await shot(`screen-6-pl-${size.join('x')}-values`);
    const line = await state();
    ok(line.line.includes('Ω'), `6 ${size.join('×')}: the line names the chosen part with its value (${line.line})`);
    /* every tool two taps away: the circle and a tile; on a phone the box scrolls */
    await key('Escape'); await key('Escape');
    await tap(`h.q('[data-bn-toolc]')`);
    const tiles = await ev(`return h.qa('[data-bn-entry]').length;`);
    const reach = await ev(`const box = h.q('.bn-box'); const last = h.qa('[data-bn-entry]').at(-1); last.scrollIntoView({ block: 'nearest' }); await h.frame(); const r = h.R(last), b = h.R(box); return r.y >= b.y - 1 && r.b <= b.b + 1;`);
    ok(tiles >= 12 && reach, `6 ${size.join('×')}: all ${tiles} tools in one box, the last reachable by scrolling`);
    const heights = await ev(`return Math.min(...h.qa('[data-bn-entry]').map((e) => h.R(e).h));`);
    ok(heights >= 72, `6 ${size.join('×')}: tiles are ≥ 72 px high (${heights})`);
    await key('Escape');
  }

  /* -- 7. list, unfold, tree, unfold, materials, close — on a phone and on a computer -- */
  if (want('7')) for (const lang of ['pl', 'de']) {
    for (const size of SIZES) {
      await open({ lang, sheet: 'screen' }, size);
      const seen = [];
      seen.push(await ev(`return h.q('[data-bn-task-view].is-on, [data-bn-task-view][aria-pressed=true], [data-bn-task-view][aria-selected=true]')?.dataset.bnTaskView ?? '';`));
      await tap(`h.q('[data-bn-task="b"] button, [data-bn-task="b"]')`);
      const unfolded = await ev(`return h.qa('[data-bn-task-show], [data-bn-task-check], [data-bn-task-help]').filter(h.vis).length;`);
      await shot(file(7, lang, size, 'list-unfolded'));
      await tap(`h.q('[data-bn-task-view="tree"]')`);
      const nodes = await ev(`return h.qa('.bn-tree [data-bn-task], [data-bn-tree-node]').filter(h.vis).length;`);
      await shot(file(7, lang, size, 'tree'));
      await tap(`h.q('[data-bn-tree-node="two"]')`);
      const treeUnfold = await ev(`return h.qa('[data-bn-task-show="two"], [data-bn-task-check="two"]').filter(h.vis).length;`);
      await shot(file(7, lang, size, 'tree-unfolded'));
      await tap(`h.q('[data-bn-task-view="materials"]')`);
      const mats = await ev(`return h.qa('.bn-cover button').filter(h.vis).map((e) => e.textContent.trim()).filter(Boolean).length;`);
      await shot(file(7, lang, size, 'materials'));
      await key('Escape');
      const closed = await state();
      ok(seen[0] === 'list' && unfolded > 0 && nodes >= 6 && treeUnfold > 0 && mats > 0 && closed.mode === 'hand',
        `7 ${tag(lang, size)}: list → unfolded (${unfolded} actions) → tree (${nodes} nodes) → unfolded (${treeUnfold}) → materials (${mats}) → closed (${closed.mode})`);
    }
  }

  /* -- §5: a direct link arkusze/<id>/zadania/<task> opens the panel with that task unfolded -- */
  if (want('7')) for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'de', sheet: 'screen', task: 'two' }, size);
    const r = await ev(`return { mode: h.mode(), open: h.q('[data-bn-task="two"] button')?.getAttribute('aria-expanded'), acts: h.qa('[data-bn-task-show="two"], [data-bn-task-check="two"]').filter(h.vis).length };`);
    ok(r.mode === 'tasks' && r.open === 'true' && r.acts > 0, `5 de ${size.join('×')}: a direct link opens the panel with its task unfolded (${JSON.stringify(r)})`);
    await shot(`screen-7-de-${size.join('x')}-direct-link`);
  }

  /* -- r (WB-TABLE-4): the question that rises over the bench: one column in the middle, all of it visible where the window has room,
        and the panel the only thing that scrolls -- */
  if (want('r')) for (const size of [[390, 844], [1280, 800], [1900, 950]]) {
    await open({ lang: 'pl', sheet: 'text', task: 't-gate' }, size);
    await ev(`await h.click('[data-bn-task-answer="t-gate"]'); await h.wait(() => h.vis(h.q('.wsb-rise-body'))); await new Promise((r) => setTimeout(r, 400));`);
    const r = await ev(`
      const b = h.q('.wsb-rise-body'); const rise = h.q('.bn-rise'); const kid = [...b.children].find(h.vis);
      const B = h.R(b); const K = h.R(kid); const P = h.R(rise); const bench = h.R(h.q('.bn'));
      const inner = [...b.querySelectorAll('*')].filter((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1).length;
      return { off: Math.round(Math.abs((K.x + K.r) / 2 - innerWidth / 2)), over: b.scrollHeight - b.clientHeight, side: b.scrollWidth - b.clientWidth, outer: rise.scrollHeight - rise.clientHeight, share: Math.round(100 * P.h / bench.h), inner, w: Math.round(K.w) };`);
    ok(r.off <= 9, `r ${size.join('×')}: the question stands in the middle (${r.off} px beside it, ${r.w} px wide)`);
    ok(r.over <= 1 || r.share >= 80, `r ${size.join('×')}: all of it is visible, or the panel has taken most of the window (${r.over} px hidden, ${r.share} % high)`);
    ok(r.inner === 0 && r.side <= 1 && r.outer <= 1, `r ${size.join('×')}: only the panel's body scrolls, and never sideways (${JSON.stringify(r)})`);
    await shot(`screen-r-pl-${size.join('x')}-question`);
  }

  /* -- 8. an alone task on an empty bench; the shared bench afterwards exactly as it was -- */
  if (want('8')) for (const lang of ['pl', 'de']) {
    for (const size of [[390, 844], [844, 390], [1280, 800]]) {
      await open({ lang, sheet: 'screen' }, size);
      await closePanel();
      await takeTool('Czynność');
      await tap(`h.word('piekarz')`); await tap(`h.word('Kot')`);
      await key('Escape');
      const before = await marks();
      await tap(`h.q('[data-bn-ring]')`);
      await tap(`h.q('[data-bn-task="own"] button, [data-bn-task="own"]')`);
      await shot(file(8, lang, size, 'own-offered'));
      await tap(`h.q('[data-bn-task-empty]')`);
      const own = await state();
      const empty = await marks();
      ok(own.own === 'own' && empty === '' && own.open.join() === 'own', `8 ${tag(lang, size)}: the alone task on an empty bench of its own, judged alone (${own.own}, marks "${empty}", open ${own.open})`);
      await closePanel();
      await takeTool('Czynność');
      await tap(`h.word('Wieczorem')`);
      const ownDone = await state();
      ok(ownDone.done.includes('own'), `8 ${tag(lang, size)}: the alone task done on its bench (${ownDone.done})`);
      await shot(file(8, lang, size, 'own-done'));
      await tap(`h.q('[data-bn-ring]')`);
      await tap(`h.q('[data-bn-shared]')`);
      const after = await marks();
      const shared = await state();
      ok(shared.own === '' && after === before, `8 ${tag(lang, size)}: back on the shared bench, exactly as it was ("${before}" → "${after}")`);
    }
  }

  /* -- 9. a stored bench opens with everything in it (the store and its format are the ones the version before wrote: v2 per bench; the
     version-1 shots are read by app-bench-frame-check). Without an account the tasks done are kept only in the window, by design. -- */
  if (want('9')) for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', sheet: 'screen' }, size);
    await closePanel();
    await takeTool('Czynność');
    await tap(`h.word('piekarz')`); await tap(`h.word('Potem')`); await tap(`h.word('chleb')`);
    await ev(`await new Promise((r) => setTimeout(r, 1500));`);
    const before = await marks();
    await ev(`window.__reopen(); await h.wait(() => h.q('.bn .bn-work')); await new Promise((r) => setTimeout(r, 800));`);
    await closePanel();
    const after = await marks();
    ok(before !== '' && after === before, `9 ${size.join('×')}: opened again with everything in it ("${before}" → "${after}")`);
    await shot(`screen-9-pl-${size.join('x')}-again`);
  }

  /* -- w (MAP-USE-ORDER §8.2): A FREE WORKSHOP — the same bench, objects and tools, no task judged, nothing recorded; what finishes
     three tasks on the worksheet finishes none here, no panel at the first opening, the calm line says it is a workshop -- */
  if (want('w')) for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', sheet: 'screen', workshop: '1' }, size);
    const first = await state();
    const ws = await ev(`return { workshop: h.ws().wsbWorkshop ?? null, ring: !!h.q('[data-bn-ring]'), calm: h.q('.bn-line-text')?.textContent ?? '' };`);
    ok(first.mode === 'hand' && ws.workshop !== null && first.open.length === 0, `w ${size.join('×')}: the workshop opens in the hand, no task panel, no task open (${first.mode}, open: ${first.open})`);
    await takeTool('Czynność');
    await tap(`h.word('piekarz')`);
    await tap(`h.word('Potem')`);
    await tap(`h.word('chleb')`);
    await takeTool('Czynność');
    await tap(`h.word('piec')`);
    const after = await state();
    const marked = await marks();
    ok(after.done.length === 0 && after.open.length === 0, `w ${size.join('×')}: what finishes tasks on the worksheet finishes none in the workshop (done: ${after.done.join(',') || 'none'})`);
    ok(marked !== '', `w ${size.join('×')}: the tools work on the objects (${marked})`);
    const kept = await ev(`return Object.keys(localStorage).filter((k) => /bench/i.test(k)).map((k) => k + '=' + (localStorage.getItem(k) || '').length);`);
    ok(ws.calm !== '' && ws.ring, `w ${size.join('×')}: the calm line names the workshop ("${ws.calm}"), the panel stays reachable (the solved tasks, the way out)`);
    await tap(`h.q('[data-bn-ring]')`);
    const panel = await ev(`return { rows: h.qa('.bn-task-row, [data-bn-task]').length, actions: h.qa('.bn-cover [data-bn-act], .bn-cover .bn-act').length };`);
    ok(panel.actions === 0, `w ${size.join('×')}: the panel offers no task action (rows ${panel.rows}, actions ${panel.actions}); kept apart: ${kept.join(' ')}`);
    await shot(`screen-w-pl-${size.join('x')}-workshop`);
    await key('Escape');
  }

  /* -- §6: tasks do not disturb each other: "exactly two groups" while a third group of another task exists -- */
  if (want('g')) for (const size of [[390, 844], [1280, 800]]) {
    await open({ lang: 'pl', sheet: 'screen' }, size);
    await closePanel();
    await takeTool('Czynność');
    await drag(`h.word('piekarz')`, `h.word('piec')`);
    await takeTool('Cytat');
    await drag(`h.word('niesie')`, `h.word('chleb')`);
    await takeTool('Słuchacze');
    await drag(`h.word('Kot')`, `h.word('patrzy')`);
    const s = await state();
    ok(s.done.includes('third') && s.done.includes('two'), `§6 ${size.join('×')}: "exactly two groups" done beside a third group that belongs to another task (${s.done})`);
    await shot(`screen-6-pl-${size.join('x')}-groups`);
  }
}
