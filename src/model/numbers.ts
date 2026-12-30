/** `value`, brought back to the nearer limit if it is outside them. */
export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function clamp01(value: number): number {
  return clamp(value, 0, 1);
}

/** 0 before `from`, 1 after `to`, and an S-curve between, so nothing jerks. */
export function smoothstep(from: number, to: number, value: number): number {
  // Two dates in a plant's year can fall on the same day, or cross once the
  // site has shifted them. That is a switch rather than a division by nothing.
  if (to <= from) return value >= to ? 1 : 0;
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
}
