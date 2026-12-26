/**
 * 2026-12-04 — WAS IN EINER SMS ANKLICKBAR WIRD (phone/textLinks.ts): Verweise, E-Mail-Adressen,
 * Rufnummern in den Schreibweisen, die Menschen benutzen — und was trotz Ziffern KEINE Nummer ist
 * (Datum, Betrag, Kontonummer, PESEL, Code).
 */

import { build } from 'esbuild';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-sms-links-'));
await build({
  entryPoints: [join(process.cwd(), 'src/app/phone/textLinks.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: join(workspace, 'links.mjs'),
  logLevel: 'error'
});
const { findLinks } = await import(pathToFileURL(join(workspace, 'links.mjs')).href);

/** [kind, text, target] je gefundene Stelle. */
const found = (text) => findLinks(text).map((l) => [l.kind, l.text, l.target]);
const phone = (text) => findLinks(text).filter((l) => l.kind === 'phone').map((l) => l.target);

/* Rufnummern, wie sie geschrieben werden. */
const numbers = [
  ['Zadzwoń: 600 100 200', '600100200'],
  ['tel. 600-100-200.', '600100200'],
  ['nr 600100200, dzięki', '600100200'],
  ['+48 600 100 200', '+48600100200'],
  ['+48600100200', '+48600100200'],
  ['0048 600 100 200', '+48600100200'],
  ['48 600 100 200', '+48600100200'],
  ['(22) 123 45 67', '221234567'],
  ['22 123 45 67', '221234567'],
  ['+48 (22) 123-45-67', '+48221234567'],
  ['600.100.200', '600100200'],
  ['Büro +49 30 1234567', '+49301234567'],
  ['Handy 0171 1234567', '01711234567'],
  ['(tel. 600 100 200)', '600100200'],
  ['1. 600 100 200', '600100200'],
  ['1) 600 100 200', '600100200'],
  ['Numer:600100200', '600100200'],
  ['600 100 200 zł', '600100200']
];
for (const [text, want] of numbers) assert.deepEqual(phone(text), [want], text);
assert.deepEqual(phone('Mama 600 100 200, tata +48 501 222 333'), ['600100200', '+48501222333'], 'two numbers');
console.log(`ok   ${numbers.length + 1} ways of writing a number are found`);

/* Ziffern, die keine Nummer sind. */
const not = [
  'Spotkanie 12.10.2025 o 18:00',
  'Kwota 1 234,56 zł',
  'Kod: 8080',
  'Kod weryfikacyjny 123456',
  'Konto PL61 1090 1014 0000 0712 1981 2874',
  'Konto 61 1090 1014 0000 0712 1981 2874',
  'PESEL 90010112345',
  'Godziny 9-17',
  'Numer 600 100 200 300 400',
  '2026-12-04',
  'zamówienie #600100200',
  'id=600100200'
];
for (const text of not) assert.deepEqual(phone(text), [], text);
console.log(`ok   ${not.length} digit strings that are not numbers stay text`);

/* Verweise und E-Mail. */
assert.deepEqual(found('Zobacz https://recreatio.pl/#/plik/abc.'), [['url', 'https://recreatio.pl/#/plik/abc', 'https://recreatio.pl/#/plik/abc']]);
assert.deepEqual(found('(https://example.com/a?b=1)'), [['url', 'https://example.com/a?b=1', 'https://example.com/a?b=1']]);
assert.deepEqual(found('Wejdź na www.allegro.pl!'), [['web', 'www.allegro.pl', 'https://www.allegro.pl']]);
assert.deepEqual(found('Sprawdź allegro.pl/oferta/123, proszę'), [['web', 'allegro.pl/oferta/123', 'https://allegro.pl/oferta/123']]);
assert.deepEqual(found('Pisz: jan.kowalski@poczta.onet.pl.'), [['email', 'jan.kowalski@poczta.onet.pl', 'jan.kowalski@poczta.onet.pl']]);
assert.deepEqual(found('Łódź: zażółć@gęślą.pl'), [['email', 'zażółć@gęślą.pl', 'zażółć@gęślą.pl']]);
assert.deepEqual(found('np. to tak, godz. 18, tel. domowy'), [], 'abbreviations are no domains');
assert.deepEqual(found('plik raport.pdf i zdjęcie.jpg'), [], 'file names are no domains');
console.log('ok   links, bare domains and e-mail addresses');

/* 2026-12-26 — Anschriften: mit Strasse und Hausnummer, der Ort nur, wenn er sicher dazugehört. */
const places = [
  ['Spotkanie: ul. Długa 5/7, 31-147 Kraków, godz. 18', 'ul. Długa 5/7, 31-147 Kraków'],
  ['ul. 3 Maja 12a', 'ul. 3 Maja 12a'],
  ['Mieszkam na ul. Jana Pawła II 14 m. 3.', 'ul. Jana Pawła II 14 m. 3'],
  ['al. Pokoju 12, Kraków', 'al. Pokoju 12, Kraków'],
  ['ul. Długa 5, Kasia przyjdzie później', 'ul. Długa 5'],
  ['ul. Długa 5 o 18:00', 'ul. Długa 5'],
  ['Komm in die Musterstraße 5, 12345 Berlin', 'Musterstraße 5, 12345 Berlin'],
  ['Bahnhofstr. 12b', 'Bahnhofstr. 12b'],
  ['ul. Długa 5, 31-147 Kraków tel. 600 100 200', 'ul. Długa 5, 31-147 Kraków']
];
for (const [text, want] of places) assert.deepEqual(found(text).filter((x) => x[0] === 'address').map((x) => x[1]), [want], text);
assert.deepEqual(phone('ul. Długa 5, 31-147 Kraków tel. 600 100 200'), ['600100200'], 'a number after an address');
for (const text of ['al. jutro 5 osób', 'Kraków, godz. 18', 'na ul. Długiej', 'Umweg 18:00', 'ul. Długa 18:30']) assert.deepEqual(found(text), [], text);
console.log(`ok   ${places.length + 1} postal addresses, and what only looks like one`);

/* Überschneidungen: die Nummer im Verweis, die Domain in der Adresse. */
assert.deepEqual(found('https://x.pl/t/600100200'), [['url', 'https://x.pl/t/600100200', 'https://x.pl/t/600100200']]);
assert.deepEqual(found('biuro@firma.pl lub 600 100 200 lub www.firma.pl'),
  [['email', 'biuro@firma.pl', 'biuro@firma.pl'], ['phone', '600 100 200', '600100200'], ['web', 'www.firma.pl', 'https://www.firma.pl']]);
assert.deepEqual(found('600 100 200\n700 200 300').map((f) => f[2]), ['600100200', '700200300'], 'a line break ends a number');
console.log('ok   overlaps: a number inside a link stays the link; positions in order');

await rm(workspace, { recursive: true, force: true });
console.log('all passed');
