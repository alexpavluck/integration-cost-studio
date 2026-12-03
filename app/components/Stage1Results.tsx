"use client";

import { money, paybackLabel, signedMoney } from "../../lib/format.ts";
import {
  OBJECTIVES,
  type Bundle,
  type Objective,
  type PlanComparison,
  type Stage1Output,
} from "../../lib/optimizer.ts";
import { RESOURCE_TYPES, type Scenario } from "../../lib/model.ts";
import { periodTerms, type PeriodTerms } from "../../lib/period.ts";
import { PaybackChart } from "./PaybackChart.tsx";

export function Stage1Results({
  scenario,
  stage1,
  objective,
  onObjectiveChange,
  comparison,
  onAdopt,
  selectedFinalistId,
  onSelectFinalist,
}: {
  scenario: Scenario;
  stage1: Stage1Output;
  objective: Objective;
  onObjectiveChange: (objective: Objective) => void;
  comparison: PlanComparison;
  onAdopt: (mergedCategoryIds: string[]) => void;
  selectedFinalistId: string | null;
  onSelectFinalist: (id: string) => void;
}) {
  // Stage 2 defaults to the first finalist when nothing is picked, so the cards
  // must show that same default or the two screens disagree about what is selected.
  const activeFinalistId = selectedFinalistId ?? stage1.finalists[0]?.id ?? null;
  const selectedBundle =
    stage1.finalists.find((bundle) => bundle.id === activeFinalistId) ?? null;
  const nameOf = (id: string) =>
    scenario.categories.find((c) => c.id === id)?.name ?? id;
  const objectiveLabel =
    OBJECTIVES.find((o) => o.id === objective)?.label ?? "Cost";
  const t = periodTerms(scenario.period);

  return (
    <div className="screen">
      <div className="screen-head">
        <p className="step">02 · Analyze</p>
        <h2>Stage 1 — candidate bundles</h2>
        <p className="screen-lead">
          Pick what to optimize. Whatever you choose, resource ceilings and the
          funding envelope stay hard constraints. Of{" "}
          <strong>{stage1.feasibleCount}</strong> feasible arrangements
          {stage1.infeasibleCount > 0 ? ` (${stage1.infeasibleCount} excluded by constraints)` : ""},
          these are the best on <strong>{objectiveLabel.toLowerCase()}</strong> that merge
          something. Treat them as <strong>finalists, not the answer</strong> —
          Stage 2 stress-tests their cost robustness. Pick one to stress-test
          below.
        </p>
      </div>

      <div className="objective-bar">
        <span className="objective-bar-label">Optimize on</span>
        <div className="objective-toggle" role="tablist" aria-label="Optimization objective">
          {OBJECTIVES.map((o) => (
            <button
              key={o.id}
              role="tab"
              aria-selected={objective === o.id}
              className={objective === o.id ? "active" : ""}
              onClick={() => onObjectiveChange(o.id)}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      <div className="baseline-strip">
        <div>
          <span className="strip-label">Status quo · all separate</span>
          <strong>{money(stage1.baseline.result.annualCost)}{t.per}</strong>
        </div>
        {!stage1.baseline.result.feasible ? (
          <span className="warn-pill">Status quo breaches a constraint</span>
        ) : (
          <span className="ok-pill">Reference baseline</span>
        )}
      </div>

      {comparison.best ? (
        <section className="plan-compare">
          <div className="plan-compare-head">
            <h3>Your plan vs. the best option</h3>
            <p>
              Measured on <strong>{objectiveLabel.toLowerCase()}</strong>. Your plan is
              whatever you ticked as &ldquo;in my plan&rdquo;; the optimizer searched every
              arrangement policy allows.
            </p>
          </div>
          <div className="plan-compare-cols">
            <PlanColumn title="Your plan" bundle={comparison.userPlan} objective={objective} nameOf={nameOf} />
            <PlanColumn title={`Best on ${objectiveLabel.toLowerCase()}`} bundle={comparison.best} objective={objective} nameOf={nameOf} highlight />
          </div>
          {comparison.add.length || comparison.drop.length ? (
            <>
              <ul className="plan-diff">
                {comparison.add.map((change) => (
                  <li key={change.id} className="add">
                    <span className="diff-mark">+</span> Add <strong>{change.name}</strong>
                    <em>{formatObjectiveDelta(change.objectiveDelta, objective)}</em>
                  </li>
                ))}
                {comparison.drop.map((change) => (
                  <li key={change.id} className="drop">
                    <span className="diff-mark">−</span> Drop <strong>{change.name}</strong>
                    <em>{formatObjectiveDelta(change.objectiveDelta, objective)}</em>
                  </li>
                ))}
              </ul>
              <button
                className="primary-button"
                type="button"
                onClick={() => onAdopt(comparison.best!.mergedCategoryIds)}
              >
                Adopt this plan
              </button>
            </>
          ) : (
            <p className="plan-agree">Your plan already is the best option on this measure.</p>
          )}
        </section>
      ) : null}

      <div className="finalist-grid">
        {stage1.finalists.map((bundle, index) => (
          <FinalistCard
            key={bundle.id}
            bundle={bundle}
            rank={index + 1}
            isBest={index === 0}
            objective={objective}
            objectiveLabel={objectiveLabel}
            nameOf={nameOf}
            terms={t}
            isSelected={bundle.id === activeFinalistId}
            onSelect={() => onSelectFinalist(bundle.id)}
          />
        ))}
      </div>

      {selectedBundle ? (
        <PaybackChart
          bundle={selectedBundle}
          baselineAnnualCost={stage1.baseline.result.annualCost}
          horizonYears={scenario.constraints.horizonYears}
          terms={t}
        />
      ) : null}
    </div>
  );
}

function FinalistCard({
  bundle,
  rank,
  isBest,
  objective,
  objectiveLabel,
  nameOf,
  terms: t,
  isSelected,
  onSelect,
}: {
  bundle: Bundle;
  rank: number;
  isBest: boolean;
  objective: Objective;
  objectiveLabel: string;
  nameOf: (id: string) => string;
  terms: PeriodTerms;
  isSelected: boolean;
  onSelect: () => void;
}) {
  // Program-borne figures, not totals: these are the numbers the reader checks
  // against the ceilings they set, and the ceilings are tested on what the
  // program itself bears. Showing totals here reported a breach on a card the
  // optimizer had (correctly) ruled feasible.
  const usage = bundle.result.programResourceUsage;
  return (
    <article
      className={`finalist-card${isBest ? " cheapest" : ""}${isSelected ? " selected" : ""}`}
      role="button"
      tabIndex={0}
      aria-pressed={isSelected}
      onClick={onSelect}
      onKeyDown={(event) => {
        // role="button" carries no built-in key handling, so Enter and Space
        // have to be wired up by hand to keep the card keyboard-reachable.
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect();
        }
      }}
    >
      <div className="finalist-top">
        <span className="finalist-rank">#{rank}</span>
        {isBest ? <span className="cheapest-tag">Best on {objectiveLabel.toLowerCase()}</span> : null}
        {isSelected ? <span className="selected-tag">Stress-testing below</span> : null}
      </div>
      <div className="finalist-chips">
        {bundle.mergedCategoryIds.map((id) => (
          <span className="merge-chip" key={id}>
            {nameOf(id)}
          </span>
        ))}
      </div>
      <div className="finalist-metrics">
        <div className={objective === "cost" ? "objective-metric" : undefined}>
          <small>{t.Amortized} cost</small>
          <strong>{money(bundle.result.programAnnualizedCost)}</strong>
        </div>
        <div>
          <small>{t.Adj} savings</small>
          <strong className={bundle.annualSavingsVsBaseline >= 0 ? "pos" : "neg"}>
            {signedMoney(bundle.annualSavingsVsBaseline)}
          </strong>
        </div>
        <div>
          <small>Payback</small>
          <strong>{paybackLabel(bundle.paybackYears, t)}</strong>
        </div>
        <div>
          <small>Net over horizon</small>
          <strong className={bundle.netSavingsOverHorizon >= 0 ? "pos" : "neg"}>
            {signedMoney(bundle.netSavingsOverHorizon)}
          </strong>
        </div>
      </div>

      <div className="resource-use">
        {RESOURCE_TYPES.map((resource) => (
          <div
            className={`res-cell${objective === resource.id ? " objective-metric" : ""}`}
            key={resource.id}
          >
            <small>{resource.label}</small>
            <strong>{Math.round(usage[resource.id]).toLocaleString()}</strong>
          </div>
        ))}
      </div>

      <div className="funding-split">
        <span>
          Program <strong>{money(bundle.result.programAnnualCost)}{t.per}</strong>
        </span>
        <span className={bundle.countryLiability > 0 ? "country" : undefined}>
          Country <strong>{money(bundle.result.countryAnnualCost)}{t.per}</strong>
        </span>
      </div>
      {bundle.countryLiability > 0 ? (
        <p className="country-note">
          Program books {signedMoney(bundle.programSavingsVsBaseline)}, but{" "}
          {money(bundle.countryLiability)}{t.per} of that is shifted to the country —
          real saving is {signedMoney(bundle.annualSavingsVsBaseline)}.
        </p>
      ) : null}

      <div className="finalist-foot">
        Transition {money(bundle.result.transitionCost)} · merges{" "}
        {bundle.mergedCategoryIds.length} component
        {bundle.mergedCategoryIds.length === 1 ? "" : "s"}
      </div>
    </article>
  );
}

function formatObjectiveDelta(delta: number, objective: Objective): string {
  if (objective === "cost") return signedMoney(delta);
  const unit = OBJECTIVES.find((o) => o.id === objective)?.unit ?? "";
  return `${delta >= 0 ? "+" : "−"}${Math.abs(Math.round(delta)).toLocaleString()} ${unit}`;
}

function PlanColumn({
  title,
  bundle,
  objective,
  nameOf,
  highlight = false,
}: {
  title: string;
  bundle: Bundle;
  objective: Objective;
  nameOf: (id: string) => string;
  highlight?: boolean;
}) {
  return (
    <div className={`plan-col${highlight ? " highlight" : ""}`}>
      <span className="plan-col-title">{title}</span>
      <strong className="plan-col-value">
        {objective === "cost"
          ? money(bundle.result.programAnnualizedCost)
          : `${Math.round(bundle.result.programResourceUsage[objective]).toLocaleString()}`}
      </strong>
      <div className="finalist-chips">
        {bundle.mergedCategoryIds.length ? (
          bundle.mergedCategoryIds.map((id) => (
            <span className="merge-chip" key={id}>{nameOf(id)}</span>
          ))
        ) : (
          <span className="merge-chip muted">Nothing merged</span>
        )}
      </div>
      {!bundle.result.feasible ? (
        <span className="warn-pill">Breaches a constraint</span>
      ) : null}
    </div>
  );
}
