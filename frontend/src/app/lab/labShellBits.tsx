/** Zwei Kleinigkeiten, die das 2D-Labor und das Partikel-Labor gleich brauchen. */

/** Die Szene in der Stufe dieses Geräts (sonst unverändert — geprüft wird im Arbeiter). */
export function withQuality(raw: unknown, q: string): unknown {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? { ...(raw as Record<string, unknown>), quality: q } : { quality: q };
}

export function Swatch({ color }: { color: string }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill={color} stroke="currentColor" strokeOpacity="0.35" /></svg>;
}
