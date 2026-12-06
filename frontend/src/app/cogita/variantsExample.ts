/* i18n-ignore-file */
/**
 * 2026-12-06 — DAS BEISPIEL ZU DEN GRUPPEN VON FASSUNGEN (`variants.ts`) in der Beschreibung des Formats (`json.ts` `variantsSection`, MCP
 * `get_import_format` "knowledge-base"): ein Turm mit einem Pfad aus drei Schritten; je Schritt eine Hauptfrage, eine zweite Frage nach einem
 * Fehler und eine Reserve, je Schritt eine Gruppe. Daten, keine Oberfläche (geprüft in `app-variants-check`).
 */

const COURSE_FORMAT = 'recreatio.cogita.course';

const q = (ref: string, group: string, prompt: string, options: readonly string[]) =>
  ({ ref: `@fizyka/q/${ref}`, kind: 'question', data: { form: 'one', prompt, options, correct: [0], about: ['@fizyka/newton2'], group } });

/** Ein Schritt des Pfades: die Hauptfrage; falsch → die zweite Frage derselben Gruppe (eine Hilfe), dann weiter. */
const step = (id: string, y: number, main: string, second: string) => ({ id, type: 'question', x: 0, y, config: { of: `@fizyka/q/${main}`, onWrong: { check: `@fizyka/q/${second}`, then: 'continue' } } });

export const VARIANTS_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: COURSE_FORMAT,
  kinds: [{ ref: '@fizyka/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }] }],
  entities: [
    { ref: '@fizyka/newton2', kind: '@fizyka/k/temat', data: { name: 'Druga zasada dynamiki' } },
    /* Krok 1 — przyspieszenie z siły i masy: główne, drugie po błędzie, zapas. */
    q('a-1', 'newton2/a', 'Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?', ['3 m/s²', '12 m/s²', '0,33 m/s²']),
    q('a-2', 'newton2/a', 'Siła wypadkowa 10 N działa na skrzynię o masie 5 kg. Jakie jest przyspieszenie skrzyni?', ['2 m/s²', '50 m/s²', '0,5 m/s²']),
    q('a-3', 'newton2/a', 'Rowerzysta z rowerem ma masę 80 kg; wypadkowa siła wynosi 40 N. Ile wynosi przyspieszenie?', ['0,5 m/s²', '2 m/s²', '3200 m/s²']),
    /* Krok 2 — siła z masy i przyspieszenia. */
    q('f-1', 'newton2/f', 'Jaka wypadkowa siła nadaje ciału o masie 3 kg przyspieszenie 4 m/s²?', ['12 N', '0,75 N', '7 N']),
    q('f-2', 'newton2/f', 'Samochód o masie 1000 kg przyspiesza o 2 m/s². Jaka jest wypadkowa siła?', ['2000 N', '500 N', '1002 N']),
    q('f-3', 'newton2/f', 'Piłka o masie 0,5 kg uzyskuje przyspieszenie 20 m/s². Jaka siła na nią działa?', ['10 N', '40 N', '20,5 N']),
    /* Krok 3 — co się dzieje, gdy siła rośnie przy tej samej masie. */
    q('p-1', 'newton2/p', 'Siłę działającą na ten sam wózek podwojono. Co dzieje się z przyspieszeniem?', ['rośnie dwa razy', 'maleje dwa razy', 'nie zmienia się']),
    q('p-2', 'newton2/p', 'Pchasz te same sanki trzy razy mocniej. Jak zmienia się ich przyspieszenie?', ['rośnie trzy razy', 'maleje trzy razy', 'nie zmienia się']),
    q('p-3', 'newton2/p', 'Silnik łodzi daje połowę dotychczasowej siły wypadkowej. Co dzieje się z przyspieszeniem łodzi?', ['maleje dwa razy', 'rośnie dwa razy', 'nie zmienia się'])
  ],
  flows: [{
    ref: '@fizyka/sciezka-newton2', name: 'Druga zasada dynamiki', unit: '@fizyka/newton2', start: 'krok1',
    graph: {
      nodes: [step('krok1', 0, 'a-1', 'a-2'), step('krok2', 120, 'f-1', 'f-2'), step('krok3', 240, 'p-1', 'p-2'), { id: 'koniec', type: 'end', x: 0, y: 360, config: {} }],
      edges: [
        { from: 'krok1', out: 'right', to: 'krok2' }, { from: 'krok1', out: 'wrong', to: 'krok2' },
        { from: 'krok2', out: 'right', to: 'krok3' }, { from: 'krok2', out: 'wrong', to: 'krok3' },
        { from: 'krok3', out: 'right', to: 'koniec' }, { from: 'krok3', out: 'wrong', to: 'koniec' }
      ]
    }
  }]
};
