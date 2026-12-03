// The time basis the whole scenario is entered and read in. Integration can be
// planned per campaign round (e.g. one MDA round) or per calendar year. Every
// cost, resource draw and ceiling is entered "per period". Horizon and
// amortization are set in years and converted to periods (two rounds a year),
// so payback and net savings count whole periods of the chosen basis.

export const PERIODS = [
  { id: "round", label: "By round" },
  { id: "year", label: "By year" },
] as const;

export type Period = (typeof PERIODS)[number]["id"];

export const DEFAULT_PERIOD: Period = "year";

/**
 * How many periods make up one year. Rounds are assumed twice-yearly, so the
 * five-year horizon is ten rounds and a payback is counted in whole rounds.
 */
export const PERIODS_PER_YEAR: Record<Period, number> = { round: 2, year: 1 };

export function periodsPerYear(period: Period | undefined): number {
  return PERIODS_PER_YEAR[period ?? DEFAULT_PERIOD] ?? 1;
}

export type PeriodTerms = {
  /** "round" / "year" */
  noun: string;
  /** "rounds" / "years" */
  plural: string;
  /** Capitalized noun, for axis and table labels: "Round" / "Year". */
  Noun: string;
  /** Compact suffix after a figure: "/round" / "/yr". */
  per: string;
  /** "per round" / "per year" */
  perWord: string;
  /** "by round" / "by year" */
  by: string;
  /** Adjective for a recurring figure: "Per-round" / "Annual". */
  Adj: string;
  /** Lower-case adjective: "per-round" / "annual". */
  adj: string;
  /** Recurring cost with the transition spread over it: "Amortized per round" / "Annualized". */
  Amortized: string;
};

const TERMS: Record<Period, PeriodTerms> = {
  round: {
    noun: "round",
    plural: "rounds",
    Noun: "Round",
    per: "/round",
    perWord: "per round",
    by: "by round",
    Adj: "Per-round",
    adj: "per-round",
    Amortized: "Amortized per round",
  },
  year: {
    noun: "year",
    plural: "years",
    Noun: "Year",
    per: "/yr",
    perWord: "per year",
    by: "by year",
    Adj: "Annual",
    adj: "annual",
    Amortized: "Annualized",
  },
};

export function periodTerms(period: Period | undefined): PeriodTerms {
  return TERMS[period ?? DEFAULT_PERIOD] ?? TERMS[DEFAULT_PERIOD];
}

/** "3 rounds" / "1 year". */
export function countOf(count: number, terms: PeriodTerms): string {
  return `${count} ${count === 1 ? terms.noun : terms.plural}`;
}
