/**
 * Principal Accelerator amortization.
 *
 * Convention (fixed-rate, monthly interest, no recast):
 * - Interest accrues once a month on the balance at the start of the month.
 * - The scheduled principal-and-interest payment is estimated from the entered
 *   balance and the remaining term, then held constant. Extra principal does
 *   not recast that payment.
 * - Monthly extra: applied with each installment, capped at remaining principal.
 * - Biweekly extra: 26 principal credits per year, posted on the monthly
 *   statement (2 credits in months 1–10 of each year, 3 in months 11 and 12).
 *   This is not an even monthly equivalent and not an exact calendar date.
 * - Annual extra: applied after the scheduled payment in months 12, 24, 36…
 *   (year-end). It is not divided across the year.
 * - One-time extra: applied to principal immediately, once, and capped at the
 *   outstanding principal. Total principal + interest includes that amount once.
 * - A seasoned loan uses the entered balance as the current balance. The
 *   modeled payment can differ from the original contractual payment.
 * Interest is accumulated at full precision and compared in cents by tests.
 */

export type PaymentFreq = "monthly" | "biweekly" | "annual" | "onetime";

export type AcceleratorInputs = {
  principal: number;
  rate: number;
  termYrs: number;
  paidYrs: number;
  extraAmt: number;
  freq: PaymentFreq;
};

export type YearPoint = {
  year: number;
  balance: number;
  totalInterest: number;
};

export type ScheduleResult = {
  months: number;
  totalInterest: number;
  payment: number;
  byYear: YearPoint[];
  extraApplied: number;
  lumpApplied: number;
};

export type ExtraPlan = {
  freq: PaymentFreq | "none";
  amount: number;
};

export type AcceleratorResult = {
  valid: boolean;
  base: ScheduleResult;
  accel: ScheduleResult;
  monthsSaved: number;
  intSaved: number;
  termMonths: number;
  paidClamped: number;
  elapsedYears: number;
  seasoned: boolean;
  totalCostBase: number;
  totalCostAccel: number;
};

const BALANCE_EPSILON = 0.005;
const MAX_TERM_MONTHS = 600;

function emptySchedule(): ScheduleResult {
  return {
    months: 0,
    totalInterest: 0,
    payment: 0,
    byYear: [],
    extraApplied: 0,
    lumpApplied: 0,
  };
}

function invalidResult(): AcceleratorResult {
  const empty = emptySchedule();
  return {
    valid: false,
    base: empty,
    accel: empty,
    monthsSaved: 0,
    intSaved: 0,
    termMonths: 0,
    paidClamped: 0,
    elapsedYears: 0,
    seasoned: false,
    totalCostBase: 0,
    totalCostAccel: 0,
  };
}

export function levelPayment(principal: number, annualRate: number, termMonths: number): number {
  if (!(principal > 0) || !(termMonths >= 1) || !Number.isFinite(annualRate) || annualRate < 0) return NaN;
  const r = annualRate / 100 / 12;
  if (r === 0) return principal / termMonths;
  const pow = Math.pow(1 + r, termMonths);
  if (!Number.isFinite(pow) || pow <= 1) return NaN;
  const payment = (principal * r * pow) / (pow - 1);
  return Number.isFinite(payment) && payment > 0 ? payment : NaN;
}

/** Credits of the stated extra amount posted in a 1-based month of the remaining term. */
export function extraCreditsForMonth(freq: PaymentFreq | "none", monthNumber: number): number {
  if (freq === "monthly") return 1;
  if (freq === "annual") return monthNumber % 12 === 0 ? 1 : 0;
  if (freq === "biweekly") {
    const monthInYear = ((monthNumber - 1) % 12) + 1;
    return monthInYear >= 11 ? 3 : 2;
  }
  return 0;
}

export function buildSchedule(
  principal: number,
  annualRate: number,
  termMonths: number,
  plan: ExtraPlan = { freq: "none", amount: 0 },
): ScheduleResult {
  if (
    !Number.isFinite(principal) ||
    principal <= 0 ||
    !Number.isFinite(annualRate) ||
    annualRate < 0 ||
    annualRate > 100 ||
    !Number.isFinite(termMonths) ||
    termMonths < 1
  ) {
    return emptySchedule();
  }

  const monthsCap = Math.min(Math.floor(termMonths), MAX_TERM_MONTHS);
  const payment = levelPayment(principal, annualRate, monthsCap);
  if (!Number.isFinite(payment)) return emptySchedule();

  const amount = Number.isFinite(plan.amount) && plan.amount > 0 ? plan.amount : 0;
  const lumpApplied = plan.freq === "onetime" ? Math.min(amount, principal) : 0;
  let bal = principal - lumpApplied;
  const r = annualRate / 100 / 12;
  let totalInt = 0;
  let month = 0;
  let extraApplied = 0;
  const byYear: YearPoint[] = [];

  if (bal <= BALANCE_EPSILON) {
    return { months: 0, totalInterest: 0, payment, byYear, extraApplied: 0, lumpApplied: principal };
  }

  while (bal > BALANCE_EPSILON && month < monthsCap) {
    const monthNumber = month + 1;
    const interest = bal * r;
    if (!Number.isFinite(interest)) break;
    totalInt += interest;

    let scheduledPrin = payment - interest;
    if (!Number.isFinite(scheduledPrin)) break;
    if (scheduledPrin < 0) {
      bal += -scheduledPrin;
      scheduledPrin = 0;
    }
    scheduledPrin = Math.min(scheduledPrin, bal);

    const room = Math.max(0, bal - scheduledPrin);
    const credits = plan.freq === "onetime" || plan.freq === "none" ? 0 : extraCreditsForMonth(plan.freq, monthNumber);
    const extra = Math.min(Math.max(0, amount * credits), room);
    bal = Math.max(0, bal - scheduledPrin - extra);
    extraApplied += extra;
    month += 1;

    if (month % 12 === 0 || bal <= BALANCE_EPSILON) {
      byYear.push({
        year: Math.ceil(month / 12),
        balance: bal <= BALANCE_EPSILON ? 0 : bal,
        totalInterest: totalInt,
      });
    }
    if (bal <= BALANCE_EPSILON) {
      bal = 0;
      break;
    }
  }

  return { months: month, totalInterest: totalInt, payment, byYear, extraApplied, lumpApplied };
}

export function runCalculation(inputs: AcceleratorInputs): AcceleratorResult {
  const principal = inputs.principal;
  const rate = inputs.rate;
  const termYrs = inputs.termYrs;
  const paidYrs = inputs.paidYrs;
  const extraAmt = inputs.extraAmt;

  if (!Number.isFinite(principal) || principal <= 0) return invalidResult();
  if (!Number.isFinite(rate) || rate < 0 || rate > 100) return invalidResult();
  if (!Number.isFinite(termYrs) || termYrs < 1 || termYrs > 50) return invalidResult();
  if (!Number.isFinite(paidYrs) || paidYrs < 0) return invalidResult();
  if (!Number.isFinite(extraAmt) || extraAmt < 0) return invalidResult();
  if (inputs.freq !== "monthly" && inputs.freq !== "biweekly" && inputs.freq !== "annual" && inputs.freq !== "onetime") {
    return invalidResult();
  }

  const paidClamped = Math.max(0, Math.min(Math.floor(paidYrs), Math.floor(termYrs) - 1));
  const termMonths = Math.max(12, (Math.floor(termYrs) - paidClamped) * 12);
  const plan: ExtraPlan =
    extraAmt > 0
      ? { freq: inputs.freq, amount: inputs.freq === "onetime" ? Math.min(extraAmt, principal) : extraAmt }
      : { freq: "none", amount: 0 };

  const base = buildSchedule(principal, rate, termMonths, { freq: "none", amount: 0 });
  const accel = buildSchedule(principal, rate, termMonths, plan);

  if (!Number.isFinite(base.totalInterest) || !Number.isFinite(accel.totalInterest) || !Number.isFinite(base.payment)) {
    return invalidResult();
  }

  const monthsSaved = Math.max(0, base.months - accel.months);
  const baseInterest = Math.round(base.totalInterest * 100) / 100;
  const accelInterest = Math.round(accel.totalInterest * 100) / 100;
  const intSaved = Math.max(0, baseInterest - accelInterest);

  return {
    valid: true,
    base,
    accel,
    monthsSaved,
    intSaved,
    termMonths,
    paidClamped,
    elapsedYears: paidClamped,
    seasoned: paidClamped > 0,
    totalCostBase: principal + baseInterest,
    totalCostAccel: principal + accelInterest,
  };
}

export function formatDuration(totalMonths: number, lang: "en" | "es"): string {
  const total = Number.isFinite(totalMonths) ? Math.max(0, Math.floor(totalMonths)) : 0;
  const years = Math.floor(total / 12);
  const months = total % 12;
  const es = lang === "es";
  if (years === 0 && months === 0) return es ? "Pagado" : "Paid off";
  const yearUnit = years === 1 ? (es ? "año" : "year") : es ? "años" : "years";
  const monthUnit = months === 1 ? (es ? "mes" : "month") : es ? "meses" : "months";
  if (years === 0) return `${months} ${monthUnit}`;
  if (months === 0) return `${years} ${yearUnit}`;
  return `${years} ${yearUnit} ${months} ${monthUnit}`;
}

export function fmtK(n: number): string {
  if (!Number.isFinite(n)) return "$0";
  const a = Math.abs(n);
  const sign = n < 0 ? "-" : "";
  if (a >= 1_000_000) return sign + "$" + (a / 1_000_000).toFixed(2) + "M";
  if (a >= 1000) return sign + "$" + (a / 1000).toFixed(1) + "k";
  return sign + "$" + Math.round(a);
}

export function fmt(n: number): string {
  if (!Number.isFinite(n)) return "$0.00";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(n);
}

export function chartYFmt(v: number): string {
  if (!Number.isFinite(v)) return "$0";
  const a = Math.abs(v);
  const sign = v < 0 ? "-" : "";
  if (a >= 1_000_000) return sign + "$" + (a / 1_000_000).toFixed(1).replace(/\.0$/, "") + "M";
  if (a >= 1000) return sign + "$" + Math.round(a / 1000) + "k";
  return sign + "$" + Math.round(a);
}

export function tooltipMoney(v: number): string {
  if (!Number.isFinite(v)) return "$0";
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(v);
}

export const defaultAcceleratorState = () => ({
  bal: 400000,
  rate: 6.75,
  term: 30,
  paid: 0,
  extra: 200,
  freq: "monthly" as PaymentFreq,
});
