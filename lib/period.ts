// The time basis the whole scenario is entered and read in. Integration can be
// planned per campaign round (e.g. one MDA round) or per calendar year. The
// arithmetic is identical either way — every cost, resource draw and ceiling is
// "per period", and amortization, horizon and payback count periods — so the
// basis only changes the words the UI uses, never the numbers.

export const PERIODS = [
  { id: "round", label: "By round" },
  { id: "year", label: "By year" },
] as const;

export type Period = (typeof PERIODS)[number]["id"];

export const DEFAULT_PERIOD: Period = "year";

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
