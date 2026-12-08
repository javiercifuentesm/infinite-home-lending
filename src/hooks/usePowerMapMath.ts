import { MARKETS, type MarketRecord } from "../data/mdcvaMarkets";
import { monthlyPI } from "../lib/mortgage";

/** 2026 approximate rate tiers by FICO score */
export const RATE_TABLE: Record<number, number> = {
  580: 8.375,
  620: 7.875,
  640: 7.5,
  660: 7.25,
  680: 7.0,
  700: 6.875,
  720: 6.75,
  740: 6.5,
};

export function getRate(creditScore: number): number {
  const keys = Object.keys(RATE_TABLE)
    .map(Number)
    .sort((a, b) => b - a);
  for (const k of keys) {
    if (creditScore >= k) return RATE_TABLE[k]!;
  }
  return 8.375;
}

/** Illustrative, editable planning assumptions, not lender eligibility rules. */
export const DEFAULT_POWER_ASSUMPTIONS = {
  dtiPct: 43, downPct: 5, closingPct: 3,
  taxPct: 1.25, insurancePct: 0.35, mortgageInsurancePct: 0.8, monthlyHOA: 0,
};
export type PowerAssumptions = typeof DEFAULT_POWER_ASSUMPTIONS;

export function modeledBuyingPower(
  annualIncome: number, monthlyDebts: number, annualRate: number,
  cashAvailable: number, a: PowerAssumptions = DEFAULT_POWER_ASSUMPTIONS,
) {
  const down = a.downPct / 100;
  const paymentBudget = Math.max(0, annualIncome / 12 * a.dtiPct / 100 - monthlyDebts);
  const perDollar = monthlyPI(1 - down, annualRate, 360) +
    (a.taxPct + a.insurancePct) / 1200 +
    (1 - down) * a.mortgageInsurancePct / 1200;
  const incomeLimit = Math.max(0, (paymentBudget - a.monthlyHOA) / perDollar);
  const cashRatio = (a.downPct + a.closingPct) / 100;
  const cashLimit = cashRatio > 0 ? Math.max(0, cashAvailable) / cashRatio : Infinity;
  const price = Math.floor(Math.min(incomeLimit, cashLimit));
  const loan = price * (1 - down);
  return { price, loan, incomeLimit, cashLimit, paymentBudget,
    payment: monthlyPI(loan, annualRate, 360) + price * (a.taxPct + a.insurancePct) / 1200 +
      loan * a.mortgageInsurancePct / 1200 + a.monthlyHOA,
    cashRequired: price * cashRatio };
}

export const ACCESSIBILITY_BUFFER = 1.05;

export type MarketStatus = "locked" | "unlocked" | "improved";

export function getMarketStatus(
  currentPower: number,
  improvedPower: number,
  marketPrice: number,
): MarketStatus {
  const threshold = marketPrice * ACCESSIBILITY_BUFFER;
  if (currentPower >= threshold) return "unlocked";
  if (improvedPower >= threshold) return "improved";
  return "locked";
}

export type PowerMapInputs = {
  income: number;
  debts: number;
  scoreBase: number;
  savings: number;
  savingsRate: number;
  creditImp: number;
  debtPayoff: number;
  savingsBoost: number;
  incomeGrowth: number;
  assumptions?: PowerAssumptions;
};

export function runCalculation(inputs: PowerMapInputs) {
  const { income, debts, scoreBase, savings, savingsRate, creditImp, debtPayoff, savingsBoost, incomeGrowth } = inputs;

  const assumptions = inputs.assumptions ?? DEFAULT_POWER_ASSUMPTIONS;
  const baseRate = getRate(scoreBase);
  const current = modeledBuyingPower(income, debts, baseRate, savings, assumptions);
  const currentLoan = current.loan;
  const currentPrice = current.price;

  const impScore = Math.min(760, scoreBase + creditImp);
  const impRate = getRate(impScore);
  const impDebts = Math.max(0, debts - debtPayoff);
  const impIncome = income + incomeGrowth;
  const totalMonthlySavings = savingsRate + savingsBoost;
  const q90Savings = Math.round(savings + totalMonthlySavings * 3);
  const m6Savings = Math.round(savings + totalMonthlySavings * 6);
  const m12Savings = Math.round(savings + totalMonthlySavings * 12);
  const improved = modeledBuyingPower(impIncome, impDebts, impRate, m12Savings, assumptions);
  const impLoan = improved.loan;
  const improvedPrice = improved.price;
  const powerGain = improvedPrice - currentPrice;

  function priceAtPct(pct: number, available: number): number {
    const score = Math.min(760, scoreBase + Math.round(creditImp * pct));
    const adjustedDebts = Math.max(0, debts - Math.round(debtPayoff * pct));
    return modeledBuyingPower(income + Math.round(incomeGrowth * pct), adjustedDebts,
      getRate(score), available, assumptions).price;
  }

  const q90Price = priceAtPct(0.25, q90Savings);
  const m6Price = priceAtPct(0.5, m6Savings);
  const m12Price = improvedPrice;
  const creditImpactPrice = modeledBuyingPower(income, debts, impRate, savings, assumptions).price - currentPrice;
  const debtImpactPrice = modeledBuyingPower(income, impDebts, baseRate, savings, assumptions).price - currentPrice;
  const incomeImpactPrice = modeledBuyingPower(impIncome, debts, baseRate, savings, assumptions).price - currentPrice;
  const savingsImpactPrice = modeledBuyingPower(income, debts, baseRate, m12Savings, assumptions).price - currentPrice;

  const marketsWithStatus = MARKETS.map((m: MarketRecord) => ({
    ...m,
    status: getMarketStatus(currentPrice, improvedPrice, m.price),
  }));

  const unlockedCount = marketsWithStatus.filter((m) => m.status === "unlocked").length;
  const improvedCount = marketsWithStatus.filter((m) => m.status === "improved").length;
  const lockedCount = marketsWithStatus.filter((m) => m.status === "locked").length;

  return {
    baseRate,
    current, improved, assumptions, savingsImpactPrice,
    currentLoan,
    currentPrice,
    impScore,
    impRate,
    impDebts,
    impIncome,
    impLoan,
    improvedPrice,
    powerGain,
    q90Price,
    m6Price,
    m12Price,
    q90Savings,
    m6Savings,
    m12Savings,
    totalMonthlySavings,
    creditImpactPrice: Math.max(0, creditImpactPrice),
    debtImpactPrice: Math.max(0, debtImpactPrice),
    incomeImpactPrice: Math.max(0, incomeImpactPrice),
    marketsWithStatus,
    unlockedCount,
    improvedCount,
    lockedCount,
    income,
    debts,
    scoreBase,
    savings,
    savingsRate,
    creditImp,
    debtPayoff,
    savingsBoost,
    incomeGrowth,
  };
}

export type PowerMapResults = ReturnType<typeof runCalculation>;

export function fmtK(n: number): string {
  const sign = n < 0 ? "−" : "";
  return sign + "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
}

export function fmt(n: number): string {
  return "$" + Math.round(Math.abs(n)).toLocaleString("en-US");
}
