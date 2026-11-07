// Text color choice for labels on user-defined background colors (marker colors).

/** Relative brightness above which dark text reads better than white */
const LIGHT_THRESHOLD = 0.6;

/**
 * Perceived brightness (0–1) of a hex color (#rgb or #rrggbb), or null if the
 * value cannot be parsed.
 */
export function perceivedBrightness(hex: string): number | null {
  const match = hex.trim().match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!match) return null;
  const digits = match[1].length === 3
    ? match[1].split('').map((d) => d + d).join('')
    : match[1];
  const value = parseInt(digits, 16);
  const r = (value >> 16) & 255;
  const g = (value >> 8) & 255;
  const b = value & 255;
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
}

/** True for light colors (e.g. yellow) that need dark text; false if unparsable */
export function isLightColor(hex: string): boolean {
  const brightness = perceivedBrightness(hex);
  return brightness !== null && brightness > LIGHT_THRESHOLD;
}