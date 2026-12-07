import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  cliffShowsPercent,
  defaultHelocInputs,
  displayCents,
  fmt,
  interestOnlyPmt,
  piPmt,
  runCalculation,
  totalInterest,
  type HelocResult,
  type HelocInputs,
} from "../src/hooks/useHelocMath.ts";

const cents = (actual: number, expected: number, context: string) => {
  assert.ok(Number.isFinite(actual), `${context} is not finite: ${actual}`);
  assert.ok(Math.abs(actual - expected) < 0.01, `${context}: ${actual} != ${expected}`);
};

const benchmark = (over: Partial<HelocInputs> = {}): HelocInputs => ({
  ...defaultHelocInputs(),
  ...over,
});

test("benchmark fully drawn HELOC matches unrounded amortization", () => {
  const result = runCalculation(benchmark());
  assert.equal(result.valid, true);
  assert.equal(result.exceedsLimit, false);
  cents(result.maxLine, 162000, "modeled line");
  cents(result.equityRemaining, 165000, "equity remaining");
  cents(result.equity, 240000, "current equity");
  cents(result.ioPmt, 500, "draw payment");
  cents(result.piPmtVal, 627.3300517450997, "unrounded repayment");
  assert.equal(displayCents(result.piPmtVal), 627.33);
  assert.notEqual(result.piPmtVal, Math.round(result.piPmtVal));
  cents(result.totalInt, 135559.21241882394, "unrounded interest");
  assert.equal(displayCents(result.totalInt), 135559.21);
  assert.equal(fmt(result.ioPmt), "$500");
  assert.equal(fmt(result.piPmtVal), "$627.33");
  assert.equal(fmt(result.totalInt), "$135,559.21");
  assert.equal(fmt(result.maxLine), "$162,000");
  assert.equal(fmt(result.equityRemaining), "$165,000");
  cents(result.cltvAfter, 68.26923076923077, "cltv after draw");
  assert.equal(result.schedule.length, 360);
  assert.equal(result.schedule[119].inDraw, true);
  assert.equal(result.schedule[119].helBal, 75000);
  assert.equal(result.schedule[120].inDraw, false);
  assert.ok(result.schedule[120].helBal < 75000);
  assert.ok(result.schedule.every((row) => row.helBal >= 0 && row.equity >= 0));
  assert.ok(result.schedule[359].helBal < 0.01);
  assert.equal(result.actualDraw, 75000);
});

test("rate stress uses the entered rate minus 1.5 and plus 2 points", () => {
  const result = runCalculation(benchmark());
  assert.equal(result.scenarios.down.rate, 6.5);
  assert.equal(result.scenarios.up.rate, 10);
  cents(result.scenarios.down.io, 406.25, "6.5% draw payment");
  assert.equal(displayCents(result.scenarios.down.pi), 559.18);
  assert.equal(fmt(result.scenarios.down.io), "$406.25");
  assert.equal(fmt(result.scenarios.down.pi), "$559.18");
  cents(result.scenarios.up.io, 625, "10% draw payment");
  assert.equal(displayCents(result.scenarios.up.pi), 723.77);
  assert.equal(fmt(result.scenarios.up.io), "$625");
  assert.equal(fmt(result.scenarios.up.pi), "$723.77");
  assert.equal(fmt(result.rateRiskAmount), "$96.44");
});

test("a draw above the modeled line is identified and is not the amount amortized", () => {
  const over = runCalculation(benchmark({ draw: 200000 }));
  assert.equal(over.valid, true);
  assert.equal(over.exceedsLimit, true);
  assert.equal(over.requestedDraw, 200000);
  cents(over.actualDraw, 162000, "modeled amount");
  cents(over.maxLine, 162000, "line");
  cents(over.totalInt, totalInterest(162000, 8, 10, 20), "interest on the line");
  assert.notEqual(displayCents(over.totalInt), displayCents(totalInterest(200000, 8, 10, 20)));
  assert.equal(over.ioPmt, interestOnlyPmt(162000, 8));
  assert.equal(over.schedule[0].helBal, 162000);
});

function reconcile(result: HelocResult) {
  const r = result.rate / 100 / 12;
  let bal = result.actualDraw;
  let interest = 0;
  let principal = 0;
  for (const row of result.schedule) {
    if (row.inDraw) {
      interest += row.pmt;
      assert.ok(Math.abs(row.helBal - result.actualDraw) < 1e-6);
      assert.ok(Math.abs(row.pmt - result.ioPmt) < 1e-6);
    } else {
      const intP = bal * r;
      const prinP = row.pmt - intP;
      assert.ok(prinP <= bal + 1e-6, `principal ${prinP} exceeds balance ${bal}`);
      interest += intP;
      principal += prinP;
      bal -= prinP;
      assert.ok(Math.abs(bal - row.helBal) < 1e-4);
    }
  }
  assert.equal(result.schedule.at(-1)?.helBal, 0);
  assert.ok(Math.abs(bal) < 1e-6);
  assert.ok(Math.abs(interest - result.totalInt) < 0.01, `chart interest ${interest} vs total ${result.totalInt}`);
  assert.ok(Math.abs(principal - result.actualDraw) < 0.01, `principal ${principal}`);
}

test("$75,000 at 0% shows a dollar repayment change and a zero ending balance", () => {
  const zeroRate = runCalculation(benchmark({ rate: 0 }));
  assert.equal(zeroRate.valid, true);
  assert.equal(zeroRate.ioPmt, 0);
  assert.equal(fmt(zeroRate.ioPmt), "$0");
  assert.equal(zeroRate.piPmtVal, 312.5);
  assert.equal(fmt(zeroRate.piPmtVal), "$312.50");
  assert.equal(zeroRate.totalInt, 0);
  assert.equal(fmt(zeroRate.totalInt), "$0");
  assert.equal(zeroRate.cliffAmount, 312.5);
  assert.equal(cliffShowsPercent(zeroRate.ioPmt), false);
  assert.equal(zeroRate.schedule.at(-1)?.helBal, 0);
  assert.equal(zeroRate.schedule.at(-1)?.pmt, 312.5);
  const repay = zeroRate.schedule.filter((row) => !row.inDraw);
  assert.equal(repay.length, 240);
  cents(repay.reduce((sum, row) => sum + row.pmt, 0), 75000, "repayment principal");
  reconcile(zeroRate);
  reconcile(runCalculation(benchmark()));
});

test("zero rate, zero draw, and a mortgage above the hypothetical limit stay finite", () => {
  const zeroRate = runCalculation(benchmark({ rate: 0 }));
  assert.equal(zeroRate.valid, true);
  assert.equal(zeroRate.ioPmt, 0);
  cents(zeroRate.piPmtVal, 75000 / 240, "zero-rate principal");
  assert.equal(zeroRate.totalInt, 0);

  const zeroDraw = runCalculation(benchmark({ draw: 0 }));
  assert.equal(zeroDraw.valid, true);
  assert.equal(zeroDraw.exceedsLimit, false);
  assert.equal(zeroDraw.ioPmt, 0);
  assert.equal(zeroDraw.totalInt, 0);
  cents(zeroDraw.equityRemaining, 240000, "equity with no draw");

  const noRoom = runCalculation(benchmark({ mb: 500000, draw: 1000 }));
  assert.equal(noRoom.valid, true);
  assert.equal(noRoom.exceedsLimit, true);
  assert.equal(noRoom.maxLine, 0);
  assert.equal(noRoom.actualDraw, 0);
  assert.equal(noRoom.totalInt, 0);
  assert.equal(noRoom.schedule[0].helBal, 0);
});

test("invalid inputs hide the calculation instead of inventing a payoff", () => {
  const cases: Partial<HelocInputs>[] = [
    { hv: 0 },
    { hv: -1 },
    { hv: Number.NaN },
    { mb: -10 },
    { rate: -1 },
    { rate: Number.POSITIVE_INFINITY },
    { rate: 101 },
    { draw: -5 },
    { cltv: 0 },
    { cltv: 120 },
    { drawYrs: 0 },
    { repayYrs: 0 },
  ];
  for (const over of cases) {
    const result = runCalculation(benchmark(over));
    assert.equal(result.valid, false, JSON.stringify(over));
    assert.equal(result.schedule.length, 0);
    assert.equal(result.totalInt, 0);
    assert.equal(result.ioPmt, 0);
    assert.equal(result.piPmtVal, 0);
    assert.ok(Number.isFinite(result.maxLine));
  }
});

test("the credit tier does not change the hypothetical rate", () => {
  const low = runCalculation(benchmark({ credit: 640 }));
  const high = runCalculation(benchmark({ credit: 760 }));
  assert.equal(low.rate, 8);
  assert.equal(high.ioPmt, low.ioPmt);
  assert.equal(high.totalInt, low.totalInt);
  assert.equal(high.heRate, 8.5);
  assert.equal(high.cashRate, 9.5);
  assert.equal(piPmt(75000, 8, 240), high.piPmtVal);
});

test("comparison interest uses the stated hypothetical spreads and balances", () => {
  const result = runCalculation(benchmark());
  cents(result.hePmt, piPmt(75000, 8.5, 240), "home equity payment");
  cents(result.heTotalInt, result.hePmt * 240 - 75000, "home equity interest");
  cents(result.cashPmt, piPmt(355000, 9.5, 360), "cash-out payment");
  cents(result.cashTotalInt, result.cashPmt * 360 - 355000, "cash-out interest");
  assert.ok(result.cashTotalInt > result.totalInt);
});

test("English and Spanish HELOC copy stays in parity and drops categorical claims", () => {
  const en = readFileSync(new URL("../src/i18n/en.ts", import.meta.url), "utf8");
  const es = readFileSync(new URL("../src/i18n/es.ts", import.meta.url), "utf8");
  const keys = (source: string) =>
    [...source.matchAll(/"(tool\.heloc\.[^"]+)"\s*:/g)].map((match) => match[1]);
  assert.deepEqual(keys(en), keys(es));

  const lines = (source: string) =>
    source.split("\n").filter((line) => line.includes("tool.heloc.")).join("\n");
  const forbidden = /strong fit|excellent strategic fit|tax-deductible|tax deductible|likely tax-deductible|the right tool|cleanest financial|smartest uses|excelente opción|excelente uso estratégico|son deducibles|deducible de impuestos|probablemente es deducible|la herramienta correcta|usos más inteligentes|estrategicamente inteligente|estrategicamente inteligente/i;
  assert.equal(forbidden.test(lines(en)), false, lines(en).match(forbidden)?.[0]);
  assert.equal(forbidden.test(lines(es)), false, lines(es).match(forbidden)?.[0]);

  assert.match(en, /Interest may be deductible only if the proceeds qualify under applicable IRS rules, subject to itemization and limits/);
  assert.match(es, /El interés puede ser deducible solo si los fondos califican según las reglas aplicables del IRS, con sujeción a la deducción detallada y a los límites/);
  assert.match(en, /consult a tax advisor/i);
  assert.match(es, /consulte a un asesor fiscal/i);
  assert.match(en, /you could lose the home/i);
  assert.match(es, /podría perder la vivienda/i);
  assert.match(en, /does not establish qualification or a loan offer/i);
  assert.match(es, /No establece calificación ni es una oferta de préstamo/);
  assert.match(en, /These results model \{modeled\}/);
  assert.match(es, /Estos resultados modelan \{modeled\}/);
  assert.match(en, /hypothetical fixed rate 0\.50 percentage points higher/);
  assert.match(en, /hypothetical fixed rate 1\.50 percentage points higher/);
  assert.match(es, /tasa fija hipotética 0\.50 puntos/);
  assert.match(es, /tasa fija hipotética 1\.50 puntos/);
  assert.match(en, /not an approved credit line/i);
  assert.match(es, /no es una línea de crédito aprobada/i);
  assert.match(en, /Line-limit CLTV/);
  assert.match(en, /After-draw CLTV is \{after\}/);
  assert.match(es, /CLTV del límite de línea/);
  assert.match(es, /El CLTV tras el retiro es \{after\}/);
  assert.match(en, /Both the property value and the first-mortgage balance are held constant/);
  assert.match(es, /Tanto el valor de la propiedad como el saldo de la primera hipoteca se mantienen constantes/);
  assert.match(en, /incremental modeled draw of \{incremental\}/);
  assert.match(en, /replacement balance of \{replacement\}/);
  assert.match(es, /retiro incremental modelado de \{incremental\}/);
  assert.match(es, /saldo de reemplazo de \{replacement\}/);
  assert.match(en, /Lowest overall cost cannot be determined without the existing first-mortgage terms, fees, and a comparable timeframe/);
  assert.match(es, /El costo total más bajo no se puede determinar sin los términos de la primera hipoteca existente, los cargos y un plazo comparable/);
  assert.equal(/highlighted border|borde resaltado|lower modeled interest|interés modelado más bajo/i.test(lines(en) + lines(es)), false);
  assert.equal(/\{pct\}/.test(lines(en).split("cliff.bodyDollar")[1]?.split("\n")[0] ?? ""), false);
  assert.equal(/\{pct\}|0%/.test(
    (lines(en).match(/"tool\.heloc\.cliff\.bodyDollar": "([^"]+)"/)?.[1] ?? "") +
    (lines(es).match(/"tool\.heloc\.cliff\.bodyDollar": "([^"]+)"/)?.[1] ?? ""),
  ), false);

  const comparison = readFileSync(new URL("../src/components/tools/heloc/HelocComparison.tsx", import.meta.url), "utf8");
  assert.equal(comparison.includes("#27500A"), false);
  assert.equal(comparison.includes("#A32D2D"), false);
  assert.equal(comparison.includes("border-2"), false);
  assert.equal(comparison.includes("helocWins"), false);
});
