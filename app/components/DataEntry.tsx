"use client";

import type { ReactNode } from "react";
import {
  INTEGRATED_COST_BUFFER,
  RESOURCE_TYPES,
  integratedCostRange,
  type Scenario,
} from "../../lib/model.ts";
import type { PlanComparison } from "../../lib/optimizer.ts";
import { money, pct } from "../../lib/format.ts";
import { PERIODS, periodTerms } from "../../lib/period.ts";
import {
  addCategory,
  addProgram,
  removeCategory,
  removeProgram,
  updateCategory,
  updateEntry,
  updateEntryResource,
  updateIntegratedResource,
  updatePeriod,
  updateProgram,
  updateRange,
} from "../../lib/scenario-edits.ts";
import { NumberInput, TextInput } from "./ui.tsx";

export function DataEntry({
  scenario,
  setScenario,
  comparison,
  middleSlot,
}: {
  scenario: Scenario;
  setScenario: (next: Scenario) => void;
  /**
   * The optimizer's view of the current plan. Surfaced here so its disagreement
   * with the user is visible while they are still editing inputs, rather than
   * only after they walk to the analysis step.
   */
  comparison: PlanComparison;
  /** Rendered between the programs card and the component categories. */
  middleSlot?: ReactNode;
}) {
  const { programs, categories } = scenario;
  const t = periodTerms(scenario.period);
  const wouldAdd = new Set(comparison.add.map((change) => change.id));
  const wouldDrop = new Set(comparison.drop.map((change) => change.id));

  return (
    <div className="screen">
      <div className="screen-head">
        <p className="step">01 · Set up</p>
        <h2>Scenario setup</h2>
        <p className="screen-lead">
          Enter each vertical program and its shared capacity and funding limits,
          then, for every component category, what each program spends and draws
          today. Flag components that can never merge as{" "}
          <strong>non-negotiable</strong> so the optimizer never proposes them.
        </p>
      </div>

      <section className="card programs-card" aria-labelledby="programs-title">
        <div className="card-head">
          <h3 id="programs-title">Vertical programs</h3>
          <button className="ghost-button" type="button" onClick={() => setScenario(addProgram(scenario))}>
            + Add program
          </button>
        </div>
        <div className="programs-grid">
          {programs.map((program) => (
            <div className="program-chip" key={program.id}>
              <TextInput
                ariaLabel={`Name for ${program.name}`}
                className="program-name"
                value={program.name}
                onChange={(value) => setScenario(updateProgram(scenario, program.id, { name: value }))}
              />
              {programs.length > 2 ? (
                <button
                  className="remove-button"
                  type="button"
                  aria-label={`Remove ${program.name}`}
                  onClick={() => setScenario(removeProgram(scenario, program.id))}
                >
                  ✕
                </button>
              ) : null}
            </div>
          ))}
        </div>
      </section>

      <section className="card period-card" aria-labelledby="period-title">
        <div className="card-head">
          <h3 id="period-title">Integration timing</h3>
          <span className="card-hint">
            Every cost, resource and limit below is entered {t.perWord}
          </span>
        </div>
        <div className="objective-toggle period-toggle" role="radiogroup" aria-labelledby="period-title">
          {PERIODS.map((p) => {
            const active = (scenario.period ?? "year") === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? "active" : ""}
                onClick={() => setScenario(updatePeriod(scenario, p.id))}
              >
                {p.label}
              </button>
            );
          })}
        </div>
      </section>

      {middleSlot}

      <div className="card-head categories-head">
        <h3>Component categories</h3>
        <button className="ghost-button" type="button" onClick={() => setScenario(addCategory(scenario))}>
          + Add category
        </button>
      </div>

      <div className="category-list">
        {categories.map((category) => {
          const combinedStandalone = Object.values(category.perProgram).reduce(
            (sum, entry) => sum + entry.standaloneCost,
            0,
          );
          return (
            <section className="card category-card" key={category.id}>
              <div className="category-head">
                <TextInput
                  ariaLabel={`Name for category ${category.name}`}
                  className="category-name"
                  value={category.name}
                  onChange={(value) => setScenario(updateCategory(scenario, category.id, { name: value }))}
                />
                {wouldAdd.has(category.id) ? (
                  <span className="model-hint">model suggests integrating</span>
                ) : null}
                {wouldDrop.has(category.id) ? (
                  <span className="model-hint">model suggests keeping separate</span>
                ) : null}
                <div className="category-flags">
                  <label className={`shareable-toggle${category.canIntegrate ? " on" : ""}`}>
                    <input
                      type="checkbox"
                      checked={category.canIntegrate}
                      onChange={(event) =>
                        setScenario(
                          updateCategory(scenario, category.id, {
                            canIntegrate: event.target.checked,
                            plannedIntegration: event.target.checked && category.plannedIntegration,
                          }),
                        )
                      }
                    />
                    <span>{category.canIntegrate ? "Can be integrated" : "Never integrate"}</span>
                  </label>
                  <label
                    className={`plan-toggle${category.plannedIntegration ? " on" : ""}${category.canIntegrate ? "" : " disabled"}`}
                  >
                    <input
                      type="checkbox"
                      disabled={!category.canIntegrate}
                      checked={category.plannedIntegration}
                      onChange={(event) =>
                        setScenario(
                          updateCategory(scenario, category.id, {
                            plannedIntegration: event.target.checked,
                          }),
                        )
                      }
                    />
                    <span>In my plan</span>
                  </label>
                </div>
                {categories.length > 1 ? (
                  <button
                    className="remove-button"
                    type="button"
                    aria-label={`Remove ${category.name}`}
                    onClick={() => setScenario(removeCategory(scenario, category.id))}
                  >
                    ✕
                  </button>
                ) : null}
              </div>

              <div className="table-scroll">
                <table className="entry-table">
                  <thead>
                    <tr>
                      <th scope="col" className="group-col">
                        <span className="visually-hidden">Arrangement</span>
                      </th>
                      <th scope="col">Program</th>
                      <th scope="col">Cost {t.per}</th>
                      {RESOURCE_TYPES.map((resource) => (
                        <th scope="col" key={resource.id}>
                          {resource.label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="vertical-group">
                    {programs.map((program, index) => {
                      const entry = category.perProgram[program.id];
                      if (!entry) return null;
                      return (
                        <tr key={program.id}>
                          {index === 0 ? (
                            <th scope="rowgroup" rowSpan={programs.length} className="group-label">
                              Vertical
                            </th>
                          ) : null}
                          <th scope="row">{program.name}</th>
                          <td>
                            <NumberInput
                              ariaLabel={`Standalone cost for ${category.name}, ${program.name}`}
                              prefix="$"
                              step={1000}
                              value={entry.standaloneCost}
                              onChange={(value) => setScenario(updateEntry(scenario, category.id, program.id, { standaloneCost: value }))}
                            />
                          </td>
                          {RESOURCE_TYPES.map((resource) => (
                            <td key={resource.id}>
                              <NumberInput
                                ariaLabel={`${resource.label} for ${category.name}, ${program.name}`}
                                value={entry.resourceDraw[resource.id]}
                                onChange={(value) => setScenario(updateEntryResource(scenario, category.id, program.id, resource.id, value))}
                              />
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                  {category.canIntegrate ? (
                    <tbody className="integrated-group">
                      <tr>
                        <th scope="rowgroup" className="group-label integrated">
                          Integrated
                        </th>
                        <th scope="row">
                          Shared instance
                          <small className="derived-range">
                            tested {money(integratedCostRange(category.integratedCost).low)}–
                            {money(integratedCostRange(category.integratedCost).high)}
                          </small>
                        </th>
                        <td>
                          <NumberInput
                            ariaLabel={`Integrated cost for ${category.name}`}
                            prefix="$"
                            step={1000}
                            value={category.integratedCost}
                            onChange={(value) =>
                              setScenario(updateCategory(scenario, category.id, { integratedCost: value }))
                            }
                          />
                        </td>
                        {RESOURCE_TYPES.map((resource) => (
                          <td key={resource.id}>
                            <NumberInput
                              ariaLabel={`Integrated ${resource.label} for ${category.name}`}
                              value={category.integratedResourceDraw[resource.id]}
                              onChange={(value) => setScenario(updateIntegratedResource(scenario, category.id, resource.id, value))}
                            />
                          </td>
                        ))}
                      </tr>
                    </tbody>
                  ) : null}
                </table>
              </div>

              {category.canIntegrate ? (
                <div className="merged-estimates">
                  <p className="merged-lead">
                    Vertical cost today: <strong>{money(combinedStandalone)}{t.per}</strong>{" "}
                    combined. The integrated row is one shared instance replacing them;
                    Stage 2 tests its cost {pct(INTEGRATED_COST_BUFFER)} either side.
                  </p>
                  <label className={`gov-toggle${category.governmentFunded ? " on" : ""}`}>
                    <input
                      type="checkbox"
                      checked={category.governmentFunded}
                      onChange={(event) =>
                        setScenario(updateCategory(scenario, category.id, { governmentFunded: event.target.checked }))
                      }
                    />
                    <span>
                      <strong>Government funded when merged</strong>
                      <small>
                        The country / health system pays the shared instance — it leaves the
                        program&rsquo;s books as a saving but becomes a country liability.
                      </small>
                    </span>
                  </label>
                  <div className="range-row">
                    <RangeField
                      label="Transition cost (one-time)"
                      category={category.id}
                      rangeKey="transitionCost"
                      values={category.transitionCost}
                      scenario={scenario}
                      setScenario={setScenario}
                    />
                  </div>
                </div>
              ) : (
                <p className="nonneg-note">
                  Non-negotiable: this component can never merge regardless of
                  cost logic. Each program keeps its own instance.
                </p>
              )}
            </section>
          );
        })}
      </div>
    </div>
  );
}

function RangeField({
  label,
  category,
  rangeKey,
  values,
  scenario,
  setScenario,
}: {
  label: string;
  category: string;
  rangeKey: "transitionCost";
  values: { low: number; point: number; high: number };
  scenario: Scenario;
  setScenario: (next: Scenario) => void;
}) {
  return (
    <div className={`range-field${rangeKey === "transitionCost" ? " boxed" : ""}`}>
      <span className="range-field-label">{label}</span>
      <div className="range-inputs">
        {(["low", "point", "high"] as const).map((field) => (
          <label className="mini-field" key={field}>
            <span>{field === "point" ? "Point" : field === "low" ? "Low" : "High"}</span>
            <NumberInput
              ariaLabel={`${label} ${field}`}
              prefix="$"
              step={5}
              value={values[field]}
              onChange={(value) => setScenario(updateRange(scenario, category, rangeKey, field, value))}
            />
          </label>
        ))}
      </div>
    </div>
  );
}
