/**
 * 2026-12-13 (Geschichten, S19) — EINE FRAGE NIE ZWEIMAL GLEICH. Führt ein Ablauf eines Odcinek doch zum selben Frageschritt zurück
 * (ein Kreis des Autors, die Kurzform "retry"), fragt der Spieler eine ANDERE Fassung derselben Gruppe: zuerst eine erzählte Fassung
 * dieses Odcinek, dann eine der Basis — keine, die in diesem Lauf schon gefragt wurde. Gibt es keine, bleibt es die genannte Frage
 * (die Prüfung `story.questionRepeated` meldet den Kreis dem Autor). Rein (ohne React) — `FlowPlayer` benutzt es,
 * `scripts/app-story-episode-check.mjs` prüft es.
 */

/** Was die Wahl von einer Karte braucht. */
export interface VariantCard {
  readonly key: string;
  readonly group?: string;
  readonly scope?: string;
  readonly owner?: string;
}

/**
 * Die Fassung für einen weiteren Besuch desselben Frageschritts — `null`: keine andere (der Schritt fragt seine eigene Frage).
 * `shown`: Kartenschlüssel, die in diesem Lauf schon gefragt wurden; `owner`: der Odcinek; `ok`: weitere Bedingung (etwa nicht nur
 * für den Unterricht).
 */
export function retryVariant<C extends VariantCard>(card: C, pool: readonly C[], shown: ReadonlySet<string>, owner?: string, ok: (c: C) => boolean = () => true): C | null {
  if (card.group === undefined || card.group === '') return null;
  const same = pool.filter((c) => c.group === card.group && c.key !== card.key && !shown.has(c.key) && ok(c));
  const own = same.filter((c) => c.scope === 'narrative' && owner !== undefined && c.owner === owner);
  const base = same.filter((c) => c.scope === undefined && c.owner === undefined);
  return own[0] ?? base[0] ?? null;
}
