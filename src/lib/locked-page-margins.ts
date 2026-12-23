export interface LockedPageMargins { top: number; left: number; right: number }
export const PAGE_MARGIN_LOCK_KEY = "finance-weave.locked-page-margins.v1";

export function parseLockedPageMargins(value: string | null): LockedPageMargins | null {
  if (!value) return null;
  try {
    const parsed: unknown = JSON.parse(value);
    if (!parsed || typeof parsed !== "object") return null;
    const record = parsed as Record<string, unknown>;
    const { top, left, right } = record;
    if (typeof top !== "number" || typeof left !== "number" || typeof right !== "number") return null;
    if (![top, left, right].every((n) => Number.isFinite(n) && n >= 0)) return null;
    return { top, left, right };
  } catch { return null; }
}