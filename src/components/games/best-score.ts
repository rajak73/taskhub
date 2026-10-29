/** Best scores live in this browser only (lower is better). Storage can be blocked, so every access is guarded. */
export function loadBest(key: string): number | null {
  try {
    const v = Number(localStorage.getItem(`taskhub-best-${key}`));
    return Number.isFinite(v) && v > 0 ? v : null;
  } catch {
    return null;
  }
}

export function saveBest(key: string, value: number): void {
  try {
    localStorage.setItem(`taskhub-best-${key}`, String(value));
  } catch {
    // not remembered — fine
  }
}
