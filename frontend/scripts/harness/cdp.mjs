/**
 * 2026-12-18 (r8) — a small DevTools-protocol driver for the browser checks: headless Edge (or Chrome), real pointer/touch events,
 * a page of our own (file://), screenshots. Synthetic pages only. `launch({ page, width, height })` → api; `api.close()` ends it.
 * No browser found → `findBrowser()` returns null (the check decides: FAIL, or SKIP with NO_BROWSER=1).
 */
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';

export function findBrowser() {
  const list = [
    process.env.BROWSER_EXE,
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    '/usr/bin/microsoft-edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  ];
  return list.find((p) => p && existsSync(p)) ?? null;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 2026-12-26 — the browser with all its parts (on Windows the parts outlive a killed parent and keep the machine busy). */
function endBrowser(proc) {
  if (process.platform === 'win32' && proc.pid !== undefined) { spawnSync('taskkill', ['/PID', String(proc.pid), '/T', '/F'], { stdio: 'ignore', windowsHide: true }); return; }
  proc.kill();
}
let swept = false;
/** Once per check: ends browsers of OUR checks (their profile folder is `wm-overlay-…`) whose check is gone (cut off by a time limit). */
function sweep() {
  if (swept || process.platform !== 'win32') return;
  swept = true;
  const find = "$a = Get-CimInstance Win32_Process; $live = @{}; $a | ForEach-Object { $live[[int]$_.ProcessId] = 1 }; $a | Where-Object { $_.Name -match '^(msedge|chrome)\\.exe$' -and $_.CommandLine -match '--headless' -and $_.CommandLine -match 'wm-overlay-' -and $_.CommandLine -notmatch '--type=' -and -not $live[[int]$_.ParentProcessId] } | ForEach-Object { taskkill /PID $_.ProcessId /T /F | Out-Null }";
  try { spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', find], { stdio: 'ignore', windowsHide: true, detached: true }).on('error', () => undefined).unref(); } catch { /* without it nothing is lost */ }
}

export async function launch({ page, width = 390, height = 844, touch = false, log = false }) {
  const exe = findBrowser();
  if (exe === null) throw new Error('no browser');
  sweep();
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = mkdtempSync(join(tmpdir(), 'wm-overlay-'));
  const proc = spawn(exe, ['--headless=new', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--allow-file-access-from-files', `--window-size=${width},${height}`, 'about:blank'], { stdio: 'ignore' });
  let ver = null;
  for (let i = 0; i < 80 && ver === null; i += 1) { try { ver = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(); } catch { await sleep(250); } }
  if (ver === null) { endBrowser(proc); throw new Error('browser did not start'); }
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const tab = list.find((x) => x.type === 'page');
  const ws = new WebSocket(tab.webSocketDebuggerUrl);
  await new Promise((r) => ws.addEventListener('open', r, { once: true }));
  let id = 0;
  const waiting = new Map();
  const problems = [];
  ws.addEventListener('message', (ev) => {
    const m = JSON.parse(ev.data);
    if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') problems.push('console: ' + m.params.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 400));
    if (m.method === 'Runtime.exceptionThrown') problems.push('exception: ' + JSON.stringify(m.params.exceptionDetails).slice(0, 400));
    if (log && m.method === 'Runtime.consoleAPICalled') console.log('[console]', m.params.type, m.params.args.map((a) => String(a.value ?? a.description ?? '')).join(' ').slice(0, 300));
    if (m.id !== undefined && waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
  });
  const send = (method, params = {}) => new Promise((resolve) => { id += 1; waiting.set(id, resolve); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable');
  await send('Runtime.enable');
  const api = {
    problems, sleep, send,
    async size(w, h, mobile = false) { await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile }); await send('Emulation.setTouchEmulationEnabled', { enabled: mobile, maxTouchPoints: mobile ? 5 : 1 }); },
    async open(query, wait = 1500) { await send('Page.navigate', { url: `${pathToFileURL(page).href}?${query}` }); await sleep(wait); },
    async eval(expr) { const r = await send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true }); if (r.result?.exceptionDetails) problems.push('eval: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result?.result?.value; },
    async until(expr, ms = 8000) { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await api.eval(expr)) return true; await sleep(100); } return false; },
    async mouse(type, x, y, extra = {}) { await send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1, pointerType: 'mouse', ...extra }); },
    async click(x, y) { await api.mouse('mouseMoved', x, y); await api.mouse('mousePressed', x, y); await api.mouse('mouseReleased', x, y); },
    async drag(x, y0, y1) { await api.mouse('mouseMoved', x, y0); await api.mouse('mousePressed', x, y0); for (let i = 1; i <= 6; i += 1) await api.mouse('mouseMoved', x, y0 + ((y1 - y0) * i) / 6, { buttons: 1, button: 'left' }); await api.mouse('mouseReleased', x, y1); },
    async wheel(x, y, deltaY, modifiers = 0) { await send('Input.dispatchMouseEvent', { type: 'mouseWheel', x, y, deltaX: 0, deltaY, modifiers }); },
    async touch(type, points) { await send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], i) => ({ x, y, id: i })) }); },
    async touchDrag(x, y0, y1) { await api.touch('touchStart', [[x, y0]]); for (let i = 1; i <= 6; i += 1) { await api.touch('touchMove', [[x, y0 + ((y1 - y0) * i) / 6]]); await sleep(16); } await api.touch('touchEnd', []); },
    async key(key) { await send('Input.dispatchKeyEvent', { type: 'keyDown', key, code: key, windowsVirtualKeyCode: key === 'Escape' ? 27 : 0 }); await send('Input.dispatchKeyEvent', { type: 'keyUp', key, code: key, windowsVirtualKeyCode: key === 'Escape' ? 27 : 0 }); },
    async shot(file) { const r = await send('Page.captureScreenshot', { format: 'png' }); writeFileSync(file, Buffer.from(r.result.data, 'base64')); },
    async close() { try { ws.close(); } catch { /* ignore */ } endBrowser(proc); await sleep(300); try { rmSync(profile, { recursive: true, force: true, maxRetries: 12, retryDelay: 250 }); } catch { /* still locked: it stays in the temp folder */ } }
  };
  await api.size(width, height, touch);
  return api;
}
