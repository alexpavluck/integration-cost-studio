// Backend-free share links. The entire scenario (plus the chosen objective) is
// encoded into the URL hash as URL-safe base64, so a link fully captures a
// user's inputs — no login, no server, no storage. Anyone who opens the link
// gets the exact same inputs loaded client-side.

import type { Scenario } from "./model.ts";
import { OBJECTIVES, type Objective } from "./optimizer.ts";
import { PERIODS } from "./period.ts";

export type SharedState = { v: 2; scenario: Scenario; objective: Objective };

const HASH_PREFIX = "#s=";

type LegacyCategory = {
  shareable?: boolean;
  canIntegrate?: boolean;
  integratedCost?: unknown;
  transitionCost?: unknown;
};

/**
 * Before v2 the integrated and transition costs were low/point/high ranges;
 * each is now a single estimate with a derived ±10% band, so an old link keeps
 * its points.
 */
function pointOf(value: unknown): unknown {
  const range = value as { point?: unknown } | undefined;
  return range && typeof range === "object" && typeof range.point === "number"
    ? range.point
    : value;
}

function migrateCostRanges<T extends LegacyCategory>(category: T): T {
  return {
    ...category,
    integratedCost: pointOf(category.integratedCost),
    transitionCost: pointOf(category.transitionCost),
  };
}

/**
 * v1 stored a single `shareable` flag meaning "may merge"; it becomes
 * `canIntegrate`. A genuine v1 link always carried `shareable`, so a missing
 * value only shows up on truncated or hand-edited input — default it to `false`
 * (not integrable) rather than `true`, since `canIntegrate` is a safety policy
 * flag and under-merging is the safe direction to fail in.
 *
 * Links made before the plan was removed also carry `plannedIntegration` (the
 * old "In my plan" tick); nothing reads it now, so it is dropped.
 */
function migrateCategory(category: LegacyCategory & Record<string, unknown>) {
  const rest = { ...category };
  delete rest.shareable;
  delete rest.plannedIntegration;
  if (typeof category.canIntegrate === "boolean") return rest;
  return { ...rest, canIntegrate: category.shareable === true };
}

/**
 * Vehicles used to be a resource type; it was removed. Older links still carry
 * `vehicleDays` in every draw and in the ceilings, so it is dropped on load.
 */
function dropVehicles<T>(draw: T): T {
  if (!draw || typeof draw !== "object") return draw;
  const rest = { ...(draw as Record<string, unknown>) };
  delete rest.vehicleDays;
  return rest as T;
}

function migrateVehicles(category: Record<string, unknown>) {
  const perProgram = category.perProgram as Record<string, Record<string, unknown>> | undefined;
  return {
    ...category,
    integratedResourceDraw: dropVehicles(category.integratedResourceDraw),
    perProgram: perProgram
      ? Object.fromEntries(
          Object.entries(perProgram).map(([id, entry]) => [
            id,
            { ...entry, resourceDraw: dropVehicles(entry.resourceDraw) },
          ]),
        )
      : perProgram,
  };
}

/** JSON → UTF-8 bytes → URL-safe base64 (no padding). */
export function encodeState(state: SharedState): string {
  const json = JSON.stringify(state);
  const bytes = new TextEncoder().encode(json);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/** Reverse of encodeState; returns null on anything malformed. */
export function decodeState(encoded: string): SharedState | null {
  try {
    const b64 = encoded.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(b64);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    if (!isSharedState(parsed)) return null;
    const constraints = parsed.scenario.constraints as Record<string, unknown>;
    return {
      v: 2,
      // A link saved while minimizing vehicles falls back to cost.
      objective: OBJECTIVES.some((o) => o.id === parsed.objective) ? parsed.objective : "cost",
      scenario: {
        ...parsed.scenario,
        constraints: {
          ...constraints,
          resourceCeilings: dropVehicles(constraints.resourceCeilings),
        },
        // Links made before v2 carry no period; they were always per year.
        period: PERIODS.some((p) => p.id === parsed.scenario.period)
          ? parsed.scenario.period
          : "year",
        categories: parsed.scenario.categories.map((c) =>
          migrateVehicles(migrateCostRanges(migrateCategory(c))),
        ),
      },
    } as SharedState;
  } catch {
    return null;
  }
}

/** Structural guard so a truncated or stale link is ignored, not crashed on. */
function isSharedState(value: unknown): value is {
  v: number;
  scenario: { categories: Record<string, unknown>[] } & Record<string, unknown>;
  objective: Objective;
} {
  if (!value || typeof value !== "object") return false;
  const scenario = (value as { scenario?: unknown }).scenario as
    | Record<string, unknown>
    | undefined;
  if (!scenario) return false;
  const constraints = scenario.constraints as Record<string, unknown> | undefined;
  return (
    Array.isArray(scenario.programs) &&
    Array.isArray(scenario.categories) &&
    !!constraints &&
    typeof constraints.fundingCeiling === "number" &&
    !!constraints.resourceCeilings
  );
}

/** Parse a scenario from a URL hash string, or null if absent/invalid. */
export function readStateFromHash(hash: string): SharedState | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  return decodeState(hash.slice(HASH_PREFIX.length));
}

/** Build an absolute shareable URL for the given state. */
export function buildShareUrl(
  origin: string,
  pathname: string,
  state: SharedState,
): string {
  return `${origin}${pathname}${HASH_PREFIX}${encodeState(state)}`;
}
