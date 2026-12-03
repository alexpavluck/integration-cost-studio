import assert from "node:assert/strict";
import test from "node:test";
import { createExampleScenario } from "../lib/model.ts";
import {
  buildShareUrl,
  decodeState,
  encodeState,
  readStateFromHash,
  type SharedState,
} from "../lib/share.ts";

// Same URL-safe base64 the module uses, for crafting malformed-but-valid-base64
// payloads without reaching for `any`.
function b64url(obj: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(obj));
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

test("encode → decode round-trips a full scenario and objective", () => {
  const state: SharedState = {
    v: 2,
    scenario: createExampleScenario(),
    objective: "staffHours",
  };
  assert.deepEqual(decodeState(encodeState(state)), state);
});

test("survives unicode in program and category names", () => {
  const scenario = createExampleScenario();
  scenario.programs[0].name = "Programa Ñandú — 日本語";
  const decoded = decodeState(encodeState({ v: 1, scenario, objective: "cost" }));
  assert.equal(decoded?.scenario.programs[0].name, "Programa Ñandú — 日本語");
});

test("rejects malformed or non-scenario payloads instead of crashing", () => {
  assert.equal(decodeState("not valid base64 @@@"), null);
  assert.equal(decodeState(b64url({ v: 1 })), null); // no scenario
  assert.equal(decodeState(b64url({ v: 1, scenario: { programs: [] } })), null); // missing constraints
  assert.equal(readStateFromHash("#other=1"), null);
  assert.equal(readStateFromHash(""), null);
});

test("buildShareUrl and readStateFromHash compose", () => {
  const scenario = createExampleScenario();
  const url = buildShareUrl("https://example.dev", "/", {
    v: 1,
    scenario,
    objective: "cost",
  });
  const decoded = readStateFromHash(url.slice(url.indexOf("#")));
  assert.equal(decoded?.scenario.categories.length, scenario.categories.length);
});

test("a v1 link decodes with policy and plan both taken from shareable", () => {
  const scenario = createExampleScenario();
  const legacy = {
    v: 1,
    objective: "cost",
    scenario: {
      ...scenario,
      categories: scenario.categories.map(({ canIntegrate, plannedIntegration, ...rest }) => ({
        ...rest,
        shareable: canIntegrate,
      })),
    },
  };
  const encoded = encodeState(legacy as never);
  const decoded = decodeState(encoded);

  assert.ok(decoded, "a v1 payload must still decode");
  assert.equal(decoded!.v, 2);
  for (const category of decoded!.scenario.categories) {
    assert.equal(typeof category.canIntegrate, "boolean");
    assert.equal(category.plannedIntegration, category.canIntegrate);
  }
});

test("a v2 link round-trips both flags independently", () => {
  const scenario = createExampleScenario();
  scenario.categories[0].plannedIntegration = !scenario.categories[0].plannedIntegration;
  const decoded = decodeState(encodeState({ v: 2, scenario, objective: "cost" }));
  assert.deepEqual(
    decoded!.scenario.categories.map((c) => [c.canIntegrate, c.plannedIntegration]),
    scenario.categories.map((c) => [c.canIntegrate, c.plannedIntegration]),
  );
});

test("the round/year basis round-trips, and a link without one reads as per year", () => {
  const scenario = createExampleScenario();
  const byRound = decodeState(encodeState({ v: 2, objective: "cost", scenario: { ...scenario, period: "round" } }));
  assert.equal(byRound?.scenario.period, "round");
  const legacy = { ...scenario };
  delete legacy.period;
  const old = decodeState(encodeState({ v: 2, objective: "cost", scenario: legacy }));
  assert.equal(old?.scenario.period, "year");
});

test("a pre-v2 link's cost ranges keep their point estimates", () => {
  const scenario = createExampleScenario();
  const legacy = {
    ...scenario,
    categories: scenario.categories.map((c) => ({
      ...c,
      integratedCost: { low: c.integratedCost - 1, point: c.integratedCost, high: c.integratedCost + 1 },
      transitionCost: { low: c.transitionCost - 1, point: c.transitionCost, high: c.transitionCost + 1 },
    })),
  };
  const decoded = decodeState(encodeState({ v: 2, objective: "cost", scenario: legacy as never }));
  assert.deepEqual(
    decoded?.scenario.categories.map((c) => [c.integratedCost, c.transitionCost]),
    scenario.categories.map((c) => [c.integratedCost, c.transitionCost]),
  );
});
