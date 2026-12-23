/**
 * 2026-12-23 — P0.5 (B3, B14) — WOHIN DIE ANTWORTEN GEHEN UND WIE EIN GAST HEISST, rein gerechnet (`cogita/classes/classModel.ts`):
 *   1. `chooseClass` — von mehreren Klassen einer Baza: die Seite, auf der man ist; sonst eine in einer Schule; sonst die, der man
 *      zuerst beitrat; erst danach Name und Kennung (früher: einfach die erste nach dem Alphabet);
 *   2. `joinedSince` — seit wann man eine Rolle erreicht: der früheste Weg, ein Weg zählt ab seiner jüngsten Kante;
 *   3. `bareGuestName` — der Name eines Gastes ohne den alten Zusatz „(Klasse)" / „(Klasse · Schule)"; neue Namen bleiben, wie sie sind.
 *
 *   node scripts/app-class-choice-check.mjs
 */
import { build } from 'esbuild';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const workspace = await mkdtemp(join(tmpdir(), 'app-class-choice-'));
await build({
  entryPoints: { model: 'src/app/cogita/classes/classModel.ts' }, bundle: true, format: 'esm', platform: 'node', outdir: workspace, logLevel: 'error'
});
const M = await import(pathToFileURL(join(workspace, 'model.js')).href);

let failed = 0;
let passed = 0;
const check = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) { passed += 1; console.log(`ok   ${name}`); }
  else { failed += 1; console.error(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};

const A = '11111111-1111-4111-8111-111111111111';
const B = '22222222-2222-4222-8222-222222222222';
const C = '33333333-3333-4333-8333-333333333333';
const D = '44444444-4444-4444-8444-444444444444';
const cls = (areaId, name, more = {}) => ({ areaId, name, here: false, underSchool: false, joinedAt: null, ...more });
const at = (iso) => Date.parse(iso);

/* -- 1. Welche Klasse ------------------------------------------------------------------------------------------------- */
{
  check('keine Klasse: null', M.chooseClass([]), null);
  check('eine Klasse: sie', M.chooseClass([cls(A, 'Z')]), A);

  /* Früher gewann „1a" (alphabetisch zuerst), auch wenn man auf der Seite von „3b" war. */
  const a = cls(A, '1a', { underSchool: true, joinedAt: at('2026-01-01T00:00:00Z') });
  const b = cls(B, '3b', { here: true, joinedAt: at('2026-09-01T00:00:00Z') });
  check('die Seite, auf der man ist, vor allem anderen', M.chooseClass([a, b]), B);
  check('… gleich in welcher Reihenfolge', M.chooseClass([b, a]), B);

  const school = cls(A, 'Zz', { underSchool: true, joinedAt: at('2026-09-01T00:00:00Z') });
  const early = cls(B, 'Aa', { joinedAt: at('2025-01-01T00:00:00Z') });
  check('sonst die in einer Schule vor der früher beigetretenen', M.chooseClass([early, school]), A);

  const first = cls(C, 'Zz', { joinedAt: at('2025-02-01T00:00:00Z') });
  const later = cls(D, 'Aa', { joinedAt: at('2026-02-01T00:00:00Z') });
  check('sonst die, der man zuerst beitrat — nicht die erste nach dem Alphabet', M.chooseClass([later, first]), C);

  const unknown = cls(A, 'Aa');
  check('eine unbekannte Beitrittszeit zählt nach den bekannten', M.chooseClass([unknown, first]), C);
  check('zwei Schulen: wieder die frühere', M.chooseClass([
    cls(A, 'Aa', { underSchool: true, joinedAt: at('2026-05-01T00:00:00Z') }),
    cls(B, 'Bb', { underSchool: true, joinedAt: at('2026-03-01T00:00:00Z') })
  ]), B);
  check('alles gleich: der Name entscheidet', M.chooseClass([cls(B, 'Bb'), cls(A, 'Aa')]), A);
  check('auch der Name gleich: die Kennung (fest, nicht die Reihenfolge der Liste)',
    [M.chooseClass([cls(B, 'X'), cls(A, 'X')]), M.chooseClass([cls(A, 'X'), cls(B, 'X')])], [A, A]);
}

/* -- 2. Seit wann man in einer Klasse ist ------------------------------------------------------------------------------- */
{
  const edge = (fromRoleId, toRoleId, createdAt) => ({ fromRoleId, toRoleId, createdAt });
  const me = 'me';
  const edges = [
    edge('me', 'link1', '2026-09-01T08:00:00Z'),      // Code eingelöst im September …
    edge('link1', 'students', '2026-01-01T08:00:00Z'), // … der Code hielt die Uczniowie schon seit Januar
    edge('me', 'other', '2026-03-01T08:00:00Z'),      // ein zweiter Weg seit März …
    edge('other', 'students', '2026-04-01T08:00:00Z') // … erst ab April vollständig
  ];
  check('ein Weg zählt ab seiner jüngsten Kante; der früheste Weg gewinnt', M.joinedSince(edges, [me], 'students'), at('2026-04-01T08:00:00Z'));
  check('nur ein Weg: die Zeit des Einlösens', M.joinedSince(edges.slice(0, 2), [me], 'students'), at('2026-09-01T08:00:00Z'));
  check('kein Weg: null', M.joinedSince(edges, [me], 'nowhere'), null);
  check('die eigene Rolle selbst: null (keine Beitrittszeit)', M.joinedSince(edges, [me], me), null);
  check('Kennungen gross oder klein geschrieben: gleich', M.joinedSince([edge('ME', 'Students', '2026-02-02T00:00:00Z')], ['me'], 'STUDENTS'), at('2026-02-02T00:00:00Z'));
  check('eine Kante ohne lesbare Zeit zählt nicht', M.joinedSince([edge('me', 'students', 'nie')], [me], 'students'), null);
  check('ein Kreis hält die Rechnung nicht auf', M.joinedSince([
    edge('me', 'x', '2026-01-01T00:00:00Z'), edge('x', 'y', '2026-01-02T00:00:00Z'), edge('y', 'x', '2026-01-03T00:00:00Z'), edge('y', 'students', '2026-01-04T00:00:00Z')
  ], [me], 'students'), at('2026-01-04T00:00:00Z'));
}

/* -- 3. Der Name eines Gastes ------------------------------------------------------------------------------------------ */
{
  check('alter Name „Name (Klasse)": nur der Name', M.bareGuestName('Jan Kowalski (3b)'), 'Jan Kowalski');
  check('alter Name „Name (Klasse · Schule)": nur der Name', M.bareGuestName('Ola Nowak (3b · SP 1)'), 'Ola Nowak');
  check('neuer Name bleibt, wie er ist', M.bareGuestName('Jan Kowalski'), 'Jan Kowalski');
  check('Leerzeichen am Rand fallen weg', M.bareGuestName('  Jan  '), 'Jan');
  check('nur ein Zusatz am Ende fällt weg', M.bareGuestName('Jan (Janek) (2c)'), 'Jan (Janek)');
  check('Klammer ohne Leerzeichen davor: kein alter Zusatz', M.bareGuestName('Jan(3b)'), 'Jan(3b)');
  check('nur eine Klammer: bleibt (sonst bliebe kein Name)', M.bareGuestName('(3b)'), '(3b)');
  check('leerer Name: leer', M.bareGuestName(''), '');
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
