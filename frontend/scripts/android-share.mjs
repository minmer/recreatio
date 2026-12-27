/**
 * DIE NEUE FASSUNG FÜR DIE TELEFONE BEREITLEGEN — `npm run android:share`.
 *
 * <code>
 *   npm run android:share                 die APKs des letzten Baus (android-out/latest.json)
 *   … -- --dry-run                        nur sagen, was geschähe (nichts gelesen, nichts geschickt)
 *   … -- --force                          auch dieselbe oder eine ältere Fassung, auch eine andere Unterschrift
 * </code>
 *
 * Wer REcreatio als APK hat, bekommt danach eine Meldung und erneuert mit einem Tippen
 * (android/app/src/update, Updates.java). Die Dateien liegen in EINER Veröffentlichung auf
 * GitHub, Marke `app`, immer unter derselben Adresse:
 *
 * <code>
 *   https://github.com/<besitzer>/<repo>/releases/download/app/latest.json
 *                                                            /recreatio-direct-<zahl>.apk
 *                                                            /recreatio-sms-<zahl>.apk
 * </code>
 *
 * <b>ÖFFENTLICH:</b> was hier liegt, kann jeder laden — auch die Ausgabe „sms". Geheim ist
 * darin nichts; der Schlüssel der Unterschrift bleibt auf diesem Rechner.
 *
 * <b>Die Reihenfolge zählt.</b> Erst die APKs, `latest.json` zuletzt: ein Telefon liest nie
 * von einer Datei, die noch nicht da ist. Die vorige Fassung bleibt liegen, falls gerade
 * jemand sie lädt; ältere gehen.
 *
 * <b>Anmelden:</b> $GITHUB_TOKEN (oder $GH_TOKEN) mit „Contents: write" — sonst die
 * Anmeldung, mit der auch `git push` auf diesem Rechner geht (`git credential fill`).
 */

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const TAG = 'app';
const MANIFEST = 'latest.json';
const EDITIONS = ['direct', 'sms'];

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.env.RECREATIO_ANDROID_OUT ?? join(root, 'android-out');
const REPO = process.env.RECREATIO_APP_REPO ?? 'minmer/recreatio';
const API = (process.env.GITHUB_API_ROOT ?? 'https://api.github.com').replace(/\/+$/, '');
const dryRun = process.argv.includes('--dry-run');
const force = process.argv.includes('--force');

const stop = (text) => { console.error(text); process.exit(1); };

/* -- Was bereitgelegt wird --------------------------------------------------- */

const builtFile = join(out, 'latest.json');
if (!existsSync(builtFile)) stop('Kein android-out/latest.json — zuerst bauen: npm run android:release');
const built = JSON.parse(readFileSync(builtFile, 'utf8'));
if (built.updates === undefined) stop('Der letzte Bau erneuert sich noch nicht selbst — neu bauen: npm run android:release');

const files = EDITIONS.map((edition) => {
  const path = join(out, built.updates[edition]);
  if (!existsSync(path)) stop(`Es fehlt ${path}`);
  const bytes = readFileSync(path);
  return { edition, bytes, name: `recreatio-${edition}-${built.versionCode}.apk`, sha256: createHash('sha256').update(bytes).digest('hex') };
});
const manifest = {
  format: 1,
  versionCode: built.versionCode,
  versionName: built.versionName,
  certificate: built.certificate,
  builtAt: built.builtAt,
  editions: Object.fromEntries(files.map((f) => [f.edition, { file: f.name, size: f.bytes.length, sha256: f.sha256 }]))
};

console.log(`Ort       github.com/${REPO}, Veröffentlichung „${TAG}" (öffentlich)\nFassung   ${built.versionName} (${built.versionCode})`);
for (const f of files) console.log(`APK       ${f.name} — ${(f.bytes.length / 1e6).toFixed(1)} MB`);
if (dryRun) { console.log('\n--dry-run: nichts hochgeladen.'); process.exit(0); }

/* -- GitHub -------------------------------------------------------------------- */

function token() {
  const given = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  if (given) return given;
  const said = spawnSync('git', ['credential', 'fill'], { input: 'protocol=https\nhost=github.com\n\n', encoding: 'utf8', cwd: root, timeout: 120_000 });
  const password = /^password=(.+)$/m.exec(said.stdout ?? '')?.[1]?.trim();
  if (!password) stop('Keine Anmeldung bei GitHub: GITHUB_TOKEN setzen, oder einmal `git push` machen, damit git sie kennt.');
  return password;
}
const bearer = token();

async function github(method, url, { json, bytes, missing = false } = {}) {
  const res = await fetch(url.startsWith('http') ? url : `${API}/repos/${REPO}${url}`, {
    method,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${bearer}`,
      'User-Agent': 'recreatio-android-share',
      'X-GitHub-Api-Version': '2022-11-28',
      ...(json === undefined ? {} : { 'Content-Type': 'application/json' }),
      ...(bytes === undefined ? {} : { 'Content-Type': 'application/octet-stream' })
    },
    body: json === undefined ? bytes : JSON.stringify(json)
  });
  if (missing && res.status === 404) return null;
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${url} → ${res.status}: ${text.slice(0, 300)}`);
  return text === '' ? null : JSON.parse(text);
}

async function share() {
  const release = await github('GET', `/releases/tags/${TAG}`, { missing: true })
    ?? await github('POST', '/releases', {
      json: { tag_name: TAG, name: 'REcreatio for Android', body: 'The newest app files. The installed app updates itself from here.', make_latest: 'false' }
    });
  const assets = await github('GET', `/releases/${release.id}/assets?per_page=100`);
  const uploadTo = release.upload_url.replace(/\{.*$/, '');
  const remove = (asset) => github('DELETE', `/releases/assets/${asset.id}`, { missing: true });

  /* Was liegt schon da? Ein Telefon spielt nur eine höhere Zahl ein, und nur mit derselben Unterschrift. */
  let before = null;
  const old = assets.find((a) => a.name === MANIFEST);
  if (old !== undefined) {
    const res = await fetch(old.browser_download_url, { cache: 'no-store' });
    if (res.ok) before = await res.json().catch(() => null);
  }
  if (before !== null && !force) {
    if (before.versionCode >= built.versionCode) throw new Error(`Dort liegt schon ${before.versionName} (${before.versionCode}) — nicht älter als diese. Neu bauen, oder --force.`);
    if (before.certificate !== built.certificate) throw new Error('Diese APKs tragen eine andere Unterschrift als die bereitgelegten: kein Telefon nähme sie an. (--force legt sie trotzdem hin.)');
  }

  for (const f of files) {
    for (const same of assets.filter((a) => a.name === f.name)) await remove(same);
    const put = await github('POST', `${uploadTo}?name=${f.name}`, { bytes: f.bytes });
    if (put.size !== f.bytes.length) throw new Error(`${f.name}: ${put.size} statt ${f.bytes.length} Bytes angekommen`);
    console.log(`Oben      ${f.name}`);
  }

  /* Erst unter anderem Namen hinauf, dann tauschen: ohne `latest.json` ist der Ort nur einen Augenblick. */
  const fresh = `latest-${built.versionCode}.json`;
  for (const left of assets.filter((a) => /^latest-\d+\.json$/.test(a.name))) await remove(left);
  const next = await github('POST', `${uploadTo}?name=${fresh}`, { bytes: Buffer.from(JSON.stringify(manifest, null, 2) + '\n') });
  if (old !== undefined) await remove(old);
  await github('PATCH', `/releases/assets/${next.id}`, { json: { name: MANIFEST } });

  const keep = new Set([built.versionCode, before?.versionCode]);
  for (const asset of assets) {
    const code = /^recreatio-(?:direct|sms)-(\d+)\.apk$/.exec(asset.name)?.[1];
    if (code !== undefined && !keep.has(Number(code))) await remove(asset);
  }
  console.log(`\nBereit. Die Telefone melden die neue Fassung beim nächsten Nachsehen (spätestens in etwa 12 Stunden).`);
}

await share().catch((e) => { console.error(`\nNicht bereitgelegt: ${e.message}`); process.exitCode = 1; });
