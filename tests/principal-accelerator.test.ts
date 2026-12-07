import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  buildSchedule,
  extraCreditsForMonth,
  formatDuration,
  runCalculation,
  type AcceleratorInputs,
} from "../src/hooks/useAcceleratorMath.ts";

const cents = (actual: number, expected: number, context: string) => {
  assert.ok(Number.isFinite(actual), `${context} is not finite: ${actual}`);
  assert.ok(Math.abs(actual - expected) < 0.01, `${context}: ${actual} != ${expected}`);
};

const loan = (over: Partial<AcceleratorInputs> = {}): AcceleratorInputs => ({
  principal: 400000,
  rate: 6.75,
  termYrs: 30,
  paidYrs: 0,
  extraAmt: 0,
  freq: "monthly",
  ...over,
});

test("A: $200 monthly extra matches independent amortization", () => {
  const result = runCalculation(loan({ extraAmt: 200, freq: "monthly" }));
  assert.equal(result.valid, true);
  cents(result.base.payment, 2594.39, "baseline P&I");
  cents(result.base.totalInterest, 533981.26, "baseline interest");
  cents(result.accel.totalInterest, 414869.43, "accelerated interest");
  cents(result.intSaved, 119111.83, "savings");
  assert.equal(result.accel.months, 292);
  assert.equal(result.monthsSaved, 68);
  assert.equal(formatDuration(result.accel.months, "en"), "24 years 4 months");
  assert.equal(formatDuration(result.monthsSaved, "en"), "5 years 8 months");
  assert.equal(formatDuration(result.accel.months, "es"), "24 años 4 meses");
  assert.equal(formatDuration(result.monthsSaved, "es"), "5 años 8 meses");
  cents(result.totalCostAccel, 400000 + 414869.43, "accelerated total");
  assert.ok(result.accel.extraApplied <= 400000);
  assert.ok(result.base.byYear.every((point) => point.balance >= 0));
  assert.ok(result.accel.byYear.every((point) => point.balance >= 0));
});

test("B: immediate lump sum is included once in total principal and interest", () => {
  const result = runCalculation(loan({ extraAmt: 10000, freq: "onetime" }));
  assert.equal(result.accel.months, 334);
  cents(result.accel.totalInterest, 474007.74, "lump interest");
  cents(result.totalCostAccel, 874007.74, "total including lump once");
  cents(result.intSaved, 59973.52, "savings agrees with rounded interest");
  assert.notEqual(Number(result.totalCostAccel.toFixed(2)), 884007.74);
  assert.equal(result.accel.lumpApplied, 10000);
  assert.equal(result.base.payment.toFixed(2), result.accel.payment.toFixed(2));
});

test("C: year-end annual extra is not the same result as spreading it monthly", () => {
  const annual = runCalculation(loan({ extraAmt: 2400, freq: "annual" }));
  const spread = runCalculation(loan({ extraAmt: 200, freq: "monthly" }));
  assert.equal(annual.accel.months, 294);
  cents(annual.intSaved, 114593.63, "year-end savings");
  assert.notEqual(annual.accel.months, spread.accel.months);
  assert.ok(Math.abs(annual.intSaved - spread.intSaved) > 1);
  const credits = Array.from({ length: 24 }, (_, i) => extraCreditsForMonth("annual", i + 1));
  assert.deepEqual(credits.filter((n) => n === 1).length, 2);
});

test("D: seasoned loan reports remaining term from today, not elapsed time", () => {
  const result = runCalculation(
    loan({ principal: 300000, paidYrs: 10, extraAmt: 200, freq: "monthly" }),
  );
  cents(result.base.payment, 2281.09, "modeled P&I");
  assert.equal(result.accel.months, 204);
  assert.equal(result.termMonths, 240);
  assert.equal(result.elapsedYears, 10);
  assert.equal(result.seasoned, true);
  cents(result.intSaved, 43264.42, "seasoned savings");
  assert.equal(formatDuration(result.accel.months, "en"), "17 years");
  assert.notEqual(formatDuration(result.elapsedYears * 12 + result.accel.months, "en"), "17 years");
});

test("biweekly extras use 26 statement credits a year and differ from a monthly equivalent", () => {
  const credits = Array.from({ length: 12 }, (_, i) => extraCreditsForMonth("biweekly", i + 1));
  assert.equal(credits.reduce((sum, n) => sum + n, 0), 26);
  assert.deepEqual(credits.slice(0, 10), Array(10).fill(2));
  assert.deepEqual(credits.slice(10), [3, 3]);

  const biweekly = runCalculation(loan({ extraAmt: 200, freq: "biweekly" }));
  const equivalent = runCalculation(loan({ extraAmt: (200 * 26) / 12, freq: "monthly" }));
  assert.equal(biweekly.valid, true);
  assert.ok(biweekly.accel.months < biweekly.base.months);
  assert.ok(Math.abs(biweekly.accel.totalInterest - equivalent.accel.totalInterest) > 1);
  assert.ok(biweekly.accel.byYear.every((point) => point.balance >= 0));
});

test("zero extra matches the baseline and zero rate charges no interest", () => {
  const same = runCalculation(loan({ extraAmt: 0, freq: "monthly" }));
  assert.equal(same.monthsSaved, 0);
  cents(same.intSaved, 0, "zero extra savings");
  assert.equal(same.accel.months, same.base.months);
  cents(same.accel.totalInterest, same.base.totalInterest, "zero extra interest");

  const free = runCalculation(loan({ rate: 0, extraAmt: 0 }));
  cents(free.base.payment, 400000 / 360, "zero-rate payment");
  cents(free.base.totalInterest, 0, "zero-rate interest");
  assert.equal(free.base.months, 360);

  const freeExtra = runCalculation(loan({ rate: 0, extraAmt: 200, freq: "monthly" }));
  assert.ok(freeExtra.accel.months < 360);
  cents(freeExtra.accel.totalInterest, 0, "zero-rate extra interest");
  cents(freeExtra.totalCostAccel, 400000, "zero-rate total");
});

test("invalid inputs and oversized extras stay finite and never go negative", () => {
  for (const bad of [
    loan({ principal: 0 }),
    loan({ principal: -400000 }),
    loan({ principal: Number.NaN }),
    loan({ rate: -1 }),
    loan({ rate: Number.POSITIVE_INFINITY }),
    loan({ termYrs: 0 }),
    loan({ paidYrs: -5 }),
    loan({ extraAmt: -200 }),
    loan({ extraAmt: Number.NaN }),
  ]) {
    const result = runCalculation(bad);
    assert.equal(result.valid, false);
    assert.equal(result.base.months, 0);
    assert.equal(result.accel.totalInterest, 0);
    assert.equal(result.intSaved, 0);
    assert.ok(Number.isFinite(result.totalCostAccel));
  }

  const payoff = runCalculation(loan({ extraAmt: 1_000_000, freq: "onetime" }));
  assert.equal(payoff.valid, true);
  assert.equal(payoff.accel.months, 0);
  cents(payoff.accel.totalInterest, 0, "oversized lump interest");
  assert.equal(payoff.accel.lumpApplied, 400000);
  cents(payoff.totalCostAccel, 400000, "oversized lump total");
  assert.ok(payoff.totalCostAccel < 400000 + 1_000_000);

  const hugeMonthly = runCalculation(loan({ extraAmt: 1_000_000, freq: "monthly" }));
  assert.equal(hugeMonthly.accel.months, 1);
  assert.ok(hugeMonthly.accel.extraApplied < 1_000_000);
  assert.ok(hugeMonthly.accel.extraApplied <= 400000);
  assert.ok(hugeMonthly.accel.byYear.every((point) => point.balance >= 0));
  cents(hugeMonthly.totalCostAccel, 400000 + hugeMonthly.accel.totalInterest, "huge monthly total");

  const paidBeyondTerm = runCalculation(loan({ paidYrs: 40, extraAmt: 200 }));
  assert.equal(paidBeyondTerm.valid, true);
  assert.equal(paidBeyondTerm.paidClamped, 29);
  assert.equal(paidBeyondTerm.termMonths, 12);
  assert.ok(paidBeyondTerm.accel.months <= 12);
});

test("duration formatting keeps years and months exact in both languages", () => {
  assert.equal(formatDuration(360, "en"), "30 years");
  assert.equal(formatDuration(12, "en"), "1 year");
  assert.equal(formatDuration(1, "en"), "1 month");
  assert.equal(formatDuration(0, "en"), "Paid off");
  assert.equal(formatDuration(13, "es"), "1 año 1 mes");
  assert.equal(formatDuration(0, "es"), "Pagado");
  assert.equal(formatDuration(Number.NaN, "en"), "Paid off");
});

test("English and Spanish accelerator copy stays in parity and drops guaranteed-return claims", () => {
  const en = readFileSync(new URL("../src/i18n/en.ts", import.meta.url), "utf8");
  const es = readFileSync(new URL("../src/i18n/es.ts", import.meta.url), "utf8");
  const keys = (source: string) =>
    [...source.matchAll(/"(tool\.accelerator\.[^"]+)"\s*:/g)].map((match) => match[1]);
  const enKeys = keys(en);
  const esKeys = keys(es);
  assert.deepEqual(enKeys, esKeys);

  const acceleratorLines = (source: string) =>
    source.split("\n").filter((line) => line.includes("tool.accelerator.")).join("\n");
  for (const text of [acceleratorLines(en), acceleratorLines(es)]) {
    assert.equal(/guaranteed|risk-free|garantizado|sin riesgo|retorno efectivo|spread monthly|distribuida mensualmente|monthly equivalent|equivalente mensual/i.test(text), false);
  }
  assert.match(en, /estimated cumulative interest savings/i);
  assert.match(es, /ahorro acumulado de intereses estimado/i);
  assert.match(en, /escrow, property taxes, insurance, and fees/i);
  assert.match(es, /impuestos sobre la propiedad, seguros y cargos/i);
  assert.match(en, /not spread across the months/i);
  assert.match(es, /no se reparte entre los meses/i);
});

test("schedule helper rejects a non-positive balance without looping", () => {
  const empty = buildSchedule(0, 6.75, 360, { freq: "monthly", amount: 200 });
  assert.equal(empty.months, 0);
  assert.equal(empty.totalInterest, 0);
  assert.equal(empty.payment, 0);
});
