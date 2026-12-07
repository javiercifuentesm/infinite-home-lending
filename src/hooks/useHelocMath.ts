/** Pure HELOC educational math — not a lender quote or a qualification. */

export type HelocInputs = {
  hv: number;
  mb: number;
  cltv: number;
  credit: number;
  draw: number;
  rate: number;
  drawYrs: number;
  repayYrs: number;
};

export type ScheduleRow = {
  mo: number;
  pmt: number;
  inDraw: boolean;
  helBal: number;
  equity: number;
};

export type HelocResult = {
  valid: boolean;
  exceedsLimit: boolean;
  equity: number;
  maxLine: number;
  /** Amount the schedule and payments use. Capped at the modeled line. */
  actualDraw: number;
  /** Amount the person entered, before the line cap. */
  requestedDraw: number;
  cltvAfter: number;
  equityRemaining: number;
  ioPmt: number;
  piPmtVal: number;
  totalInt: number;
  cliffAmount: number;
  cliffPct: number;
  scenarios: {
    down: { rate: number; io: number; pi: number };
    base: { rate: number; io: number; pi: number };
    up: { rate: number; io: number; pi: number };
  };
  rateRiskAmount: number;
  heRate: number;
  hePmt: number;
  heTotalInt: number;
  cashRate: number;
  cashPmt: number;
  cashTotalInt: number;
  /** Lower modeled interest under the stated assumptions. Not a recommendation. */
  helocWins: boolean;
  heWins: boolean;
  schedule: ScheduleRow[];
  totalMonths: number;
  drawYrs: number;
  repayYrs: number;
  rate: number;
  hv: number;
  mb: number;
  draw: number;
};

/** Illustrative only. The planner does not apply this margin to the rate you enter. */
export function rateMargin(creditScore: number): number {
  if (creditScore >= 760) return 0.5;
  if (creditScore >= 720) return 0.75;
  if (creditScore >= 680) return 1.0;
  return 1.5;
}

const HE_RATE_ADD = 0.5;
const CASH_RATE_ADD = 1.5;
const HE_MONTHS = 20 * 12;
const CASH_MONTHS = 30 * 12;

function finite(n: number): boolean {
  return typeof n === "number" && Number.isFinite(n);
}

export function interestOnlyPmt(balance: number, annualRate: number): number {
  if (!(balance > 0) || !(annualRate > 0)) return 0;
  return balance * (annualRate / 100 / 12);
}

export function piPmt(balance: number, annualRate: number, months: number): number {
  if (!(balance > 0) || !(months > 0)) return 0;
  const r = annualRate / 100 / 12;
  if (r === 0) return balance / months;
  const growth = Math.pow(1 + r, months);
  return (balance * r * growth) / (growth - 1);
}

export function totalInterest(balance: number, annualRate: number, drawYrs: number, repayYrs: number): number {
  const drawMonths = drawYrs * 12;
  const repayMonths = repayYrs * 12;
  const drawInt = interestOnlyPmt(balance, annualRate) * drawMonths;
  const repayPmt = piPmt(balance, annualRate, repayMonths);
  return drawInt + (repayPmt * repayMonths - balance);
}

/** Round only when presenting a figure. */
export function displayCents(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function fmt(n: number): string {
  const cents = displayCents(n);
  const whole = Math.abs(cents - Math.round(cents)) < 1e-9;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: whole ? 0 : 2,
  }).format(cents);
}

export function fmtK(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return "$" + (a / 1_000_000).toFixed(2) + "M";
  if (a >= 1000) return "$" + (a / 1000).toFixed(1) + "k";
  return "$" + Math.round(n);
}

export function chartYFmt(v: number): string {
  const a = Math.abs(v);
  if (a >= 1000) return "$" + Math.round(v / 1000) + "k";
  return "$" + Math.round(v);
}

export function fmtPct(n: number): string {
  if (!Number.isFinite(n)) return "0%";
  return `${displayCents(n).toFixed(2)}%`;
}

export function defaultHelocInputs(): HelocInputs {
  return {
    hv: 520000,
    mb: 280000,
    cltv: 85,
    credit: 720,
    draw: 75000,
    rate: 8.0,
    drawYrs: 10,
    repayYrs: 20,
  };
}

function emptyResult(inputs: HelocInputs): HelocResult {
  const zero = { rate: 0, io: 0, pi: 0 };
  return {
    valid: false,
    exceedsLimit: false,
    equity: 0,
    maxLine: 0,
    actualDraw: 0,
    requestedDraw: 0,
    cltvAfter: 0,
    equityRemaining: 0,
    ioPmt: 0,
    piPmtVal: 0,
    totalInt: 0,
    cliffAmount: 0,
    cliffPct: 0,
    scenarios: { down: zero, base: zero, up: zero },
    rateRiskAmount: 0,
    heRate: 0,
    hePmt: 0,
    heTotalInt: 0,
    cashRate: 0,
    cashPmt: 0,
    cashTotalInt: 0,
    helocWins: false,
    heWins: false,
    schedule: [],
    totalMonths: 0,
    drawYrs: inputs.drawYrs,
    repayYrs: inputs.repayYrs,
    rate: inputs.rate,
    hv: inputs.hv,
    mb: inputs.mb,
    draw: inputs.draw,
  };
}

function inputsValid(inputs: HelocInputs): boolean {
  const { hv, mb, cltv, credit, draw, rate, drawYrs, repayYrs } = inputs;
  return (
    finite(hv) && hv > 0 &&
    finite(mb) && mb >= 0 &&
    finite(cltv) && cltv > 0 && cltv <= 100 &&
    finite(credit) &&
    finite(draw) && draw >= 0 &&
    finite(rate) && rate >= 0 && rate <= 100 &&
    finite(drawYrs) && drawYrs >= 1 && drawYrs <= 40 &&
    finite(repayYrs) && repayYrs >= 1 && repayYrs <= 40
  );
}

export function runCalculation(inputs: HelocInputs & { cltvPct?: number }): HelocResult {
  if (!inputsValid(inputs)) return emptyResult(inputs);

  const cltvPct = inputs.cltvPct ?? inputs.cltv / 100;
  if (!finite(cltvPct) || cltvPct <= 0 || cltvPct > 1) return emptyResult(inputs);

  const { hv, mb, draw, rate, drawYrs, repayYrs } = inputs;
  const equity = Math.max(0, hv - mb);
  const maxLine = Math.max(0, hv * cltvPct - mb);
  const actualDraw = Math.min(draw, maxLine);
  const exceedsLimit = draw > maxLine + 0.005;
  const cltvAfter = ((mb + actualDraw) / hv) * 100;
  const equityRemaining = Math.max(0, hv - mb - actualDraw);

  const ioPmt = interestOnlyPmt(actualDraw, rate);
  const repayMonths = repayYrs * 12;
  const piPmtVal = piPmt(actualDraw, rate, repayMonths);
  const totalInt = totalInterest(actualDraw, rate, drawYrs, repayYrs);
  const cliffAmount = piPmtVal - ioPmt;
  const cliffPct = ioPmt > 0 ? (cliffAmount / ioPmt) * 100 : 0;

  const rateUp = Math.min(100, rate + 2);
  const rateDown = Math.max(0, rate - 1.5);
  const scenarios = {
    down: {
      rate: rateDown,
      io: interestOnlyPmt(actualDraw, rateDown),
      pi: piPmt(actualDraw, rateDown, repayMonths),
    },
    base: { rate, io: ioPmt, pi: piPmtVal },
    up: {
      rate: rateUp,
      io: interestOnlyPmt(actualDraw, rateUp),
      pi: piPmt(actualDraw, rateUp, repayMonths),
    },
  };
  const rateRiskAmount = scenarios.up.pi - piPmtVal;

  const heRate = rate + HE_RATE_ADD;
  const hePmt = piPmt(actualDraw, heRate, HE_MONTHS);
  const heTotalInt = hePmt * HE_MONTHS - actualDraw;

  const cashRate = rate + CASH_RATE_ADD;
  const cashBalance = mb + actualDraw;
  const cashPmt = piPmt(cashBalance, cashRate, CASH_MONTHS);
  const cashTotalInt = cashPmt * CASH_MONTHS - cashBalance;

  const helocWins = totalInt <= heTotalInt && totalInt <= cashTotalInt;
  const heWins = heTotalInt < totalInt && heTotalInt <= cashTotalInt;

  const drawMonths = drawYrs * 12;
  const totalMonths = drawMonths + repayMonths;
  const r = rate / 100 / 12;
  let helBal = actualDraw;
  const schedule: ScheduleRow[] = [];

  for (let mo = 1; mo <= totalMonths; mo++) {
    const inDraw = mo <= drawMonths;
    const pmt = inDraw ? ioPmt : piPmtVal;
    if (!inDraw && actualDraw > 0) {
      const intP = helBal * r;
      const prinP = pmt - intP;
      helBal = helBal - prinP;
      if (helBal < 0.005) helBal = 0;
    } else if (inDraw) {
      helBal = actualDraw;
    }
    schedule.push({
      mo,
      pmt,
      inDraw,
      helBal,
      equity: Math.max(0, hv - mb - helBal),
    });
  }

  return {
    valid: true,
    exceedsLimit,
    equity,
    maxLine,
    actualDraw,
    requestedDraw: draw,
    cltvAfter,
    equityRemaining,
    ioPmt,
    piPmtVal,
    totalInt,
    cliffAmount,
    cliffPct,
    scenarios,
    rateRiskAmount,
    heRate,
    hePmt,
    heTotalInt,
    cashRate,
    cashPmt,
    cashTotalInt,
    helocWins,
    heWins,
    schedule,
    totalMonths,
    drawYrs,
    repayYrs,
    rate,
    hv,
    mb,
    draw,
  };
}
