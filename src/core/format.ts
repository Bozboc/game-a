/** Short number display: 1,234 → 1.23K, 14,600 → 14.6K, 3.4M, 5.6B, 7.8T (see docs/02-economy.md §8). */
export function formatShort(n: number): string {
  const sign = n < 0 ? '-' : '';
  const v = Math.abs(n);
  const units: [number, string][] = [
    [1e12, 'T'],
    [1e9, 'B'],
    [1e6, 'M'],
    [1e3, 'K'],
  ];
  for (const [size, suffix] of units) {
    if (v >= size) {
      const digits = v / size >= 100 ? 0 : v / size >= 10 ? 1 : 2;
      return sign + String(Number((v / size).toFixed(digits))) + suffix;
    }
  }
  return sign + String(Math.round(v));
}
