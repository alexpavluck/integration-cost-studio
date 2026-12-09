"use client";

import { costPerTreatment } from "../../lib/cost-per-treatment.ts";
import { money, moneyCents, paybackLabel, pct, signedMoney } from "../../lib/format.ts";
import type { Scenario } from "../../lib/model.ts";
import { countOf, periodTerms } from "../../lib/period.ts";
import type { BundleRobustness, Stage2Output } from "../../lib/robustness.ts";
import { AttributeMap } from "./AttributeMap.tsx";

type Verdict = { label: string; tone: "pos" | "warn" | "neg" };

function verdictFor(entry: BundleRobustness): Verdict {
  const { sharePositive, worstNetSavings } = entry.summary;
  if (sharePositive === 1 && worstNetSavings >= 0) return { label: "Robust", tone: "pos" };
  if (sharePositive >= 0.7) return { label: "Mostly holds", tone: "warn" };
  return { label: "Fragile", tone: "neg" };
}

export function DecisionView({
  stage2,
  scenario,
  selectedFinalistId,
}: {
  stage2: Stage2Output;
  scenario: Scenario;
  /** The option picked on Analyze; falls back to the first, as Analyze does. */
  selectedFinalistId: string | null;
}) {
  const t = periodTerms(scenario.period);
  const selected =
    stage2.perBundle.find((e) => e.bundle.id === selectedFinalistId) ??
    stage2.perBundle[0];

  if (!selected) {
    return (
      <div className="screen">
        <div className="screen-head">
          <p className="step">03 · Decide</p>
          <h2>Stage 2 — the call</h2>
          <p className="screen-lead">No options to decide between. Adjust inputs in earlier steps.</p>
        </div>
      </div>
    );
  }

  const { bundle, summary } = selected;
  const verdict = verdictFor(selected);
  const cpt = costPerTreatment(scenario, bundle.mergedCategoryIds);
  const cptRows = [...cpt.programs, cpt.integrated];

  return (
    <div className="screen">
      <div className="screen-head">
        <p className="step">03 · Decide</p>
        <h2>Stage 2 — the call</h2>
        <p className="screen-lead">
          The option you selected on Analyze. To decide on a different one, pick
          it there.
        </p>
      </div>

      <div className="leadership">
        <div className="recommendation">
          <div className="verdict-top">
            <span className="rec-eyebrow">Selected option</span>
            <span className={`verdict-badge ${verdict.tone}`}>{verdict.label}</span>
          </div>
          <h3>{bundle.label}</h3>
          <p>
            Positive in <strong>{pct(summary.sharePositive)}</strong> of tested cost
            scenarios. In the worst case it nets{" "}
            <strong>{signedMoney(summary.worstNetSavings)}</strong> over{" "}
            {countOf(stage2.horizonPeriods, t)}, and at the central estimate{" "}
            <strong>{signedMoney(summary.centerNetSavings)}</strong>. Worst-case
            payback: <strong>{paybackLabel(summary.worstPaybackYears, t)}</strong>.
          </p>
          {bundle.countryLiability > 0 ? (
            <p className="rec-country">
              Watch-out: the program books{" "}
              {signedMoney(bundle.programSavingsVsBaseline)}{t.per}, but{" "}
              <strong>{money(bundle.countryLiability)}{t.per}</strong> of that is
              shifted onto the country / health system — the true {t.adj} efficiency is only{" "}
              <strong>{signedMoney(bundle.annualSavingsVsBaseline)}{t.per}</strong>.
            </p>
          ) : null}
        </div>

        <div className="attr-card">
          <div className="card-head">
            <h3>What this option changes</h3>
            <span className="card-hint">Box size ≈ cost · pink = merged (program) · peach = country-funded</span>
          </div>
          <AttributeMap scenario={scenario} bundle={bundle} />
        </div>
      </div>

      <section className="card cpt-card" aria-labelledby="cpt-title">
        <div className="card-head">
          <h3 id="cpt-title">Cost per treatment</h3>
          <span className="card-hint">
            Component costs {t.perWord} ÷ target population
          </span>
        </div>
        <div className="table-scroll">
          <table className="entry-table cpt-table">
            <thead>
              <tr>
                <th scope="col">Group</th>
                <th scope="col">Component costs {t.per}</th>
                <th scope="col">Target population</th>
                <th scope="col">Cost per treatment</th>
              </tr>
            </thead>
            <tbody>
              {cptRows.map((row) => (
                <tr key={row.id} className={row.id === "integrated" ? "cpt-integrated" : undefined}>
                  <th scope="row">
                    {row.name}
                    <small>{row.id === "integrated" ? "Selected option" : "Vertical, today"}</small>
                  </th>
                  <td>{money(row.cost)}</td>
                  <td>{row.population > 0 ? row.population.toLocaleString("en-US") : "—"}</td>
                  <td>
                    <strong>{row.perTreatment === null ? "—" : moneyCents(row.perTreatment)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="cpt-note">
          Programs are costed as they run today, each component separate. The
          integrated row costs the selected option: merged components at their
          shared-instance cost (including any country-funded share), the rest at
          their combined separate cost. One-time transition costs are left out.
          {cpt.excluded.length > 0 ? ` Excluded: ${cpt.excluded.join(", ")}.` : ""}
          {cptRows.some((row) => row.perTreatment === null)
            ? " A dash means no target population has been entered on Set up."
            : ""}
        </p>
      </section>
    </div>
  );
}
