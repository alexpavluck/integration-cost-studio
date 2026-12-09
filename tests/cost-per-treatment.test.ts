import assert from "node:assert/strict";
import test from "node:test";
import { costPerTreatment } from "../lib/cost-per-treatment.ts";
import { createBlankScenario, createExampleScenario, type Scenario } from "../lib/model.ts";

const draw = { staffHours: 0, fieldDays: 0 };

function makeScenario(): Scenario {
  return {
    programs: [
      { id: "p1", name: "One", targetPopulation: 1000 },
      { id: "p2", name: "Two", targetPopulation: 500 },
    ],
    integratedTargetPopulation: 1200,
    categories: [
      {
        id: "a",
        name: "A",
        canIntegrate: true,
        governmentFunded: true,
        perProgram: {
          p1: { standaloneCost: 100, resourceDraw: draw },
          p2: { standaloneCost: 80, resourceDraw: draw },
        },
        integratedCost: 150,
        transitionCost: 999,
        integratedResourceDraw: draw,
      },
      {
        id: "b",
        name: "B",
        canIntegrate: false,
        governmentFunded: false,
        perProgram: {
          p1: { standaloneCost: 50, resourceDraw: draw },
          p2: { standaloneCost: 40, resourceDraw: draw },
        },
        integratedCost: 0,
        transitionCost: 0,
        integratedResourceDraw: draw,
      },
    ],
    constraints: {
      resourceCeilings: draw,
      fundingCeiling: 0,
      amortizationYears: 5,
      horizonYears: 5,
    },
  };
}

test("programs divide their own standalone costs by their own population", () => {
  const result = costPerTreatment(makeScenario(), ["a"]);
  assert.equal(result.programs[0].cost, 150);
  assert.equal(result.programs[0].perTreatment, 0.15);
  assert.equal(result.programs[1].cost, 120);
  assert.equal(result.programs[1].perTreatment, 0.24);
});

test("integrated uses merged cost (incl. government funded), standalone for the rest, no transition", () => {
  const result = costPerTreatment(makeScenario(), ["a"]);
  // 150 merged + (50 + 40) separate
  assert.equal(result.integrated.cost, 240);
  assert.equal(result.integrated.perTreatment, 0.2);
});

test("a non-integrable component stays standalone even if selected", () => {
  const result = costPerTreatment(makeScenario(), ["b"]);
  assert.equal(result.integrated.cost, 180 + 90);
});

test("excluded components drop out of every figure", () => {
  const scenario = makeScenario();
  scenario.categories[1].excludeFromCostPerTreatment = true;
  const result = costPerTreatment(scenario, ["a"]);
  assert.equal(result.programs[0].cost, 100);
  assert.equal(result.integrated.cost, 150);
  assert.deepEqual(result.excluded, ["B"]);
});

test("missing or zero populations give no figure instead of Infinity", () => {
  const blank = costPerTreatment(createBlankScenario(), []);
  assert.equal(blank.integrated.perTreatment, null);
  assert.ok(blank.programs.every((p) => p.perTreatment === null));

  const legacy = makeScenario();
  delete legacy.integratedTargetPopulation;
  delete legacy.programs[0].targetPopulation;
  const result = costPerTreatment(legacy, []);
  assert.equal(result.integrated.perTreatment, null);
  assert.equal(result.programs[0].perTreatment, null);
});

test("the example scenario yields finite figures", () => {
  const result = costPerTreatment(createExampleScenario(), ["training"]);
  assert.ok(result.programs.every((p) => p.perTreatment !== null && p.perTreatment > 0));
  assert.ok(result.integrated.perTreatment !== null && result.integrated.perTreatment > 0);
});
