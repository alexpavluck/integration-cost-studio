import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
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

test("a v1 link decodes with canIntegrate taken from shareable", () => {
  const scenario = createExampleScenario();
  const legacy = {
    v: 1,
    objective: "cost",
    scenario: {
      ...scenario,
      categories: scenario.categories.map(({ canIntegrate, ...rest }) => ({
        ...rest,
        shareable: canIntegrate,
      })),
    },
  };
  const encoded = encodeState(legacy as never);
  const decoded = decodeState(encoded);

  assert.ok(decoded, "a v1 payload must still decode");
  assert.equal(decoded!.v, 2);
  assert.deepEqual(
    decoded!.scenario.categories.map((c) => c.canIntegrate),
    scenario.categories.map((c) => c.canIntegrate),
  );
  for (const category of decoded!.scenario.categories) {
    assert.ok(!("shareable" in category));
  }
});

test("a link that still carries the old In my plan tick loads without it", () => {
  const scenario = createExampleScenario();
  const old = {
    ...scenario,
    categories: scenario.categories.map((c) => ({ ...c, plannedIntegration: true })),
  };
  const decoded = decodeState(encodeState({ v: 2, scenario: old as never, objective: "cost" }));
  assert.ok(decoded);
  for (const category of decoded!.scenario.categories) {
    assert.ok(!("plannedIntegration" in category));
  }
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

test("a link saved before vehicles were removed loads without them", () => {
  const url = readFileSync(
    new URL("../saved-sessions/2026-12-07-before-vehicle-removal.url", import.meta.url),
    "utf8",
  ).trim();
  const state = readStateFromHash(url.slice(url.indexOf("#")));
  assert.ok(state);
  const { scenario } = state;
  assert.ok(!JSON.stringify(scenario).includes("vehicleDays"));
  assert.deepEqual(scenario.constraints.resourceCeilings, { staffHours: 350, fieldDays: 270 });
  assert.equal(scenario.constraints.fundingCeiling, 1765000);
  const training = scenario.categories.find((c) => c.id === "training")!;
  assert.deepEqual(training.perProgram.mda.resourceDraw, { staffHours: 40, fieldDays: 15 });
  assert.deepEqual(training.integratedResourceDraw, { staffHours: 52, fieldDays: 30 });
  assert.equal(training.integratedCost, 210000);
  assert.equal(scenario.categories.length, 6);
});

test("a link that minimized vehicles falls back to cost", () => {
  const scenario = createExampleScenario();
  const encoded = encodeState({ v: 2, scenario, objective: "vehicleDays" as never });
  assert.equal(decodeState(encoded)?.objective, "cost");
});
