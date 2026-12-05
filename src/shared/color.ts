export const PROGRESS_GREEN = '#45e08a';
export const PROGRESS_YELLOW = '#f5c542';
export const PROGRESS_RED = '#ff4d4f';
export const PROGRESS_DEEP_RED = '#c92a2a';

export function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

export function hexToRgb(hex: string): [number, number, number] {
  let value = hex.trim();
  if (value.startsWith('#')) value = value.slice(1);
  if (value.length === 3) {
    value = value.split('').map((ch) => ch + ch).join('');
  }
  const num = Number.parseInt(value, 16);
  if (!Number.isFinite(num) || value.length !== 6) return [255, 255, 255];
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

export function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (n: number) => Math.round(Math.min(255, Math.max(0, n))).toString(16).padStart(2, '0');
  return '#' + toHex(r) + toHex(g) + toHex(b);
}

export function mixColor(from: string, to: string, t: number): string {
  const a = hexToRgb(from);
  const b = hexToRgb(to);
  const k = clamp01(t);
  return rgbToHex(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k);
}

export function withAlpha(hex: string, alpha: number): string {
  const rgb = hexToRgb(hex);
  return 'rgba(' + rgb[0] + ', ' + rgb[1] + ', ' + rgb[2] + ', ' + clamp01(alpha) + ')';
}

export function normalizedThresholds(thresholds: number[]): [number, number, number] {
  const values = thresholds
    .map((value) => (value > 1 ? value / 100 : value))
    .filter((value) => Number.isFinite(value) && value > 0 && value < 1)
    .sort((a, b) => b - a);
  const first = values[0] ?? 0.8;
  const second = values[1] ?? 0.6;
  const third = values[2] ?? 0.2;
  return [first, second, third];
}

export function progressColor(remaining: number, thresholds: number[]): string {
  const [t1, t2, t3] = normalizedThresholds(thresholds);
  const r = clamp01(remaining);
  if (r >= t1) return PROGRESS_GREEN;
  if (r >= t2) return mixColor(PROGRESS_GREEN, PROGRESS_YELLOW, (t1 - r) / (t1 - t2));
  if (r >= t3) return mixColor(PROGRESS_YELLOW, PROGRESS_RED, (t2 - r) / (t2 - t3));
  return mixColor(PROGRESS_RED, PROGRESS_DEEP_RED, (t3 - r) / t3);
}
