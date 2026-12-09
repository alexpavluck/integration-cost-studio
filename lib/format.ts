import { periodTerms, type PeriodTerms } from "./period.ts";

// Presentation helpers shared across the screens. Costs are entered, stored and
// displayed as actual values; very large figures collapse to $m for readability.

export function money(value: number, compact = false): string {
  const rounded = Math.round(value);
  if (compact && Math.abs(rounded) >= 1_000_000) {
    return `$${(rounded / 1_000_000).toFixed(1).replace(".0", "")}m`;
  }
  return `$${rounded.toLocaleString()}`;
}

/**
 * Money to the cent, for small unit costs such as cost per treatment, where
 * rounding to whole dollars would show most values as "$0" or "$1".
 */
export function moneyCents(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Signed money, e.g. "+$120,000" / "−$40,000" (true minus sign, not a hyphen). */
export function signedMoney(value: number, compact = false): string {
  const sign = value >= 0 ? "+" : "−";
  return `${sign}${money(Math.abs(value), compact)}`;
}

export function pct(fraction: number): string {
  return `${Math.round(fraction * 100)}%`;
}

export function paybackLabel(
  periods: number | null,
  terms: PeriodTerms = periodTerms("year"),
): string {
  if (periods === null) return "No payback";
  if (periods <= 0) return "Immediate";
  // These are once-a-period activities (a round, or a year), so savings are only
  // realized at the end of each cycle — payback can never land part-way through
  // one. Round up to the next whole period rather than showing a fraction.
  const whole = Math.ceil(periods);
  return `${whole} ${whole === 1 ? terms.noun : terms.plural}`;
}

/**
 * A number as it appears in an input: thousands separated by commas, up to two
 * decimals, e.g. 1765000 → "1,765,000".
 */
export function formatNumber(value: number): string {
  return value.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

/** Reads typed text back into a number, ignoring commas and spaces. */
export function parseNumber(raw: string): number {
  const cleaned = raw.replace(/[,\s]/g, "");
  return cleaned === "" ? Number.NaN : Number(cleaned);
}

/**
 * Guards a numeric text input against blank/NaN entries, which would otherwise
 * silently poison every downstream sum. Returns the fallback when unparseable.
 */
export function toNonNegativeNumber(raw: string, fallback: number): number {
  const value = parseNumber(raw);
  return Number.isFinite(value) ? Math.max(0, value) : fallback;
}

export function toNumber(raw: string, fallback: number): number {
  const value = parseNumber(raw);
  return Number.isFinite(value) ? value : fallback;
}
