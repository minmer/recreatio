/**
 * 2026-12-21 — DIE EINSTELLUNGEN EINER SITZUNG, DIE EIN WEG IM BAUSTEIN „WYBÓR NAUKI" IST (`choose/chooseModel.ts`, `settings`): dieselben
 * Schlüssel wie der Baustein `cogita-play`, nur ohne seinen Titel und seine Baza (die nennt der Weg und der Baustein). Innen die flache
 * Tafel (Zeichenketten), im JSON lesbar: Listen als Listen, Zahlen als Zahlen, die Regeln als Objekt.
 */

export type SessionSettings = Readonly<Record<string, string>>;

const LISTS: ReadonlySet<string> = new Set(['towers', 'questions', 'change']);
const NUMBERS: ReadonlySet<string> = new Set(['count', 'minutes', 'seconds', 'penalty']);

const flat = (v: unknown): string =>
  typeof v === 'string' ? v.trim() : typeof v === 'number' || typeof v === 'boolean' ? String(v)
    : Array.isArray(v) ? v.map(flat).filter((x) => x !== '').join(',') : typeof v === 'object' && v !== null ? JSON.stringify(v) : '';

/** Aus dem JSON eines Weges — Leeres fällt weg; der Titel und die Baza gehören dem Weg und dem Baustein. */
export function readSettings(raw: unknown): SessionSettings {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    const said = flat(v);
    if (said !== '' && k !== 'title' && k !== 'library') out[k] = said;
  }
  return out;
}

export function settingsJson(s: SessionSettings): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(s)) {
    if (v.trim() === '') continue;
    if (LISTS.has(k)) out[k] = v.split(',').map((x) => x.trim()).filter((x) => x !== '');
    else if (NUMBERS.has(k) && Number.isFinite(Number(v))) out[k] = Number(v);
    else if (k === 'rules') { try { out[k] = JSON.parse(v) as unknown; } catch { out[k] = v; } }
    else out[k] = v;
  }
  return out;
}
