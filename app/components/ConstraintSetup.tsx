"use client";

import { RESOURCE_TYPES, type ResourceDraw, type Scenario } from "../../lib/model.ts";
import { money, pct } from "../../lib/format.ts";
import { periodTerms } from "../../lib/period.ts";
import { updateCeiling, updateConstraints } from "../../lib/scenario-edits.ts";
import { NumberInput } from "./ui.tsx";

export function ConstraintSetup({
  scenario,
  setScenario,
  baselineUsage,
  statusQuoCost,
}: {
  scenario: Scenario;
  setScenario: (next: Scenario) => void;
  /** Total people / vehicles / days of every component entered, run separately. */
  baselineUsage: ResourceDraw;
  /** Total cost of every component entered, run separately. */
  statusQuoCost: number;
}) {
  const { constraints } = scenario;
  const t = periodTerms(scenario.period);
  const funding = constraints.fundingCeiling;
  const fundingUtil = funding > 0 ? statusQuoCost / funding : 0;
  // A zero limit is "not set yet" and constrains nothing (see cost-engine).
  const fundingOver = funding > 0 && statusQuoCost > funding;

  return (
    <section className="card" aria-labelledby="ceilings-title">
        <div className="card-head">
          <h3 id="ceilings-title">Capacity &amp; funding limits</h3>
          <span className="card-hint">Hard limits — bundles that breach them are excluded</span>
        </div>

        <div className="ceiling-grid">
          <div className="ceiling-row funding-row">
            <div className="ceiling-label">
              <strong>Total funding {t.by}</strong>
              <span>available {t.perWord}</span>
            </div>
            <NumberInput
              ariaLabel={`Total funding ceiling ${t.perWord}`}
              prefix="$"
              step={50}
              value={funding}
              onChange={(value) => setScenario(updateConstraints(scenario, { fundingCeiling: value }))}
            />
            <div
              className="usage-bar"
              role="img"
              aria-label={`Your components total ${pct(fundingUtil)} of available funding`}
            >
              <div className={`usage-fill${fundingOver ? " over" : ""}`} style={{ width: `${Math.min(100, fundingUtil * 100)}%` }} />
            </div>
            <div className={`usage-note${fundingOver ? " over" : ""}`}>
              {funding > 0
                ? `Components total ${money(statusQuoCost)} · ${pct(fundingUtil)} of limit`
                : `No limit set · components total ${money(statusQuoCost)}`}
              {fundingOver ? " · over limit" : ""}
            </div>
          </div>

          {RESOURCE_TYPES.map((resource) => {
            const ceiling = constraints.resourceCeilings[resource.id];
            const used = baselineUsage[resource.id];
            const utilization = ceiling > 0 ? used / ceiling : 0;
            const over = ceiling > 0 && used > ceiling;
            return (
              <div className="ceiling-row" key={resource.id}>
                <div className="ceiling-label">
                  <strong>{resource.ceilingLabel}</strong>
                  <span>{resource.unit} {t.perWord}</span>
                </div>
                <NumberInput
                  ariaLabel={`Ceiling for ${resource.ceilingLabel}`}
                  step={50}
                  value={ceiling}
                  onChange={(value) => setScenario(updateCeiling(scenario, resource.id, value))}
                />
                <div className="usage-bar" role="img" aria-label={`Your components total ${pct(utilization)} of ${resource.ceilingLabel}`}>
                  <div className={`usage-fill${over ? " over" : ""}`} style={{ width: `${Math.min(100, utilization * 100)}%` }} />
                </div>
                <div className={`usage-note${over ? " over" : ""}`}>
                  {ceiling > 0
                    ? `Components total ${Math.round(used).toLocaleString()} · ${pct(utilization)} of limit`
                    : `No limit set · components total ${Math.round(used).toLocaleString()}`}
                  {over ? " · over limit" : ""}
                </div>
              </div>
            );
          })}
        </div>
        <p className="ceiling-foot">
          Each bar compares a limit with the total of the components below, run
          separately as they are today. Funding defaults to that total; lower it
          to model a budget cut, and only integration options that fit the
          reduced envelope survive. A limit of 0 means no limit is set.
        </p>
    </section>
  );
}
