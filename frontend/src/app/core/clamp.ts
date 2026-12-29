/** `value`, but not below `min` and not above `max`. The one definition for the whole app. */
export const clamp = (value: number, min: number, max: number): number => (value < min ? min : value > max ? max : value);
