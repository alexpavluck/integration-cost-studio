// Independent check: recompute every option, payback and stress-test cell from the
// raw inputs, without the app's own code, and compare with what the engine produces.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { readStateFromHash } from "../lib/share.ts";
import { runStage1, OBJECTIVES } from "../lib/optimizer.ts";
import { runStage2 } from "../lib/robustness.ts";
import { buildPaybackSeries } from "../lib/cost-model.ts";
import { createExampleScenario, type Scenario } from "../lib/model.ts";

const url = readFileSync(new URL("../saved-sessions/2026-12-07-before-vehicle-removal.url", import.meta.url), "utf8").trim();
const userScenario = readStateFromHash(url.slice(url.indexOf("#")))!.scenario;
const near = (a: number, b: number, msg: string) => assert.ok(Math.abs(a - b) < 1e-6, `${msg}: ${a} vs ${b}`);

// ---- independent model, written from the definitions only ----
function evaluate(s: Scenario, merged: string[], fi = 0, ft = 0) {
  const scale = (v: number, f: number) => v * (1 + 0.1 * f); // ±10% band, linear
  let prog = 0, country = 0, trans = 0, people = 0, days = 0;
  for (const c of s.categories) {
    const m = c.canIntegrate && merged.includes(c.id);
    if (m) {
      const ic = scale(c.integratedCost, fi);
      trans += scale(c.transitionCost, ft);
      if (c.governmentFunded) country += ic;
      else { prog += ic; people += c.integratedResourceDraw.staffHours; days += c.integratedResourceDraw.fieldDays; }
    } else {
      for (const e of Object.values(c.perProgram)) {
        prog += e.standaloneCost; people += e.resourceDraw.staffHours; days += e.resourceDraw.fieldDays;
      }
    }
  }
  const ppy = s.period === "round" ? 2 : 1;
  const amort = s.constraints.amortizationYears * ppy;
  const horizon = s.constraints.horizonYears * ppy;
  const baseline = s.categories.reduce((t, c) => t + Object.values(c.perProgram).reduce((u, e) => u + e.standaloneCost, 0), 0);
  const total = prog + country;
  const progAnnualized = prog + (amort > 0 ? trans / amort : trans);
  const k = s.constraints;
  const feasible =
    !(k.resourceCeilings.staffHours > 0 && people > k.resourceCeilings.staffHours) &&
    !(k.resourceCeilings.fieldDays > 0 && days > k.resourceCeilings.fieldDays) &&
    !(k.fundingCeiling > 0 && progAnnualized > k.fundingCeiling);
  const saving = baseline - total;
  const payback = trans <= 0 && saving >= 0 ? 0 : saving > 0 ? trans / saving : null;
  return { prog, country, total, trans, people, days, progAnnualized, feasible, saving,
    net: saving * horizon - trans, payback, horizon, baseline };
}

function allSubsets(ids: string[]): string[][] {
  let out: string[][] = [[]];
  for (const id of ids) out = out.concat(out.map((x) => [...x, id]));
  return out;
}

function checkScenario(name: string, s: Scenario) {
  const ids = s.categories.filter((c) => c.canIntegrate).map((c) => c.id);
  const subsets = allSubsets(ids);

  for (const { id: obj } of OBJECTIVES) {
    test(`${name}: optimizer on ${obj} matches brute force`, () => {
      const out = runStage1(s, obj);
      const mine = subsets.map((m) => ({ m: [...m].sort(), r: evaluate(s, m) }));
      const feas = mine.filter((x) => x.r.feasible);
      assert.equal(out.feasibleCount, feas.length, "feasible count");
      assert.equal(out.infeasibleCount, subsets.length - feas.length, "excluded count");
      const val = (r: ReturnType<typeof evaluate>) =>
        obj === "cost" ? r.progAnnualized : obj === "staffHours" ? r.people : r.days;
      const merging = feas.filter((x) => x.m.length > 0);
      const sorted = [...merging].sort((a, b) => val(a.r) - val(b.r) || a.r.total + a.r.trans / 5 - (b.r.total + b.r.trans / 5));
      // No feasible merge beats the #1 finalist, and finalists come in order.
      const best = Math.min(...merging.map((x) => val(x.r)));
      assert.equal(val(evaluate(s, out.finalists[0].mergedCategoryIds)), best, "finalist #1 is optimal");
      for (let i = 1; i < out.finalists.length; i++)
        assert.ok(val(evaluate(s, out.finalists[i - 1].mergedCategoryIds)) <= val(evaluate(s, out.finalists[i].mergedCategoryIds)), "ordered");
      assert.equal(out.finalists.length, Math.min(3, merging.length));
      // Third-best value matches (ties allowed in which bundle).
      out.finalists.forEach((f, i) => near(val(evaluate(s, f.mergedCategoryIds)), val(sorted[i].r), `rank ${i + 1} value`));
      // Every figure on every finalist card.
      for (const f of out.finalists) {
        const r = evaluate(s, f.mergedCategoryIds);
        assert.ok(r.feasible, "finalist is feasible");
        near(f.result.programAnnualizedCost, r.progAnnualized, "annualized cost");
        near(f.result.programAnnualCost, r.prog, "program cost");
        near(f.result.countryAnnualCost, r.country, "country cost");
        near(f.result.transitionCost, r.trans, "transition");
        near(f.annualSavingsVsBaseline, r.saving, "annual saving");
        near(f.netSavingsOverHorizon, r.net, "net over horizon");
        assert.equal(f.paybackYears === null, r.payback === null);
        if (r.payback !== null) near(f.paybackYears!, r.payback, "payback");
        near(f.result.programResourceUsage.staffHours, r.people, "people");
        near(f.result.programResourceUsage.fieldDays, r.days, "days");
      }
    });
  }

  test(`${name}: payback chart crosses where the cumulative costs actually cross`, () => {
    for (const f of runStage1(s, "cost").ranked) {
      const r = evaluate(s, f.mergedCategoryIds);
      const ser = buildPaybackSeries(r.baseline, r.total, r.trans, r.horizon);
      for (const p of ser.points) {
        near(p.statusQuo, r.baseline * p.year, "status quo line");
        near(p.integrated, r.trans + r.total * p.year, "integrated line");
      }
      // First whole year by which integration is no more expensive.
      const firstYear = ser.points.find((p) => p.year > 0 && p.integrated <= p.statusQuo + 1e-6)?.year ?? null;
      if (r.trans === 0 && r.saving >= 0) continue;
      assert.equal(ser.crossoverYear, firstYear, `crossover for ${f.id}`);
    }
  });

  test(`${name}: stress test grid matches recomputation`, () => {
    const st1 = runStage1(s, "cost");
    const st2 = runStage2(s, st1.finalists);
    const fr = [-1, -0.5, 0, 0.5, 1];
    const nets: Record<string, number[]> = {};
    for (const pb of st2.perBundle) {
      assert.equal(pb.cells.length, 25);
      nets[pb.bundle.id] = [];
      for (const fi of fr) for (const ft of fr) {
        const cell = pb.cells.find((c) => c.integratedFraction === fi && c.transitionFraction === ft)!;
        const r = evaluate(s, pb.bundle.mergedCategoryIds, fi, ft);
        near(cell.netSavings, r.net, `net ${pb.bundle.id} ${fi},${ft}`);
        near(cell.transitionCost, r.trans, "cell transition");
        assert.equal(cell.paybackYears === null, r.payback === null);
        if (r.payback !== null) near(cell.paybackYears!, r.payback, "cell payback");
        nets[pb.bundle.id].push(r.net);
      }
      const n = nets[pb.bundle.id];
      near(pb.summary.worstNetSavings, Math.min(...n), "worst");
      near(pb.summary.bestNetSavings, Math.max(...n), "best");
      near(pb.summary.centerNetSavings, evaluate(s, pb.bundle.mergedCategoryIds).net, "centre = point estimate");
      near(pb.summary.sharePositive, n.filter((x) => x > 0).length / 25, "share positive");
      // Worst case really is high integrated + high transition cost.
      near(pb.summary.worstNetSavings, evaluate(s, pb.bundle.mergedCategoryIds, 1, 1).net, "worst corner");
    }
    // Regret: biggest gap to the best finalist at the same cell.
    const ids = Object.keys(nets);
    const regret = Object.fromEntries(ids.map((id) => [id, Math.max(...nets[id].map((v, i) => Math.max(...ids.map((o) => nets[o][i])) - v))]));
    for (const pb of st2.perBundle) near(pb.worstShortfall.amount, regret[pb.bundle.id], "worst shortfall");
    if (ids.length) {
      const minR = Math.min(...Object.values(regret));
      near(regret[st2.recommendedBundleId!], minR, "recommended = least shortfall");
      const maxWorst = Math.max(...ids.map((id) => Math.min(...nets[id])));
      near(Math.min(...nets[st2.maximinBundleId!]), maxWorst, "maximin pick");
    }
  });
}

checkScenario("your session", userScenario);
checkScenario("your session by round", { ...userScenario, period: "round" });
checkScenario("example", createExampleScenario());
