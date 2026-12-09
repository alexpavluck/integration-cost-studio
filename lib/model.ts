// Core data model for the vertical-program integration evaluator (v2).
//
// The unit of comparison is a **category** (Training, Transportation, …) that
// every program runs. One category = one binary merge decision, so the
// optimizer's decision variables map 1:1 onto categories (see lib/optimizer.ts).
// A category can either stay standalone (each program keeps its own instance) or
// merge into a single shared instance across all programs.

import { DEFAULT_PERIOD, periodsPerYear, type Period } from "./period.ts";

/**
 * Resource types are a fixed, known set so the data-entry UI can show one column
 * per type. "Multiple resource types, not just one number" (spec §1) without
 * making every draw an open-ended map the UI can't lay out.
 */
// `label` heads the data-entry columns (what one instance uses); `ceilingLabel`
// names the capacity limit (what is available). The ids are kept from v1 so
// existing share links still load.
export const RESOURCE_TYPES = [
  { id: "staffHours", label: "Number of people", ceilingLabel: "Number of people", unit: "people" },
  {
    id: "fieldDays",
    label: "Number of days",
    ceilingLabel: "Number of days available for this activity",
    unit: "days",
  },
] as const;

export type ResourceTypeId = (typeof RESOURCE_TYPES)[number]["id"];
export type ResourceDraw = Record<ResourceTypeId, number>;

/**
 * Uncertain cost stored as a range around a central estimate (spec §1). `point`
 * drives the Stage 1 optimizer; `low`/`high` bound the Stage 2 robustness sweep.
 * Invariant expected (not enforced): low ≤ point ≤ high.
 */
export type CostRange = { low: number; point: number; high: number };

export type ProgramId = string;

/** One program's own (standalone) instance of a category. */
export type ProgramEntry = {
  /** Annual cost of this program running the category on its own. */
  standaloneCost: number;
  /** Resources this standalone instance consumes per year. */
  resourceDraw: ResourceDraw;
};

export type Category = {
  id: string;
  name: string;
  /**
   * Policy, not preference. `false` ⇒ the category can never merge regardless of
   * what the numbers say (e.g. drug-specific safety monitoring), so it is excluded
   * from the optimizer's decision variables entirely.
   */
  canIntegrate: boolean;
  /**
   * When this category is merged, is the shared instance funded by the country /
   * health system rather than the program? If so, its integrated cost moves off
   * the program's books (a program "saving") and onto a country liability — the
   * total cost is unchanged, it is simply shifted. Only meaningful when merged.
   */
  governmentFunded: boolean;
  /** Per-program standalone entries, keyed by program id. */
  perProgram: Record<ProgramId, ProgramEntry>;
  /**
   * Cost per period of a single shared instance once merged — a single best
   * estimate. Stage 2 tests it ±COST_BUFFER (see costRange).
   */
  integratedCost: number;
  /** One-time cost to stand up the merge — a single estimate, tested ±COST_BUFFER. */
  transitionCost: number;
  /** Resources the single shared instance consumes per year. */
  integratedResourceDraw: ResourceDraw;
  /**
   * Leave this component out of the cost-per-treatment figure on Decide (e.g.
   * overheads that do not scale with the people treated). It changes nothing
   * else: savings, feasibility and the funding ceiling still count it.
   * Optional so older share links load (missing ⇒ included).
   */
  excludeFromCostPerTreatment?: boolean;
};

export type Program = {
  id: ProgramId;
  name: string;
  /** People this program targets per period, for cost per treatment. Optional: missing ⇒ 0 (not set). */
  targetPopulation?: number;
};

export type Constraints = {
  /**
   * Maximum available per resource type per period (hard ceiling, spec §3).
   * Zero means no limit has been set, so it constrains nothing.
   */
  resourceCeilings: ResourceDraw;
  /**
   * Maximum total annualized cost the budget can fund. A hard ceiling like
   * the resource ceilings — an arrangement whose annualized cost exceeds it is
   * infeasible. Defaults to the status-quo cost (so the current programs exactly
   * fit today's budget); lower it to model funding going down, which can force
   * integration to fit within the reduced envelope. Zero means no limit set.
   */
  fundingCeiling: number;
  /**
   * One-time transition cost is spread over these years in the annualized
   * objective (spec §4). In periods: see amortizationPeriods.
   */
  amortizationYears: number;
  /** Planning horizon for net-savings and payback figures, in years. In periods: see horizonPeriods. */
  horizonYears: number;
};

/** The planning horizon counted in the scenario's periods (e.g. 5 years → 10 rounds). */
export function horizonPeriods(scenario: Scenario): number {
  return scenario.constraints.horizonYears * periodsPerYear(scenario.period);
}

/** The amortization span counted in the scenario's periods. */
export function amortizationPeriods(scenario: Scenario): number {
  return scenario.constraints.amortizationYears * periodsPerYear(scenario.period);
}

export type Scenario = {
  /**
   * Whether every figure is per campaign round or per year. Labels only — see
   * lib/period.ts. Optional so links made before v2 still load (as "year").
   */
  period?: Period;
  programs: Program[];
  /**
   * People the integrated group targets per period — the denominator of the
   * selected option's cost per treatment. Entered separately from the programs'
   * populations because integrated campaigns overlap. Optional: missing ⇒ 0.
   */
  integratedTargetPopulation?: number;
  categories: Category[];
  constraints: Constraints;
};

/** A merge selection is the set of category ids chosen to merge. */
export type MergeSelection = ReadonlySet<string>;

// --- helpers ---------------------------------------------------------------

const zeroDraw = (): ResourceDraw => ({
  staffHours: 0,
  fieldDays: 0,
});

export function addDraw(a: ResourceDraw, b: ResourceDraw): ResourceDraw {
  return {
    staffHours: a.staffHours + b.staffHours,
    fieldDays: a.fieldDays + b.fieldDays,
  };
}

export function emptyDraw(): ResourceDraw {
  return zeroDraw();
}

/**
 * How far either side of an entered cost Stage 2 tests. Users enter one
 * estimate for the integrated and the transition cost; the low/high bounds are
 * derived so every component carries the same ±10% uncertainty band.
 */
export const COST_BUFFER = 0.1;

export function costRange(point: number): CostRange {
  return {
    low: point * (1 - COST_BUFFER),
    point,
    high: point * (1 + COST_BUFFER),
  };
}

/**
 * Interpolate a cost range at a fraction in [-1, 1]: 0 → point, +1 → high,
 * −1 → low, with linear interpolation in between. This is how the Stage 2 grid
 * turns a robustness axis into an actual cost, so a wider entered range moves
 * more per grid step than a narrow one.
 */
export function interpRange(range: CostRange, fraction: number): number {
  const clamped = Math.max(-1, Math.min(1, fraction));
  return clamped >= 0
    ? range.point + clamped * (range.high - range.point)
    : range.point + clamped * (range.point - range.low);
}

// --- seeded example --------------------------------------------------------

/**
 * Two generically-named vertical programs that share field infrastructure
 * (modeled on an NTD mass-drug-administration + eye-health pairing). Numbers are
 * illustrative dollar figures chosen so the merges trade against one another:
 * central training needs fewer people but more days, a shared fleet needs
 * more coordination and longer deployments, joint supervision
 * needs fewer days but more people. That is what makes the objectives
 * land on four different bundles instead of agreeing. Distribution saves
 * the least and carries the largest transition cost — attractive on every
 * objective, fragile under the downside — so Stage 2 still has a favourite
 * worth warning about.
 */
export function createExampleScenario(): Scenario {
  const programs: Program[] = [
    { id: "mda", name: "Program 1", targetPopulation: 1_000_000 },
    { id: "eye", name: "Program 2", targetPopulation: 800_000 },
  ];

  const category = (
    id: string,
    name: string,
    canIntegrate: boolean,
    perProgram: Record<ProgramId, ProgramEntry>,
    integratedCost: number,
    transitionCost: number,
    integratedResourceDraw: ResourceDraw,
    governmentFunded = false,
  ): Category => ({
    id,
    name,
    canIntegrate,
    perProgram,
    integratedCost,
    transitionCost,
    integratedResourceDraw,
    governmentFunded,
  });

  const entry = (
    standaloneCost: number,
    resourceDraw: ResourceDraw,
  ): ProgramEntry => ({ standaloneCost, resourceDraw });

  const categories: Category[] = [
    // Central training: fewer people, but they travel to it.
    category(
      "training", "Training", true,
      {
        mda: entry(150000, { staffHours: 40, fieldDays: 15 }),
        eye: entry(120000, { staffHours: 36, fieldDays: 13 }),
      },
      210000,
      120000,
      { staffHours: 52, fieldDays: 30 },
    ),
    // Shared fleet: more coordination and longer
    // deployments once routes are consolidated.
    category(
      "transport", "Transportation", true,
      {
        mda: entry(210000, { staffHours: 20, fieldDays: 30 }),
        eye: entry(180000, { staffHours: 18, fieldDays: 25 }),
      },
      330000,
      90000,
      { staffHours: 47, fieldDays: 62 },
    ),
    // Deliberately fragile: barely beats standalone at the estimate (420k vs
    // 440k, so +10% already loses money) with the largest transition cost, yet
    // it looks good on every objective. This is the trap Stage 2 exists to
    // spring.
    category(
      "distribution", "Distribution", true,
      {
        mda: entry(240000, { staffHours: 50, fieldDays: 45 }),
        eye: entry(200000, { staffHours: 44, fieldDays: 40 }),
      },
      420000,
      190000,
      { staffHours: 90, fieldDays: 60 },
    ),
    // Joint supervision visits: fewer days, more people and trips.
    category(
      "supervision", "Supervision", true,
      {
        mda: entry(160000, { staffHours: 30, fieldDays: 35 }),
        eye: entry(140000, { staffHours: 27, fieldDays: 31 }),
      },
      290000,
      100000,
      { staffHours: 70, fieldDays: 40 },
    ),
    // Government funded when merged: leaves the program's books and capacity.
    category(
      "data", "Data & M&E", true,
      {
        mda: entry(110000, { staffHours: 25, fieldDays: 10 }),
        eye: entry(95000, { staffHours: 22, fieldDays: 9 }),
      },
      150000,
      80000,
      { staffHours: 30, fieldDays: 12 },
      true,
    ),
    // Drug-specific: policy forbids merging, whatever the numbers say.
    category(
      "safety", "Drug safety monitoring", false,
      {
        mda: entry(90000, { staffHours: 15, fieldDays: 12 }),
        eye: entry(70000, { staffHours: 12, fieldDays: 10 }),
      },
      0,
      0,
      { staffHours: 0, fieldDays: 0 },
    ),
  ];

  // Total cost of the vertical programs today = the default funding envelope.
  const statusQuoCost = categories.reduce(
    (sum, category) =>
      sum +
      Object.values(category.perProgram).reduce(
        (s, entry) => s + entry.standaloneCost,
        0,
      ),
    0,
  );

  const constraints: Constraints = {
    // Days available bites: the status quo needs 275 days against 270 available, so
    // doing nothing is not an option and some arrangements are ruled out.
    resourceCeilings: { staffHours: 350, fieldDays: 270 },
    fundingCeiling: statusQuoCost,
    amortizationYears: 5,
    horizonYears: 5,
  };

  // The two programs' target areas overlap, so the integrated group reaches
  // fewer people than the two populations added together.
  return {
    period: DEFAULT_PERIOD,
    programs,
    integratedTargetPopulation: 1_200_000,
    categories,
    constraints,
  };
}

// --- blank template ----------------------------------------------------------

/**
 * A clean starting point: two programs with their default names and one empty
 * component, so the setup table shows its shape. Every figure is zero, and a
 * zero limit means "no limit set" (see cost-engine), so nothing is ruled out
 * until the user enters their own limits.
 */
export function createBlankScenario(period: Period = DEFAULT_PERIOD): Scenario {
  const programs: Program[] = [
    { id: "prog-1", name: "Program 1", targetPopulation: 0 },
    { id: "prog-2", name: "Program 2", targetPopulation: 0 },
  ];
  const perProgram: Record<ProgramId, ProgramEntry> = {};
  for (const program of programs) {
    perProgram[program.id] = { standaloneCost: 0, resourceDraw: zeroDraw() };
  }
  const categories: Category[] = [
    {
      id: "cat-1",
      name: "New category",
      canIntegrate: true,
      governmentFunded: false,
      perProgram,
      integratedCost: 0,
      transitionCost: 0,
      integratedResourceDraw: zeroDraw(),
    },
  ];
  return {
    period,
    programs,
    integratedTargetPopulation: 0,
    categories,
    constraints: {
      resourceCeilings: zeroDraw(),
      fundingCeiling: 0,
      amortizationYears: 5,
      horizonYears: 5,
    },
  };
}
