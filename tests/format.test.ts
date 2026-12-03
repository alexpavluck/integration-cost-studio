import assert from "node:assert/strict";
import test from "node:test";
import {
  formatNumber,
  money,
  parseNumber,
  paybackLabel,
  signedMoney,
  toNonNegativeNumber,
} from "../lib/format.ts";
import { countOf, periodTerms } from "../lib/period.ts";

test("payback is expressed in whole years, rounded up", () => {
  // Annual activities only realize savings at each year-end, so payback can
  // never land part-way through a year — always round up.
  assert.equal(paybackLabel(null), "No payback");
  assert.equal(paybackLabel(0), "Immediate");
  assert.equal(paybackLabel(0.3), "1 year");
  assert.equal(paybackLabel(1), "1 year");
  assert.equal(paybackLabel(1.1), "2 years");
  assert.equal(paybackLabel(1.52), "2 years");
  assert.equal(paybackLabel(4), "4 years");
});

test("money renders actual values with no k suffix", () => {
  assert.equal(money(180000), "$180,000");
  assert.equal(money(0), "$0");
  assert.equal(money(999999), "$999,999");
});

test("compact collapses to $m only at a million", () => {
  assert.equal(money(999999, true), "$999,999");
  assert.equal(money(1000000, true), "$1m");
  assert.equal(money(2500000, true), "$2.5m");
});

test("signedMoney keeps a true minus sign", () => {
  assert.equal(signedMoney(180000), "+$180,000");
  assert.equal(signedMoney(-40000), "−$40,000");
});

test("payback reads in the scenario's period: rounds or years", () => {
  const round = periodTerms("round");
  assert.equal(paybackLabel(1.2, round), "2 rounds");
  assert.equal(paybackLabel(0.5, round), "1 round");
  assert.equal(paybackLabel(2.5), "3 years");
  assert.equal(countOf(5, periodTerms("year")), "5 years");
  assert.equal(periodTerms(undefined).per, "/yr");
});

test("inputs show thousands separators and read them back", () => {
  assert.equal(formatNumber(1765000), "1,765,000");
  assert.equal(formatNumber(52), "52");
  assert.equal(formatNumber(0.5), "0.5");
  assert.equal(parseNumber("1,765,000"), 1765000);
  assert.equal(parseNumber(" 12 000 "), 12000);
  assert.ok(Number.isNaN(parseNumber("")));
  assert.equal(toNonNegativeNumber("2,500", 7), 2500);
  assert.equal(toNonNegativeNumber("abc", 7), 7);
  assert.equal(toNonNegativeNumber("", 7), 7);
});
