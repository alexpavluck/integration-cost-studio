// Cost per treatment: the recurring cost of the components that scale with the
// people treated, divided by the population targeted.
//
// Each vertical program is shown as it runs today (all components separate):
// its own standalone costs over its own target population. The selected option
// is shown for the integrated group: the option's recurring cost — merged
// components at their shared-instance cost, the rest at their combined
// standalone cost — over the integrated group's target population.
//
// Components flagged excludeFromCostPerTreatment are left out of every figure
// here, and only here: savings, feasibility and the funding ceiling still count
// them. Costs are totals (program + country, as the rest of Decide uses) and
// leave out the one-time transition cost, which is not a cost of treating.

import { isMerged } from "./cost-engine.ts";
import type { Category, Scenario } from "./model.ts";

export type CostPerTreatmentRow = {
  /** Program id, or "integrated" for the integrated group. */
  id: string;
  name: string;
  /** Recurring cost per period over the included components. */
  cost: number;
  /** Target population per period (0 = not entered). */
  population: number;
  /** cost / population, or null when no population has been entered. */
  perTreatment: number | null;
};

export type CostPerTreatment = {
  programs: CostPerTreatmentRow[];
  integrated: CostPerTreatmentRow;
  /** Names of the components left out, for the footnote. */
  excluded: string[];
};

export function isIncludedInCostPerTreatment(category: Category): boolean {
  return category.excludeFromCostPerTreatment !== true;
}

function row(id: string, name: string, cost: number, population: number): CostPerTreatmentRow {
  const pop = Number.isFinite(population) && population > 0 ? population : 0;
  return { id, name, cost, population: pop, perTreatment: pop > 0 ? cost / pop : null };
}

export function costPerTreatment(
  scenario: Scenario,
  mergedCategoryIds: readonly string[],
): CostPerTreatment {
  const selection = new Set(mergedCategoryIds);
  const included = scenario.categories.filter(isIncludedInCostPerTreatment);

  const programs = scenario.programs.map((program) =>
    row(
      program.id,
      program.name,
      included.reduce(
        (sum, category) => sum + (category.perProgram[program.id]?.standaloneCost ?? 0),
        0,
      ),
      program.targetPopulation ?? 0,
    ),
  );

  const integratedCost = included.reduce(
    (sum, category) =>
      sum +
      (isMerged(category, selection)
        ? category.integratedCost
        : Object.values(category.perProgram).reduce((s, entry) => s + entry.standaloneCost, 0)),
    0,
  );

  return {
    programs,
    integrated: row(
      "integrated",
      "Integrated",
      integratedCost,
      scenario.integratedTargetPopulation ?? 0,
    ),
    excluded: scenario.categories
      .filter((category) => !isIncludedInCostPerTreatment(category))
      .map((category) => category.name),
  };
}
