/* i18n-ignore-file */
/**
 * 2026-12-04 — DAS BEISPIEL ZU „MITGEWUSST" (`implied.ts`) in der Beschreibung des Formats (`json.ts` `impliedSection`, MCP
 * `get_import_format` "knowledge-base"): ein ganzer, importierbarer Kurs — Daten, keine Oberfläche (geprüft in `app-implied-check`).
 */

/* Wie `COURSE_FORMAT` in `json.ts` (das von hier liest — darum nicht von dort geholt). */
const COURSE_FORMAT = 'recreatio.cogita.course';

/** 2026-12-04 — das Beispiel der Beschreibung: ein ganzer Kurs (Rodzaj mit "Najpierw trzeba znać", drei Themen, drei Fragen, Ustawienia). */
export const IMPLIED_EXAMPLE: Readonly<Record<string, unknown>> = {
  format: COURSE_FORMAT,
  kinds: [{ ref: '@fizyka/k/temat', name: 'Temat', label: '{name}', fields: [{ key: 'name', label: 'Nazwa', type: 'line' }, { key: 'wymaga', label: 'Najpierw trzeba znać', type: 'ref', multi: true, prerequisite: 'up' }] }],
  entities: [
    { ref: '@fizyka/kinematyka', kind: '@fizyka/k/temat', data: { name: 'Kinematyka' } },
    { ref: '@fizyka/sily', kind: '@fizyka/k/temat', data: { name: 'Siły', wymaga: ['@fizyka/kinematyka'] } },
    { ref: '@fizyka/newton2', kind: '@fizyka/k/temat', data: { name: 'Druga zasada dynamiki', wymaga: ['@fizyka/sily'] } },
    { ref: '@fizyka/q/v', kind: 'question', data: { form: 'one', prompt: 'Ciało przebywa 100 m w 20 s. Jaka jest jego średnia prędkość?', options: ['5 m/s', '20 m/s', '2000 m/s'], correct: [0], about: ['@fizyka/kinematyka'] } },
    { ref: '@fizyka/q/f-ma', kind: 'question', data: { form: 'one', prompt: 'Na wózek o masie 2 kg działa wypadkowa siła 6 N. Jakie ma przyspieszenie?', options: ['3 m/s²', '12 m/s²', '0,33 m/s²'], correct: [0], about: ['@fizyka/newton2'], needs: ['@fizyka/kinematyka'], alwaysAsk: true } },
    { ref: '@fizyka/q/jednostka', kind: 'question', data: { form: 'one', prompt: 'Jaka jest jednostka siły w układzie SI?', options: ['niuton', 'dżul', 'wat'], correct: [0], about: ['@fizyka/newton2'], evidence: false } }
  ],
  settings: [{
    implied: { on: true, weight: 0.5, decay: 0.5, threshold: 0.85, spotCheck: 0.1, placement: true },
    dependencies: [{ parent: '@fizyka/sily', child: '@fizyka/newton2', kind: 'prerequisite', weight: 0.8 }]
  }]
};
