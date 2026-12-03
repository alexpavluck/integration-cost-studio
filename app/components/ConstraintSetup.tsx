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
  leanestUsage,
  statusQuoCost,
  leanestCost,
}: {
  scenario: Scenario;
  setScenario: (next: Scenario) => void;
  /** Resource draw of the all-standalone status quo. */
  baselineUsage: ResourceDraw;
  /** The lowest draw any arrangement reaches — not necessarily the all-merged one. */
  leanestUsage: ResourceDraw;
  /** Annualized cost of the status quo (its default funding envelope). */
  statusQuoCost: number;
  /** The lowest annualized cost any arrangement reaches. */
  leanestCost: number;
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
              aria-label={`Status quo uses ${pct(fundingUtil)} of available funding`}
            >
              <div className={`usage-fill${fundingOver ? " over" : ""}`} style={{ width: `${Math.min(100, fundingUtil * 100)}%` }} />
            </div>
            <div className={`usage-note${fundingOver ? " over" : ""}`}>
              {funding > 0
                ? `Status quo ${money(statusQuoCost)} (${pct(fundingUtil)}) · leanest ${money(leanestCost)}`
                : `No limit set · status quo ${money(statusQuoCost)} · leanest ${money(leanestCost)}`}
              {fundingOver ? " · over budget" : ""}
            </div>
          </div>

          {RESOURCE_TYPES.map((resource) => {
            const ceiling = constraints.resourceCeilings[resource.id];
            const used = baselineUsage[resource.id];
            const leanest = leanestUsage[resource.id];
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
                <div className="usage-bar" role="img" aria-label={`Status quo uses ${pct(utilization)} of ${resource.ceilingLabel}`}>
                  <div className={`usage-fill${over ? " over" : ""}`} style={{ width: `${Math.min(100, utilization * 100)}%` }} />
                </div>
                <div className={`usage-note${over ? " over" : ""}`}>
                  {ceiling > 0
                    ? `Status quo ${Math.round(used).toLocaleString()} (${pct(utilization)}) · leanest ${Math.round(leanest).toLocaleString()}`
                    : `No limit set · status quo ${Math.round(used).toLocaleString()} · leanest ${Math.round(leanest).toLocaleString()}`}
                  {over ? " · over ceiling" : ""}
                </div>
              </div>
            );
          })}
        </div>
        <p className="ceiling-foot">
          Funding defaults to the current total program cost. Lower it to model a
          budget cut — the status quo then breaks the ceiling and only
          integration options that fit the reduced envelope survive. A limit of 0
          means no limit is set.
        </p>
    </section>
  );
}
