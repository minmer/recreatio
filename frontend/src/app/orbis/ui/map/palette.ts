/**
 * ORBIS MAP — ITS OWN LIGHT (pure). The time of day of the earlier worlds (`wmDaylight`) stays as the mood: the colour of the
 * sky, how blue or warm land and sea are. But the land never turns dark with the hour: towers have dark bodies on it and must
 * stand out at once. Only the chosen "dark" turns it round: a deep land with bright towers.
 */

import { luminance, mix, type Rgb } from '../../../cogita/worldmap/wmColors';
import { mapPalette, type MapLight, type MapPalette } from '../../../cogita/worldmap/wmDaylight';

/** By day the land is never darker than this, chosen dark never brighter (relative luminance). */
export const LAND_LEAST = 0.42;
export const LAND_MOST = 0.075;

export function orbisPalette(light: MapLight, hour: number): MapPalette {
  const base = mapPalette(light, hour);
  if (light === 'dark') {
    return { ...base, dark: true, land: [54, 84, 68], water: [30, 62, 108], sky: [44, 52, 100], sand: [138, 122, 84] };
  }
  const noon = luminance(mapPalette('light', 12).land);
  const night = luminance(mapPalette('dark', 0).land);
  const d = light === 'light' ? 0 : Math.min(1, Math.max(0, (noon - luminance(base.land)) / (noon - night)));
  const ink: Rgb = [24, 24, 34];
  /* Noon: fresh green under a blue sky. Night: the same land under moonlight, pale blue-violet over a clear blue sea. */
  const land = mix([210, 233, 176], [172, 188, 226], d);
  const water = mix([156, 206, 238], [82, 118, 190], d);
  /* Dawn and evening tint the sky and, a little, what lies under it. */
  const warm = light === 'light' || base.phase === 'night' ? 0 : (1 - d) * (base.phase === 'dawn' || base.phase === 'evening' || base.phase === 'dusk' ? 0.55 : 0.2);
  const sky = mix(mix([198, 228, 252], [62, 84, 156], d), base.sky, warm);
  return {
    ...base, dark: false, ink, surface: [255, 255, 255], goal: [30, 96, 170],
    land: mix(land, base.sky, warm * 0.18), water: mix(water, base.sky, warm * 0.2), sky,
    sand: mix([244, 224, 166], [222, 218, 240], d)
  };
}
