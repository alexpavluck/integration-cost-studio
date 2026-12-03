"use client";

import { money, paybackLabel, pct, signedMoney } from "../../lib/format.ts";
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
    </div>
  );
}
